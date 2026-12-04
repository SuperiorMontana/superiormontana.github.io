(() => {
  "use strict";

  const { videos, photos } = window.portfolioMedia;
  const crt = document.querySelector(".crt");
  const photoFeed = document.querySelector(".photo-feed");
  const videoFeature = document.querySelector(".video-feature");
  const videoList = document.querySelector(".video-list");
  const videoSearch = document.querySelector("#video-search");
  const photoSearch = document.querySelector("#photo-search");
  const watchTitle = document.querySelector("#watch-title");
  const description = document.querySelector(".watch-description");
  const videoCatalog = videoFeature.closest(".video-catalog");
  const videoPage = videoCatalog.querySelector(".video-catalog-body");
  const playlistHeading = videoCatalog.querySelector("#video-playlist-title");
  const mediaTemplate = document.querySelector("#archive-browser-controls");
  const boardButtons = [...document.querySelectorAll("[data-photo-board]")];
  const savedCount = document.querySelector("[data-saved-count]");
  const photoEmpty = document.querySelector(".photo-empty");
  const viewer = document.querySelector("#media-viewer");
  const title = viewer.querySelector("#viewer-title");
  const close = viewer.querySelector(".viewer-close");
  const counter = viewer.querySelector(".viewer-counter");
  const stage = viewer.querySelector(".viewer-stage");
  const image = viewer.querySelector(".viewer-photo");
  const player = viewer.querySelector(".viewer-video");
  const feedback = viewer.querySelector(".viewer-feedback");
  const arrows = [...viewer.querySelectorAll("[data-viewer-step]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const assets = name => new URL(`assets/${name}`, document.baseURI).href;
  // The main domain exposes MP4 byte ranges when the Sites static host does not.
  const videoHost = location.hostname === "ibra-gim-portfolio.magneticbloom128.chatgpt.site" ?
    "https://superiormontana.ru/" : null;

  let active;
  let revision = 0;
  let touch = null;
  let videoIndex = -1;
  let countedView = -1;
  let board = "all";
  let openedPhotos = false;
  const pinsKey = "portfolio.saved-photos";
  const savedPhotos = new Set();
  try {
    for (const name of JSON.parse(localStorage.getItem(pinsKey) || "[]")) {
      if (photos.some(photo => photo.image === name)) savedPhotos.add(name);
    }
  } catch { /* Local storage may be unavailable in private or embedded views. */ }

  for (const browser of crt.querySelectorAll("[data-archive-chrome]")) {
    browser.append(mediaTemplate.content.cloneNode(true));
    const mode = browser.closest("[data-monitor-catalog]").dataset.monitorCatalog;
    browser.querySelector(`[data-open-catalog="${mode}"]`).setAttribute("aria-current", "page");
    browser.querySelector(".archive-address").textContent = `Портфолио / ${mode === "photo" ? "Доски" : "Видео"}`;
  }

  function duration(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function makeButton(className, label, action, dialog = true) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (dialog) button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", dialog ? viewer.id : "watch-pane");
    button.addEventListener("click", () => action(button));
    return button;
  }

  function makeVideoTile(video, index, featured = false) {
    const button = featured
      ? makeButton("video-tile video-tile-feature", `Смотреть «${video.name}» на весь экран`, origin => open("video", videos, index, origin))
      : makeButton("video-tile", `Открыть страницу «${video.name}»`, () => selectVideo(index, true), false);
    const cover = document.createElement("span");
    cover.className = "video-cover";
    const thumbnail = new Image(video.width, video.height);
    thumbnail.src = assets(featured ? video.poster : video.thumb);
    thumbnail.alt = "";
    thumbnail.decoding = "async";
    const length = document.createElement("time");
    length.textContent = duration(video.duration);
    length.dateTime = `PT${video.duration}S`;
    cover.append(thumbnail, length);
    button.append(cover);
    if (!featured) {
      const name = document.createElement("span");
      name.className = "video-tile-name";
      name.textContent = video.name;
      button.append(name);
    }
    return button;
  }

  function makePhotoTile(photo, index, items) {
    const caption = photo.caption || photo.alt || photo.name;
    const card = document.createElement("article");
    card.className = "photo-card";
    const button = makeButton("photo-tile", `Фото ${index + 1} — ${caption}`, origin => open("photo", items, index, origin));
    const thumbnail = new Image(photo.width, photo.height);
    thumbnail.src = assets(photo.thumb);
    thumbnail.alt = "";
    thumbnail.decoding = "async";
    const description = document.createElement("span");
    description.textContent = caption;
    button.append(thumbnail, description);
    const footer = document.createElement("footer");
    const name = document.createElement("span");
    name.textContent = photo.name;
    const save = document.createElement("button");
    save.type = "button";
    save.className = "photo-save";
    const updateSave = () => {
      const pinned = savedPhotos.has(photo.image);
      save.textContent = pinned ? "Сохранено" : "Сохранить";
      save.setAttribute("aria-label", `${pinned ? "Убрать из сохранённых" : "Сохранить фото"} — ${caption}`);
      save.setAttribute("aria-pressed", String(pinned));
    };
    updateSave();
    save.addEventListener("click", () => {
      if (savedPhotos.has(photo.image)) savedPhotos.delete(photo.image);
      else savedPhotos.add(photo.image);
      try { localStorage.setItem(pinsKey, JSON.stringify([...savedPhotos])); } catch { /* Keeps working for this session. */ }
      savedCount.textContent = savedPhotos.size;
      if (board === "saved") {
        renderPhotos();
        boardButtons.find(control => control.dataset.photoBoard === "saved").focus({preventScroll: true});
      } else updateSave();
    });
    footer.append(name, save);
    card.append(button, footer);
    return card;
  }

  function renderPhotos() {
    const query = photoSearch.value.trim().toLocaleLowerCase("ru");
    const results = photos.filter(photo => {
      return (board !== "saved" || savedPhotos.has(photo.image)) && `${photo.name} ${photo.caption || ""} ${photo.alt || ""}`.toLocaleLowerCase("ru").includes(query);
    });
    photoFeed.replaceChildren(...results.map((photo, index) => makePhotoTile(photo, index, results)));
    savedCount.textContent = savedPhotos.size;
    photoEmpty.hidden = Boolean(results.length);
    photoEmpty.textContent = query ? "Фото не найдены." : "Здесь будут сохранённые фотографии.";
  }

  function renderRecommendations() {
    const query = videoSearch.value.trim().toLocaleLowerCase("ru");
    const rows = [];
    for (const [index, video] of videos.entries()) {
      if (query ? !video.name.toLocaleLowerCase("ru").includes(query) : index === videoIndex) continue;
      const row = document.createElement("li");
      row.append(makeVideoTile(video, index));
      rows.push(row);
    }
    playlistHeading.textContent = query ? "Результаты" : "Другие видео";
    videoList.replaceChildren(...rows);
    videoCatalog.querySelector(".video-empty").hidden = Boolean(rows.length);
  }

  function selectVideo(index, fromList = false) {
    if (videoIndex === index && !fromList) return;
    if (fromList) videoSearch.value = "";
    videoIndex = index;
    const video = videos[index];
    watchTitle.textContent = video.name;
    videoFeature.replaceChildren(makeVideoTile(video, index, true));
    description.querySelector("p").textContent = video.description || "Видеоработа Ибры Гима.";
    description.open = false;
    videoCatalog.querySelector(".archive-address").textContent = `Портфолио / Видео / ${video.name}`;
    renderRecommendations();
    crt.dispatchEvent(new CustomEvent("portfolio-video-selected", { detail: video }));
    if (fromList) {
      videoPage.scrollTop = 0;
      videoFeature.firstElementChild.focus({ preventScroll: true });
    }
  }

  for (const button of boardButtons) {
    button.addEventListener("click", () => {
      board = button.dataset.photoBoard;
      for (const other of boardButtons) other.setAttribute("aria-pressed", String(other === button));
      renderPhotos();
    });
  }
  photoSearch.addEventListener("input", renderPhotos);
  videoSearch.addEventListener("input", renderRecommendations);

  crt.addEventListener("monitor-program", () => {
    if (crt.dataset.catalog === "photo" && !openedPhotos) {
      openedPhotos = true;
      document.querySelector("[data-photo-count]").textContent = photos.length;
      renderPhotos();
    }
    if (crt.dataset.catalog === "video" && videoIndex === -1) selectVideo(0);
  });

  function showMessage(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  function clearVideo() {
    player.onerror = null;
    if (player.hasAttribute("src")) {
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
  }

  function playFrom(source, request, fallback) {
    function failed(error) {
      if (request !== revision || player.src !== source) return;
      if (error?.name === "NotAllowedError") return;
      if (fallback) playFrom(fallback, request);
      else showMessage("Видео не загрузилось. Выберите его снова или перейдите к следующему.");
    }
    player.onerror = () => { if (player.error) failed(); };
    player.src = source;
    player.play().catch(failed);
  }

  async function displayPhoto(photo, request) {
    if (image.hidden) showMessage("Загрузка фото…");
    const next = new Image();
    next.src = assets(photo.image);
    try { await next.decode(); }
    catch {
      if (request === revision) showMessage("Не удалось загрузить фото.");
      return;
    }
    if (request !== revision) return;
    image.src = next.src;
    image.alt = photo.alt || photo.name;
    image.hidden = false;
    showMessage("");
    if (!reducedMotion.matches) {
      for (const animation of image.getAnimations()) animation.cancel();
      image.animate([{ opacity: .70 }, { opacity: 1 }], { duration: 130, easing: "ease-out" });
    }
    const neighbor = active.items[(active.index + 1) % active.items.length];
    if (neighbor !== photo) {
      const prefetch = new Image();
      prefetch.fetchPriority = "low";
      prefetch.src = assets(neighbor.image);
    }
  }

  function show(index) {
    const request = ++revision;
    active.index = (index + active.items.length) % active.items.length;
    const item = active.items[active.index];
    title.textContent = item.caption || item.alt || item.name;
    counter.value = `${active.index + 1} / ${active.items.length}`;
    showMessage("");
    if (active.mode === "photo") {
      displayPhoto(item, request);
    } else {
      selectVideo(active.index);
      clearVideo();
      player.poster = assets(item.poster);
      player.setAttribute("aria-label", item.name);
      const local = assets(item.file);
      if (videoHost) playFrom(new URL(`assets/${item.file}`, videoHost).href, request, local);
      else playFrom(local, request);
    }
  }

  function signalViewer() {
    document.dispatchEvent(new Event("portfolio-viewer"));
  }

  function open(mode, items, index, origin) {
    if (viewer.open) return;
    active = { mode, items, index, origin };
    image.hidden = true;
    player.hidden = mode !== "video";
    arrows.forEach(button => { button.disabled = items.length < 2; });
    title.textContent = items[index].caption || items[index].alt || items[index].name;
    viewer.showModal();
    show(index);
    signalViewer();
  }

  close.addEventListener("click", () => viewer.close());
  close.addEventListener("touchend", event => {
    const [point] = event.changedTouches;
    if (event.touches.length || document.elementFromPoint(point.clientX, point.clientY) !== close) return;
    event.preventDefault();
    viewer.close();
  }, { passive: false });

  player.addEventListener("playing", () => {
    if (!viewer.open || active?.mode !== "video" || countedView === revision) return;
    countedView = revision;
    crt.dispatchEvent(new CustomEvent("portfolio-video-viewed", { detail: active.items[active.index] }));
  });

  viewer.addEventListener("close", () => {
    if (viewer.open) return;
    revision++;
    clearVideo();
    image.removeAttribute("src");
    image.hidden = true;
    touch = null;
    const origin = active?.origin.isConnected ? active.origin : videoFeature.querySelector("button");
    origin?.focus({ preventScroll: true });
    active = null;
    signalViewer();
  });

  function step(direction) {
    if (viewer.open && active.items.length > 1) show(active.index + direction);
  }

  for (const arrow of arrows) arrow.addEventListener("click", () => step(Number(arrow.dataset.viewerStep)));
  viewer.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target === player) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  });

  stage.addEventListener("touchstart", event => {
    touch = null;
    if (event.touches.length !== 1) return;
    const point = event.touches[0];
    if (event.target === player && point.clientY > player.getBoundingClientRect().bottom - 52) return;
    touch = { x: point.clientX, y: point.clientY };
  }, { passive: true });
  stage.addEventListener("touchend", event => {
    if (!touch) return;
    const point = event.changedTouches[0];
    const x = point.clientX - touch.x;
    const y = point.clientY - touch.y;
    touch = null;
    if (Math.abs(x) >= 48 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
  }, { passive: true });
  stage.addEventListener("touchcancel", () => { touch = null; });
})();
