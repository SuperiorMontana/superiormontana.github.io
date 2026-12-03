"use strict";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const desktop = window.matchMedia("(min-width: 701px)");
const canAnimateScroll = () => desktop.matches && !reducedMotion.matches;
const video = document.querySelector("#showreel");
const reel = document.querySelector(".showreel");
const controls = document.querySelector(".video-controls");
const playButton = document.querySelector("#video-play");
const playLabel = document.querySelector("#video-play-label");

let reelInView = false;
let playbackChoice = null;

function updateVideoControls() {
  const playing = !video.paused && !video.ended;
  const label = playing ? "Пауза" : "Воспроизвести";

  playButton.dataset.playing = String(playing);
  playButton.setAttribute("aria-label", label);
  playLabel.textContent = label;
}

function syncPlayback() {
  const allowed = reelInView && !document.hidden &&
    playbackChoice !== "pause" && (!reducedMotion.matches || playbackChoice === "play");

  if (!allowed) {
    video.pause();
    return;
  }
  if (video.paused) video.play().catch(updateVideoControls);
}

playButton.addEventListener("click", () => {
  playbackChoice = video.paused ? "play" : "pause";
  syncPlayback();
});

for (const event of ["play", "pause", "ended"]) {
  video.addEventListener(event, updateVideoControls);
}

video.controls = false;
controls.hidden = false;
updateVideoControls();

const monitor = document.querySelector(".monitor");
const crt = monitor.querySelector(".crt");
let room = document.querySelector(".room");

const roomFrames = monitor.dataset.frames.split(/\s+/).filter(Boolean);

let frameIndex = 0;
let monitorInView = false;
let frameTimer = null;
let frameDecoding = false;
let bootTimer = null;
let monitorBootInView = false;
let monitorStarted = false;

function finishMonitorBoot() {
  window.clearTimeout(bootTimer);
  bootTimer = null;
  monitorStarted = true;
  delete monitor.dataset.crtBoot;
  syncMonitor();
}

function syncMonitorBoot() {
  if (!canAnimateScroll()) {
    window.clearTimeout(bootTimer);
    bootTimer = null;
    delete monitor.dataset.crtBoot;
    return;
  }
  if (monitorStarted || bootTimer !== null) return;
  if (!monitorBootInView || document.hidden) {
    monitor.dataset.crtBoot = "waiting";
    return;
  }
  monitor.dataset.crtBoot = "starting";
  bootTimer = window.setTimeout(finishMonitorBoot, 1400);
}

monitor.querySelector(".screen-picture").addEventListener("animationend", ({ animationName }) => {
  if (animationName === "crt-picture" && bootTimer !== null) finishMonitorBoot();
});

monitor.addEventListener("focusin", ({ target }) => {
  if (target.closest(".category, .crt-key") && monitor.dataset.crtBoot) finishMonitorBoot();
});

async function advanceRoomFrame() {
  if (frameDecoding) return;
  frameDecoding = true;
  frameIndex = (frameIndex + 1) % roomFrames.length;
  const next = room.cloneNode(false);
  next.loading = "eager";
  next.src = roomFrames[frameIndex];
  try {
    await next.decode();
    if (!monitor.hasAttribute("data-awake") || crt.dataset.program !== "portfolio") return;
    room.replaceWith(next);
    room = next;
  } catch {
    // Keep the last complete frame on screen while the next file is unavailable.
  } finally {
    frameDecoding = false;
  }
}

function syncMonitor() {
  syncMonitorBoot();
  const awake = monitorInView && !document.hidden && !reducedMotion.matches &&
    !monitor.hasAttribute("data-crt-boot");
  monitor.toggleAttribute("data-awake", awake);

  if (awake && crt.dataset.program === "portfolio" && roomFrames.length > 1) {
    if (frameTimer !== null) return;
    frameTimer = window.setInterval(advanceRoomFrame, 1000);
  } else if (frameTimer !== null) {
    window.clearInterval(frameTimer);
    frameTimer = null;
  }
}

