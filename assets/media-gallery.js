(() => {
  "use strict";

  const { videos, photos } = window.portfolioMedia;
  const crt = document.querySelector(".crt");
  const photoFeed = document.querySelector(".photo-feed");
  const videoFeature = document.querySelector(".video-feature");
  const videoList = document.querySelector(".video-list");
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

  function duration(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function makeButton(className, label, action) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", viewer.id);
    button.addEventListener("click", () => action(button));
    return button;
  }

  function makeVideoTile(video, index) {
    const button = makeButton(index ? "video-tile" : "video-tile video-tile-feature", `Смотреть «${video.name}»`,
      origin => open("video", videos, index, origin));
    const cover = document.createElement("span");
    cover.className = "video-cover";
    const thumbnail = new Image(video.width, video.height);
    thumbnail.src = assets(index ? video.thumb : video.poster);
    thumbnail.alt = "";
    thumbnail.decoding = "async";
    const length = document.createElement("time");
    length.textContent = duration(video.duration);
    length.dateTime = `PT${video.duration}S`;
    cover.append(thumbnail, length);
    const name = document.createElement("span");
    name.className = "video-tile-name";
    name.textContent = video.name;
    button.append(cover, name);
    return button;
  }

  function makePhotoTile(photo, index) {
    const caption = photo.alt || photo.name;
    const button = makeButton("photo-tile", `Фото ${index + 1} — ${caption}`, origin => open("photo", photos, index, origin));
    const thumbnail = new Image(photo.width, photo.height);
    thumbnail.src = assets(photo.thumb);
    thumbnail.alt = "";
    thumbnail.decoding = "async";
    const description = document.createElement("span");
    description.textContent = caption;
    button.append(thumbnail, description);
    return button;
  }

  crt.addEventListener("monitor-program", () => {
    if (crt.dataset.catalog === "photo" && !photoFeed.childElementCount) {
      photoFeed.append(...photos.map(makePhotoTile));
      document.querySelector("[data-photo-count]").textContent = `${photos.length} фото`;
    }
    if (crt.dataset.catalog === "video" && !videoFeature.childElementCount) {
      videoFeature.append(makeVideoTile(videos[0], 0));
      videoList.append(...videos.slice(1).map((video, index) => {
        const row = document.createElement("li");
        row.append(makeVideoTile(video, index + 1));
        return row;
      }));
      document.querySelector("[data-video-count]").textContent = `${videos.length} видео`;
    }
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
    title.textContent = item.alt || item.name;
    counter.value = `${active.index + 1} / ${active.items.length}`;
    showMessage("");
    if (active.mode === "photo") {
      displayPhoto(item, request);
    } else {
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
    title.textContent = items[index].alt || items[index].name;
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

  viewer.addEventListener("close", () => {
    if (viewer.open) return;
    revision++;
    clearVideo();
    image.removeAttribute("src");
    image.hidden = true;
    touch = null;
    active?.origin.focus({ preventScroll: true });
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
