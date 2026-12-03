(() => {
  "use strict";

  const frames = {
    "boss/crouch": [2, 100, 90, 80],
    "boss/defeated": [94, 100, 90, 80],
    "boss/hit": [186, 100, 90, 80],
    "boss/idle": [278, 100, 90, 80],
    "boss/slam": [370, 100, 90, 80],
    "boss/windup": [462, 100, 90, 80],
    "courier/crash": [554, 100, 90, 80],
    "courier/ride1": [646, 100, 90, 80],
    "courier/ride2": [2, 182, 90, 80],
    "courier/ride3": [94, 182, 90, 80],
    "courier/ride4": [186, 182, 90, 80],
    "courier/squash": [278, 182, 90, 80],
    "fx/growth": [631, 510, 57, 62],
    "fx/impact": [94, 592, 42, 39],
    "fx/pickup1": [690, 510, 44, 49],
    "fx/pickup2": [736, 510, 44, 49],
    "fx/pickup3": [2, 592, 44, 49],
    "fx/pickup4": [48, 592, 44, 49],
    "fx/shot1": [346, 592, 52, 22],
    "fx/shot2": [400, 592, 52, 22],
    "fx/shot3": [454, 592, 52, 22],
    "fx/shot4": [508, 592, 52, 22],
    "fx/wave1": [138, 592, 50, 35],
    "fx/wave2": [190, 592, 50, 35],
    "fx/wave3": [242, 592, 50, 35],
    "fx/wave4": [294, 592, 50, 35],
    "hero/tier0/fall": [370, 182, 90, 80],
    "hero/tier0/idle": [462, 182, 90, 80],
    "hero/tier0/land": [554, 182, 90, 80],
    "hero/tier0/rise": [646, 182, 90, 80],
    "hero/tier0/run1": [2, 264, 90, 80],
    "hero/tier0/run2": [94, 264, 90, 80],
    "hero/tier0/run3": [186, 264, 90, 80],
    "hero/tier0/shoot": [278, 264, 90, 80],
    "hero/tier1/fall": [370, 264, 90, 80],
    "hero/tier1/idle": [462, 264, 90, 80],
    "hero/tier1/land": [554, 264, 90, 80],
    "hero/tier1/rise": [646, 264, 90, 80],
    "hero/tier1/run1": [2, 346, 90, 80],
    "hero/tier1/run2": [94, 346, 90, 80],
    "hero/tier1/run3": [186, 346, 90, 80],
    "hero/tier1/shoot": [278, 346, 90, 80],
    "hero/tier2/fall": [370, 346, 90, 80],
    "hero/tier2/idle": [462, 346, 90, 80],
    "hero/tier2/land": [554, 346, 90, 80],
    "hero/tier2/rise": [646, 346, 90, 80],
    "hero/tier2/run1": [2, 428, 90, 80],
    "hero/tier2/run2": [94, 428, 90, 80],
    "hero/tier2/run3": [186, 428, 90, 80],
    "hero/tier2/shoot": [278, 428, 90, 80],
    "hero/tier3/fall": [370, 428, 90, 80],
    "hero/tier3/idle": [462, 428, 90, 80],
    "hero/tier3/land": [554, 428, 90, 80],
    "hero/tier3/rise": [646, 428, 90, 80],
    "hero/tier3/run1": [2, 510, 90, 80],
    "hero/tier3/run2": [94, 510, 90, 80],
    "hero/tier3/run3": [186, 510, 90, 80],
    "hero/tier3/shoot": [278, 510, 90, 80],
    "portrait/defeated": [2, 2, 100, 96],
    "portrait/dismiss": [104, 2, 100, 96],
    "portrait/lol": [206, 2, 86, 96],
    "portrait/shock": [294, 2, 100, 96],
    "portrait/shout": [396, 2, 100, 96],
    "portrait/silence": [498, 2, 86, 96],
    "portrait/sixty-seven": [586, 2, 86, 96],
    "portrait/smug": [674, 2, 86, 96],
    "turnaround/hero-back": [370, 510, 35, 72],
    "turnaround/hero-front": [407, 510, 35, 72],
    "turnaround/hero-side": [444, 510, 28, 72],
    "turnaround/hr-back": [474, 510, 58, 72],
    "turnaround/hr-front": [534, 510, 59, 72],
    "turnaround/hr-side": [595, 510, 34, 72],
  };
  const atlas = new Image();
  atlas.decoding = "async";
  const ready = new Promise(resolve => {
    atlas.onload = () => resolve(true);
    atlas.onerror = () => resolve(false);
  });
  atlas.src = new URL("sm-sprite-atlas.webp", document.currentScript.src).href;

  function has(name) {
    return atlas.complete && atlas.naturalWidth > 0 && Object.hasOwn(frames, name);
  }

  function size(name) {
    if (!Object.hasOwn(frames, name)) return null;
    const [, , width, height] = frames[name];
    return { width, height };
  }

  function draw(ctx, name, x, y, width, height, { flip = false, anchor = "center", alpha = 1 } = {}) {
    if (!has(name)) return false;
    const [left, top, sourceWidth, sourceHeight] = frames[name];
    const drawWidth = Math.max(1, Math.round(width ?? (height === undefined ? sourceWidth : height * sourceWidth / sourceHeight)));
    const drawHeight = Math.max(1, Math.round(height ?? (width === undefined ? sourceHeight : width * sourceHeight / sourceWidth)));
    const offsetX = anchor === "corner" ? 0 : -Math.floor(drawWidth / 2);
    const offsetY = anchor === "feet" ? -drawHeight : anchor === "top" || anchor === "corner" ? 0 : -Math.floor(drawHeight / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= alpha;
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(atlas, left, top, sourceWidth, sourceHeight, offsetX, offsetY, drawWidth, drawHeight);
    ctx.restore();
    return true;
  }

  window.smSprites = Object.freeze({ ready, has, size, draw });
})();
