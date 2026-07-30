const api = {
  async getRandomStory() {
    return requestJson("/api/stories/random");
  },
  async getStories() {
    return requestJson("/api/stories");
  },
  async createStory(payload) {
    return requestJson("/api/stories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
};

const modalBackdrop = document.querySelector("#modalBackdrop");
const modalContent = document.querySelector("#modalContent");
const modalClose = document.querySelector("#modalClose");
const paperLayer = document.querySelector("#paperLayer");
const drawerLoops = new Map();

const paperImages = [
  "./assets/paper1.svg",
  "./assets/paper2.svg",
  "./assets/p3.svg",
  "./assets/p4.svg",
  "./assets/p5.svg",
  "./assets/p6.svg",
  "./assets/p7.svg",
];

// Точки вылета листов из ящиков в процентах от размера сцены.
// Если листы стартуют не из нужного места, меняй origin.x/origin.y для каждого ящика.
const drawerConfigs = [
  { origin: { x: 70.2, y: 43.1 } , radius: 80, clockwise: true, delay: 120 },
  { origin: { x: 68.2, y: 54.4 }, radius: 118, clockwise: false, delay: 90 },
  { origin: { x: 72.2, y: 68.7 }, radius: 150, clockwise: true, delay: 70 },
];

document.querySelector("#addStoryButton").addEventListener("click", openAddStoryModal);
document.querySelector("#allStoriesButton").addEventListener("click", openAllStoriesModal);
modalClose.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modalBackdrop.hidden) closeModal();
});

document.querySelectorAll(".drawer").forEach((drawer) => {
  drawer.addEventListener("click", () => toggleDrawer(drawer));
});

document.querySelectorAll("[data-paper-action]").forEach((paper) => {
  paper.addEventListener("click", () => handlePaperAction(paper.dataset.paperAction));
});

registerSmartAnimate(document.querySelector("#hedgehog"), {
  duration: 720,
  easing: "cubic-bezier(.2,.9,.18,1)",
  idle: {
    transform: "translateY(0) scale(1) rotate(0deg)",
    filter: "drop-shadow(0 16px 12px rgba(0,0,0,.22))",
  },
  active: {
    transform: "translateY(-8px) scale(1.08, .94) rotate(-1.5deg)",
    filter: "drop-shadow(0 20px 12px rgba(0,0,0,.2))",
  },
});

window.registerSmartAnimate = registerSmartAnimate;

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Ошибка запроса");
  }
  return data;
}

function registerSmartAnimate(element, config) {
  if (!element) return;
  const state = { active: false, animations: [] };
  const duration = config.duration ?? 600;
  const easing = config.easing ?? "ease";

  const play = (active) => {
    if (state.active === active) return;
    state.active = active;
    element.classList.toggle("is-smart-active", active);
    state.animations.forEach((animation) => animation.cancel());
    state.animations = [];

    state.animations.push(
      element.animate([active ? config.idle : config.active, active ? config.active : config.idle], {
        duration,
        easing,
        fill: "forwards",
      })
    );

    (config.children || []).forEach((child) => {
      const node = element.querySelector(child.selector);
      if (!node) return;
      state.animations.push(
        node.animate([active ? child.idle : child.active, active ? child.active : child.idle], {
          duration: child.duration ?? duration,
          easing: child.easing ?? easing,
          fill: "forwards",
        })
      );
    });
  };

  element.addEventListener("pointerenter", () => play(true));
  element.addEventListener("pointerleave", () => play(false));
  element.addEventListener("focus", () => play(true));
  element.addEventListener("blur", () => play(false));
}

function toggleDrawer(drawer) {
  const index = Number(drawer.dataset.drawer || 0);
  const open = drawer.getAttribute("aria-pressed") !== "true";
  drawer.setAttribute("aria-pressed", String(open));

  if (open) {
    startDrawerPapers(index, drawer);
  } else {
    stopDrawerPapers(index);
  }
}

function startDrawerPapers(index, drawer) {
  stopDrawerPapers(index);
  const config = drawerConfigs[index] || drawerConfigs[0];
  const spawn = () => createFlyingPaper(index, drawer, config);
  spawn();
  drawerLoops.set(index, window.setInterval(spawn, config.delay + 440));
}

function stopDrawerPapers(index) {
  const interval = drawerLoops.get(index);
  if (interval) window.clearInterval(interval);
  drawerLoops.delete(index);
  paperLayer.querySelectorAll(`[data-drawer-paper="${index}"]`).forEach((paper) => {
    paper.animate([{ opacity: 1 }, { opacity: 0, transform: `${paper.style.transform} scale(.7)` }], {
      duration: 260,
      easing: "ease",
      fill: "forwards",
    }).finished.then(() => paper.remove());
  });
}