crt.addEventListener("monitor-program", syncMonitor);

const roomPreload = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  roomPreload.disconnect();
  for (const src of roomFrames.slice(1)) {
    const image = new Image();
    image.fetchPriority = "low";
    image.src = src;
  }
}, { rootMargin: "240px 0px" });
roomPreload.observe(monitor);

const viewport = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const visible = entry.isIntersecting && entry.intersectionRatio >= 0.12;
    if (entry.target === reel) {
      reelInView = visible;
      syncPlayback();
    } else {
      monitorInView = visible;
      syncMonitor();
    }
  }
}, { threshold: [0, 0.12] });

viewport.observe(reel);
viewport.observe(monitor);

const spill = crt.querySelector(".reel-spill");
const spillContext = spill.getContext("2d");
if (spillContext) {
  let spillVisible = false;
  let spillFrame = null;
  let lastSample = -Infinity;
  const poster = new Image();
  poster.src = video.poster;

  function sampleSpill(source, width, height) {
    const scale = width / video.clientWidth;
    if (!width || !height || !Number.isFinite(scale)) return;
    const seam = Math.min(height, reel.clientHeight * scale);
    const strip = height * .062;
    const offset = Math.max(0, seam - strip);
    spillContext.drawImage(source, 0, offset, width, strip, 0, 0, spill.width, 1);
  }

  function drawSpill(now, force = false) {
    if (!spillVisible || document.hidden || (!force && now - lastSample < 95)) return;
    lastSample = now;
    if (video.readyState >= 2 && video.getVideoPlaybackQuality?.().totalVideoFrames !== 0) {
      sampleSpill(video, video.videoWidth, video.videoHeight);
    } else if (poster.complete && poster.naturalWidth) {
      sampleSpill(poster, poster.naturalWidth, poster.naturalHeight);
    }
  }

  function scheduleSpill() {
    if (spillFrame !== null || !spillVisible || video.paused || document.hidden || !video.requestVideoFrameCallback) return;
    spillFrame = video.requestVideoFrameCallback(now => {
      spillFrame = null;
      drawSpill(now);
      scheduleSpill();
    });
  }

  function refreshSpill() {
    drawSpill(performance.now(), true);
    if (spillFrame !== null && (!spillVisible || video.paused || document.hidden)) {
      video.cancelVideoFrameCallback(spillFrame);
      spillFrame = null;
    }
    scheduleSpill();
  }

  new IntersectionObserver(([entry]) => {
    spillVisible = entry.isIntersecting;
    refreshSpill();
  }, { rootMargin: "100px" }).observe(crt);
  new ResizeObserver(refreshSpill).observe(reel);
  for (const event of ["loadeddata", "play", "pause", "seeked"]) video.addEventListener(event, refreshSpill);
  if (!video.requestVideoFrameCallback) video.addEventListener("timeupdate", () => drawSpill(performance.now()));
  document.addEventListener("visibilitychange", refreshSpill);
  poster.addEventListener("load", refreshSpill);
}

const bootTrigger = monitor.querySelector(".crt-boot-trigger");
new IntersectionObserver(([entry]) => {
  monitorBootInView = entry.isIntersecting;
  syncMonitorBoot();
}, { rootMargin: "0px 0px -24px" }).observe(bootTrigger);
syncMonitorBoot();

function syncMotion() {
  syncPlayback();
  syncMonitor();
}

document.addEventListener("visibilitychange", syncMotion);
reducedMotion.addEventListener("change", syncMotion);
desktop.addEventListener("change", syncMonitor);

const marquee = document.querySelector(".marquee");
new IntersectionObserver(([entry]) => {
  marquee.toggleAttribute("data-ticker-visible", entry.isIntersecting);
}).observe(marquee);

const projectDialog = document.querySelector(".project-dialog");
const projectTitle = document.querySelector("#project-title");

for (const button of document.querySelectorAll('[data-category]:not([aria-controls="channel-dialog"])')) {
  button.addEventListener("click", () => {
    projectTitle.textContent = button.dataset.category;
    projectDialog.showModal();
  });
}

