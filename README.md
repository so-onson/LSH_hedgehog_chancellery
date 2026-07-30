# Еж и записки

Локальный интерактивный экран: JS-анимации, Python API и MongoDB для историй.

## Запуск

1. Запустите MongoDB локально на `mongodb://localhost:27017`.
2. Из папки проекта выполните:

```bash
python3 backend/app.py
```

3. Откройте `http://127.0.0.1:8008`.

Можно поменять подключение через переменные:

```bash
MONGO_URI="mongodb://localhost:27017" MONGO_DB="hedgehog_notes" PORT=8000 python3 backend/app.py
```

## Куда класть картинки из Figma

Текущие ассеты лежат в `frontend/assets/`:

- `room.png` — задний фон сцены.
- `hed1.svg` и `hed2.svg` — два состояния ежа для hover-анимации.
- `box_cl.svg` и `box_op.svg` — закрытый и открытый ящик.
- `paper1.svg`, `paper2.svg`, `p3.svg`, `p4.svg`, `p5.svg`, `p6.svg` — листы на полу и вылетающие листы.

Координаты ежа, блока ящиков и листов на полу подписаны комментариями в `frontend/src/styles.css`. Точки вылета листов из каждого ящика подписаны в `drawerConfigs` внутри `frontend/src/app.js`.

## Smart animate

Переиспользуемая функция находится в `frontend/src/app.js`:

```js
registerSmartAnimate(element, {
  duration: 720,
  easing: "cubic-bezier(.2,.9,.18,1)",
  idle: { transform: "scale(1)" },
  active: { transform: "scale(1.08)" },
});
```

Для другого элемента можно вызвать `registerSmartAnimate(document.querySelector(".my-element"), {...})` и задать своё время, easing и дочерние части через `children`.