function createFlyingPaper(index, drawer, config) {
  const roomBox = document.querySelector(".room").getBoundingClientRect();
  const startX = roomBox.width * (config.origin.x / 100);
  const startY = roomBox.height * (config.origin.y / 100);
  const paper = document.createElement("button");
  const image = document.createElement("img");
  paper.type = "button";
  paper.className = "flying-paper";
  paper.dataset.drawerPaper = String(index);
  paper.ariaLabel = "Прочитать случайную мысль";
  paper.style.setProperty("--x", `${startX}px`);
  paper.style.setProperty("--y", `${startY}px`);
  paper.style.setProperty("--r", `${randomBetween(-18, 18)}deg`);
  paper.style.setProperty("--paper-size", `${randomBetween(48, 82)}px`);
  image.src = paperImages[Math.floor(Math.random() * paperImages.length)];
  image.alt = "";
  paper.append(image);
  paper.addEventListener("click", openRandomStoryModal);
  paperLayer.append(paper);

  const turn = config.clockwise ? 1 : -1;
  const destinationAngle = randomBetween(160, 340) * turn;
  const destinationRadius = randomBetween(config.radius * 0.6, config.radius * 1.2);
  const endX = startX + Math.cos(destinationAngle * Math.PI / 180) * destinationRadius * 2;
  const endY = startY + Math.sin(destinationAngle * Math.PI / 180) * destinationRadius - randomBetween(100, 370);

  const animation = paper.animate(
    [
      { opacity: 0, transform: "translate(-50%, -50%) scale(.45) rotate(0deg)" },
      { opacity: 1, transform: `translate(${turn * 34}px, -86px) scale(.85) rotate(${turn * 130}deg)`, offset: 0.45 },
      { opacity: 1, transform: `translate(${endX - startX}px, ${endY - startY}px) scale(1) rotate(${turn * 330}deg)` },
    ],
    {
      duration: randomBetween(1300, 2200),
      easing: "cubic-bezier(.18,.72,.12,1)",
      fill: "forwards",
    }
  );

  animation.finished.then(() => {
    window.setTimeout(() => {
      if (paper.isConnected && drawerLoops.has(index)) paper.remove();
    }, randomBetween(1900, 3600));
  });
}

function randomBetween(min, max) {
  return Math.round(min + Math.random() * (max - min));
}

async function handlePaperAction(action) {
  if (action === "add") {
    openAddStoryModal();
    return;
  }
  if (action === "all") {
    openAllStoriesModal();
    return;
  }
  await openRandomStoryModal();
}

async function openRandomStoryModal() {
  openStatusModal("Ищу записку...");
  try {
    const story = await api.getRandomStory();
    renderStory(story);
  } catch (error) {
    renderError(error.message);
  }
}

function openAddStoryModal() {
  const template = document.querySelector("#addTemplate");
  modalContent.replaceChildren(template.content.cloneNode(true));
  modalBackdrop.hidden = false;
  const form = modalContent.querySelector("#storyForm");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    form.querySelector("button").disabled = true;
    try {
      const story = await api.createStory(payload);
      renderStory(story);
    } catch (error) {
      form.querySelector("button").disabled = false;
      renderInlineStatus(form, error.message);
    }
  });
  form.elements.author.focus();
}

async function openAllStoriesModal() {
  openStatusModal("Собираю истории...");
  try {
    const stories = await api.getStories();
    const template = document.querySelector("#allTemplate");
    modalContent.replaceChildren(template.content.cloneNode(true));
    const list = modalContent.querySelector(".story-list");
    if (!stories.length) {
      list.innerHTML = '<p class="status">Историй пока нет.</p>';
      return;
    }
    stories.forEach((story) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "story-row";
      row.innerHTML = `<strong></strong><span></span>`;
      row.querySelector("strong").textContent = story.text.length > 90 ? `${story.text.slice(0, 90)}...` : story.text;
      row.querySelector("span").textContent = story.maskedAuthor;
      row.addEventListener("click", () => renderStory(story));
      list.append(row);
    });
  } catch (error) {
    renderError(error.message);
  }
}

function openStatusModal(text) {
  modalBackdrop.hidden = false;
  modalContent.innerHTML = `<p class="status">${escapeHtml(text)}</p>`;
}

function renderStory(story) {
  const template = document.querySelector("#storyTemplate");
  modalContent.replaceChildren(template.content.cloneNode(true));
  modalContent.querySelector(".story-author").textContent = story.maskedAuthor;
  modalContent.querySelector(".story-text").textContent = story.text;
  modalBackdrop.hidden = false;
}

function renderError(message) {
  modalContent.innerHTML = `<p class="status">${escapeHtml(message)}</p>`;
  modalBackdrop.hidden = false;
}

function renderInlineStatus(container, message) {
  const oldStatus = container.querySelector(".status");
  if (oldStatus) oldStatus.remove();
  const status = document.createElement("p");
  status.className = "status";
  status.textContent = message;
  container.append(status);
}

function closeModal() {
  modalBackdrop.hidden = true;
  modalContent.replaceChildren();
}

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = value;
  return node.innerHTML;
}