projectDialog.addEventListener("click", (event) => {
  if (event.target === projectDialog) projectDialog.close();
});

const cover = document.querySelector(".cover");
const about = document.querySelector(".about");
const editorial = document.querySelector(".editorial");
const contacts = document.querySelector(".contacts");
const contactGlint = contacts.querySelector(".contacts-glint-trigger");
const glintEntrance = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting || !canAnimateScroll()) return;
  contacts.dataset.glintVisible = "";
  glintEntrance.unobserve(entry.target);
}, { rootMargin: "0px 0px -14px" });

// Keep the small drift effects in browsers that do not have scroll timelines.
const driftFallback = CSS.supports("animation-timeline: scroll()") ? null : new Map();
const driftLayers = ".cover-glass-left, .cover-glass-right, .cover-portfolio, .cover-telegram, " +
  ".experience-intro-motion, .experience-city-motion, .experience-title, .experience-entry, " +
  ".journal-paper-left, .journal-paper-right, .contact-title-motion, .contact-links .art-link";
let driftFrame = null;
let journalProgress;
const clampProgress = value => Math.max(0, Math.min(1, value));

function paintFallbackDrift() {
  driftFrame = null;
  const height = window.innerHeight;
  const enabled = canAnimateScroll();
  const glassProgress = (window.scrollY - 24) / Math.max(1, cover.clientWidth * 1100 / 3320 - 24);
  const groups = Array.from(driftFallback, ([section, layers]) => ({
    section, layers, bounds: section.getBoundingClientRect()
  }));
  for (const { section, layers, bounds } of groups) {
    let progress = -bounds.top / (bounds.height * .63);
    if (section === about) {
      const span = height + bounds.height;
      progress = (height - bounds.top - span * .19) / (span * .39);
    }
    if (section === editorial) {
      progress = (height * .92 - bounds.top - bounds.height * .61) / (height * .68);
      const span = height + bounds.height;
      const wave = enabled ? clampProgress((height - bounds.top - span * .14) / (span * .44)) : 0;
      if (wave !== journalProgress) {
        journalProgress = wave;
        section.style.setProperty("--journal-sweep", `${wave * 335 - 135}%`);
        section.style.setProperty("--journal-light", String(Math.min(wave * 4, (1 - wave) * 4, 1)));
      }
    }
    if (section === contacts) {
      const span = height + bounds.height;
      progress = (height - bounds.top - span * .04) / (span * .47);
    }
    for (const layer of layers) {
      const { element } = layer;
      if (element.matches(".contact-title-motion")) {
        const span = Math.min(height, bounds.height) + Math.abs(height - bounds.height) * .88;
        const titleProgress = reducedMotion.matches ? 0 : clampProgress((height - bounds.top) / span);
        if (layer.progress !== titleProgress) {
          layer.progress = titleProgress;
          element.style.setProperty("--contact-title-progress", titleProgress);
        }
        continue;
      }
      let layerProgress = (progress - layer.delay) / (1 - layer.delay);
      if (element.matches(".cover-glass-left")) layerProgress = glassProgress;
      const p = enabled ? clampProgress(layerProgress) : 0;
      if (p === layer.progress) continue;
      layer.progress = p;
      layer.element.style.transform = p === 0 ? "" :
        `translate(${p * layer.x}px, ${p * layer.y}px) rotate(${p * layer.turn}deg)`;
    }
  }
}

function scheduleFallbackDrift() {
  if (driftFallback?.size && driftFrame === null) driftFrame = requestAnimationFrame(paintFallbackDrift);
}

if (driftFallback) {
  window.addEventListener("scroll", scheduleFallbackDrift, { passive: true });
  window.addEventListener("resize", scheduleFallbackDrift);
}

