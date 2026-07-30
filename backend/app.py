from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from bson import ObjectId
from pymongo import MongoClient
from pymongo.errors import PyMongoError, ServerSelectionTimeoutError


ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIR = ROOT / "frontend"

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.getenv("MONGO_DB", "hedgehog_notes")
MONGO_COLLECTION = os.getenv("MONGO_COLLECTION", "stories")

client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=1800)
collection = client[MONGO_DB][MONGO_COLLECTION]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def mask_author(author: str) -> str:
    cleaned = (author or "Аноним").strip()
    if not cleaned:
        return "Аноним"
    return f"{cleaned[0]}**"


def serialize_story(doc: dict) -> dict:
    author = doc.get("author") or "Аноним"
    return {
        "id": str(doc.get("_id", "")),
        "text": doc.get("text") or "",
        "author": author,
        "maskedAuthor": mask_author(author),
        "createdAt": doc.get("createdAt") or "",
    }


def read_json(handler: SimpleHTTPRequestHandler) -> dict:
    length = int(handler.headers.get("Content-Length", "0"))
    if not length:
        return {}
    raw = handler.rfile.read(length)
    return json.loads(raw.decode("utf-8"))


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:
        sys.stdout.write("%s - %s\n" % (self.address_string(), format % args))

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, payload: dict | list, status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, message: str, status: HTTPStatus) -> None:
        self.send_json({"error": message}, status)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self.handle_health()
            return
        if parsed.path == "/api/stories":
            self.handle_list_stories()
            return
        if parsed.path == "/api/stories/random":
            self.handle_random_story()
            return
        if parsed.path.startswith("/api/stories/"):
            self.handle_story_by_id(parsed.path.rsplit("/", 1)[-1])
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/stories":
            self.handle_create_story()
            return
        self.send_error_json("Неизвестный API-адрес", HTTPStatus.NOT_FOUND)

    def handle_health(self) -> None:
        try:
            client.admin.command("ping")
        except ServerSelectionTimeoutError:
            self.send_json({"ok": False, "mongo": "unavailable"})
            return
        self.send_json({"ok": True, "mongo": "connected"})

    def handle_list_stories(self) -> None:
        try:
            docs = collection.find({}).sort("createdAt", -1)
            self.send_json([serialize_story(doc) for doc in docs])
        except PyMongoError as exc:
            self.send_error_json(f"MongoDB недоступна: {exc}", HTTPStatus.SERVICE_UNAVAILABLE)

    def handle_random_story(self) -> None:
        try:
            docs = list(collection.aggregate([{"$sample": {"size": 1}}]))
            if not docs:
                self.send_error_json("Историй пока нет", HTTPStatus.NOT_FOUND)
                return
            self.send_json(serialize_story(docs[0]))
        except PyMongoError as exc:
            self.send_error_json(f"MongoDB недоступна: {exc}", HTTPStatus.SERVICE_UNAVAILABLE)

    def handle_story_by_id(self, story_id: str) -> None:
        try:
            doc = collection.find_one({"_id": ObjectId(story_id)})
        except Exception:
            self.send_error_json("Некорректный id истории", HTTPStatus.BAD_REQUEST)
            return
        if not doc:
            self.send_error_json("История не найдена", HTTPStatus.NOT_FOUND)
            return
        self.send_json(serialize_story(doc))

    def handle_create_story(self) -> None:
        try:
            payload = read_json(self)
        except json.JSONDecodeError:
            self.send_error_json("Не получилось прочитать JSON", HTTPStatus.BAD_REQUEST)
            return

        author = (payload.get("author") or "Аноним").strip()
        text = (payload.get("text") or "").strip()

        if not text:
            self.send_error_json("Текст истории обязателен", HTTPStatus.BAD_REQUEST)
            return

        doc = {
            "author": author or "Аноним",
            "text": text,
            "createdAt": now_iso(),
        }
        try:
            result = collection.insert_one(doc)
            doc["_id"] = result.inserted_id
            self.send_json(serialize_story(doc), HTTPStatus.CREATED)
        except PyMongoError as exc:
            self.send_error_json(f"MongoDB недоступна: {exc}", HTTPStatus.SERVICE_UNAVAILABLE)


def seed_if_empty() -> None:
    try:
        if collection.estimated_document_count():
            return
        collection.insert_many(
            [
                {
                    "author": "Лера",
                    "text": "В самом дальнем ящике лежала записка про лето, которое никто не хотел отпускать.",
                    "createdAt": now_iso(),
                },
                {
                    "author": "Соня",
                    "text": "Еж проснулся ровно тогда, когда бумажки решили устроить маленький парад.",
                    "createdAt": now_iso(),
                },
                {
                    "author": "Мира",
                    "text": "Иногда одна строчка на листке оказывается дверью в целый день.",
                    "createdAt": now_iso(),
                },
            ]
        )
    except PyMongoError:
        pass


def main() -> None:
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8008"))
    seed_if_empty()
    server = ThreadingHTTPServer((host, port), AppHandler)
    print(f"Local app: http://{host}:{port}")
    print(f"MongoDB: {MONGO_URI}/{MONGO_DB}.{MONGO_COLLECTION}")
    server.serve_forever()


if __name__ == "__main__":
    main()
