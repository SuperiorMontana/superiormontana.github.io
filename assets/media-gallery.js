(() => {
  "use strict";

  const { videos, photos } = window.portfolioMedia;
  const dialog = document.querySelector("#project-dialog");
  const title = dialog.querySelector("#project-title");
  const videoGallery = dialog.querySelector(".video-gallery");
  const videoList = dialog.querySelector(".video-list");
  const videoName = dialog.querySelector(".video-name");
  const videoLength = dialog.querySelector(".video-length");
  const preview = dialog.querySelector(".video-preview");
  const poster = dialog.querySelector(".video-poster");
  const player = dialog.querySelector(".gallery-player");
  const videoError = dialog.querySelector(".video-error");
  const photoGallery = dialog.querySelector(".photo-gallery");
  const photoFeed = dialog.querySelector(".photo-feed");
  const viewer = dialog.querySelector(".photo-viewer");
  const photoImage = dialog.querySelector(".photo-full");
  const photoCounter = dialog.querySelector(".photo-counter");
  const photoBack = dialog.querySelector(".photo-back");
  const photoError = dialog.querySelector(".photo-error");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const assets = name => new URL(`assets/${name}`, document.baseURI).href;
  // The Sites static host serves complete MP4s. The main domain supports byte ranges for seeking.
  const videoHost = location.hostname === "ibra-gim-portfolio.magneticbloom128.chatgpt.site" ?
    "https://superiormontana.ru/" : null;

  let selectedVideo;
  let photoIndex = 0;
  let photoOrigin = null;
  let photoRequest = 0;
  let photoScroll = 0;
  let swipe = null;
  let playbackSequence = 0;

  function duration(seconds) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function clearPlayer() {
    playbackSequence++;
    player.onerror = null;
    player.pause();
    if (player.hasAttribute("src")) {
      player.removeAttribute("src");
      player.load();
    }
    player.hidden = true;
    preview.hidden = false;
    videoError.hidden = true;
  }

  function watch(video) {
    if (selectedVideo === video) return;
    clearPlayer();
    selectedVideo = video;
    poster.src = assets(video.poster);
    player.poster = poster.src;
    videoName.textContent = video.name;
    videoLength.textContent = duration(video.duration);
    videoLength.dateTime = `PT${video.duration}S`;
    for (const item of videoList.querySelectorAll("button")) {
      if (item.value === video.slug) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    }
  }

  function addVideo(video) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.className = "video-item";
    button.type = "button";
    button.value = video.slug;
    const image = new Image();
    image.alt = "";
    image.decoding = "async";
    image.src = assets(video.thumb);
    const copy = document.createElement("span");
    copy.className = "video-item-copy";
    const name = document.createElement("strong");
    name.textContent = video.name;
    const time = document.createElement("span");
    time.className = "video-item-time";
    time.textContent = duration(video.duration);
    copy.append(name, time);
    button.append(image, copy);
    button.addEventListener("click", () => {
      watch(video);
      if (matchMedia("(max-width: 720px)").matches) {
        videoGallery.scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
      }
    });
    row.append(button);
    return row;
  }

  function videoFailed() {
    if (player.hidden) return;
    const restoreFocus = document.activeElement === player;
    clearPlayer();
    videoError.hidden = false;
    if (restoreFocus) preview.focus({ preventScroll: true });
  }

  function playFrom(source, fallback) {
    const sequence = ++playbackSequence;
    function failed() {
      if (sequence !== playbackSequence) return;
      if (fallback) playFrom(fallback);
      else videoFailed();
    }
    player.onerror = () => { if (player.error) failed(); };
    player.src = source;
    player.play().catch(failed);
  }

  preview.addEventListener("click", () => {
    if (!selectedVideo) return;
    const local = assets(selectedVideo.file);
    videoError.hidden = true;
    player.hidden = false;
    preview.hidden = true;
    player.focus({ preventScroll: true });
    if (videoHost) playFrom(new URL(`assets/${selectedVideo.file}`, videoHost).href, local);
    else playFrom(local);
  });

  function addPhoto(photo, index) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "photo-tile";
    button.setAttribute("aria-label", `Открыть фото ${index + 1} — ${photo.alt || photo.name}`);
    const image = new Image(photo.width, photo.height);
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.src = assets(photo.thumb);
    button.append(image);
    button.addEventListener("click", () => {
      photoScroll = photoGallery.scrollTop;
      photoOrigin = button;
      photoGallery.hidden = true;
      viewer.hidden = false;
      photoBack.focus({ preventScroll: true });
      displayPhoto(index);
    });
    return button;
  }

  const wrapPhoto = index => (index + photos.length) % photos.length;

  async function displayPhoto(index) {
    const id = ++photoRequest;
    photoIndex = wrapPhoto(index);
    const photo = photos[photoIndex];
    const next = new Image();
    photoError.hidden = true;
    next.src = assets(photo.image);
    try { await next.decode(); }
    catch {
      if (id === photoRequest) photoError.hidden = false;
      return;
    }
    if (id !== photoRequest) return;

    photoImage.src = next.src;
    photoImage.alt = photo.alt || photo.name;
    photoImage.hidden = false;
    photoCounter.value = `${photoIndex + 1} / ${photos.length}`;
    if (!reducedMotion.matches) {
      for (const animation of photoImage.getAnimations()) animation.cancel();
      photoImage.animate([{ opacity: .76 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
    }
    for (const neighbor of [-1, 1]) {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = assets(photos[wrapPhoto(photoIndex + neighbor)].image);
    }
  }

  function resetViewer() {
    photoRequest++;
    viewer.hidden = true;
    photoImage.hidden = true;
    photoImage.removeAttribute("src");
    photoCounter.value = "";
    photoError.hidden = true;
    swipe = null;
  }

  function returnToPhotos() {
    resetViewer();
    photoGallery.hidden = false;
    photoGallery.scrollTop = photoScroll;
    photoOrigin?.focus({ preventScroll: true });
  }

  photoBack.addEventListener("click", returnToPhotos);
  viewer.querySelectorAll("[data-photo-step]").forEach(button => {
    button.addEventListener("click", () => displayPhoto(photoIndex + Number(button.dataset.photoStep)));
  });
  dialog.addEventListener("keydown", event => {
    if (viewer.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    displayPhoto(photoIndex + (event.key === "ArrowLeft" ? -1 : 1));
  });

  const frame = viewer.querySelector(".photo-frame");
  frame.addEventListener("touchstart", event => {
    const [touch] = event.changedTouches;
    swipe = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: true });
  frame.addEventListener("touchend", event => {
    if (!swipe) return;
    const [touch] = event.changedTouches;
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      displayPhoto(photoIndex + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
  frame.addEventListener("touchcancel", () => { swipe = null; });

  dialog.addEventListener("cancel", event => {
    if (viewer.hidden) return;
    event.preventDefault();
    returnToPhotos();
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    clearPlayer();
    resetViewer();
  });

  document.querySelectorAll("button[data-gallery]").forEach(button => {
    button.addEventListener("click", () => {
      const mode = button.dataset.gallery;
      resetViewer();
      dialog.dataset.gallery = mode;
      title.textContent = button.dataset.category;
      videoGallery.hidden = mode !== "video";
      photoGallery.hidden = mode !== "photo";
      if (mode === "video" && !videoList.childElementCount) {
        videoList.replaceChildren(...videos.map(addVideo));
        dialog.querySelector(".video-total").textContent = videos.length;
        watch(videos[0]);
      }
      if (mode === "photo" && !photoFeed.childElementCount) {
        photoFeed.replaceChildren(...photos.map(addPhoto));
        dialog.querySelector(".photo-total").textContent = `${photos.length} фото`;
      }
      dialog.showModal();
    });
  });
})();