function registerFallbackDrift(section) {
  if (!driftFallback) return;
  driftFallback.set(section, Array.from(section.querySelectorAll(driftLayers), element => {
    const style = getComputedStyle(element);
    const number = property => parseFloat(style.getPropertyValue(property)) || 0;
    return { element, x: number("--drift-x"), y: number("--drift-y"), turn: number("--drift-turn"),
      delay: element.matches(".cover-telegram, .experience-city-motion, .experience-entry") ? .08 : 0, progress: 0 };
  }));
  scheduleFallbackDrift();
}

for (const section of [cover, about, editorial, contacts]) registerFallbackDrift(section);

function syncScrollMotion() {
  scheduleFallbackDrift();
  glintEntrance.unobserve(contactGlint);
  if (canAnimateScroll() && !contacts.hasAttribute("data-glint-visible")) glintEntrance.observe(contactGlint);
}
desktop.addEventListener("change", syncScrollMotion);
reducedMotion.addEventListener("change", syncScrollMotion);
syncScrollMotion();

const fineWheel = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
let wheelFrame = null;
let wheelPosition = 0;
let wheelTarget = 0;
let wheelApplied = 0;
let wheelTime = 0;
let preciseWheelUntil = 0;

function stopWheelGlide() {
  if (wheelFrame === null) return;
  cancelAnimationFrame(wheelFrame);
  wheelFrame = null;
}

function glideWheel(now) {
  if (Math.abs(window.scrollY - wheelApplied) > 1) {
    wheelFrame = null;
    return;
  }
  const elapsed = Math.min(Math.max(now - wheelTime, 0), 40);
  wheelTime = now;
  const distance = wheelTarget - wheelPosition;
  const settled = Math.abs(distance) < 1;
  wheelPosition = settled ? wheelTarget : wheelPosition + distance * (1 - Math.exp(-elapsed / 60));
  window.scrollTo({ top: wheelPosition, behavior: "instant" });
  wheelApplied = window.scrollY;
  wheelFrame = settled ? null : requestAnimationFrame(glideWheel);
}

function onMouseWheel(event) {
  if (reducedMotion.matches || !fineWheel.matches || event.defaultPrevented || !event.cancelable ||
      event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest?.("dialog")) {
    stopWheelGlide();
    return;
  }

  const mode = event.deltaMode;
  const { deltaX, deltaY } = event;
  const now = performance.now();
  // Leave native precision scrolling and its momentum to the pointing device.
  if (deltaX || (mode === 0 && (Math.abs(deltaY) < 36 || !Number.isInteger(deltaY)))) {
    preciseWheelUntil = now + 180;
    stopWheelGlide();
    return;
  }
  if (!deltaY || (mode === 0 && now < preciseWheelUntil)) return;

  const viewportHeight = window.innerHeight;
  const step = deltaY * (mode === 1 ? 17 : mode === 2 ? viewportHeight : 1);
  const current = window.scrollY;
  const maxScroll = document.scrollingElement.scrollHeight - viewportHeight;
  const continuing = wheelFrame !== null && Math.abs(current - wheelApplied) <= 1;
  const queued = continuing && Math.sign(wheelTarget - current) === Math.sign(step) ? wheelTarget : current;
  const limit = viewportHeight * 1.4;
  const target = Math.max(0, Math.min(maxScroll, current + Math.min(limit, Math.max(-limit, queued + step - current))));
  if (target === current && !continuing) return;
  event.preventDefault();
  wheelTarget = target;
  if (continuing) return;
  stopWheelGlide();
  wheelPosition = wheelApplied = current;
  wheelTime = now;
  wheelFrame = requestAnimationFrame(glideWheel);
}

function syncWheelGlide() {
  window.removeEventListener("wheel", onMouseWheel);
  stopWheelGlide();
  if (fineWheel.matches && !reducedMotion.matches) {
    window.addEventListener("wheel", onMouseWheel, { passive: false });
  }
}

for (const event of ["keydown", "pointerdown", "blur", "resize"]) {
  window.addEventListener(event, stopWheelGlide, { capture: true });
}
reducedMotion.addEventListener("change", syncWheelGlide);
fineWheel.addEventListener("change", syncWheelGlide);
syncWheelGlide();
