(() => {
  "use strict";

  const WIDTH = 480;
  const HEIGHT = 270;
  const INK = "#171426";
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const unit = value => clamp(value, 0, 1);
  const ease = value => 1 - (1 - unit(value)) ** 3;
  const smooth = value => { const t = unit(value); return t * t * (3 - 2 * t); };
  const strideSequence = [1, 2, 3, 2];
  const clipSizes = {
    "title-hero": [256, 208],
    "title-dog": [128, 112],
    "hero-pit": [128, 128],
    "hero-bike-hit": [128, 128],
    "hero-hr-hit": [128, 128],
    "hr-ko": [192, 176],
    "hero-cry-ozon": [192, 176],
    "hero-cry-wb": [192, 176],
    "hero-throw": [256, 176],
    portraits: [96, 96]
  };
  const portraitFrames = {
    dismissive: 0, asking: 1, stern: 2, intrigued: 3, wry: 4, defiant: 5, amused: 6, triumphant: 7
  };
  const crying = {
    ozon: {
      x: 83, y: 56, surface: 219,
      counter: [0, 224, 96, 224, 253, 213, 480, 213, 480, 270, 0, 270],
      eyes: [[102, 62, 125, 62], [104, 70, 125, 69], [105, 75, 125, 72], [103, 79, 125, 78],
        null, null, [105, 71, 126, 67], [104, 75, 125, 73]]
    },
    wb: {
      x: 62, y: 48, surface: 221,
      counter: [0, 222, 480, 222, 480, 270, 0, 270],
      eyes: [[113, 74, 133, 74], [113, 76, 134, 78], [114, 81, 135, 80], null,
        null, [114, 79, 136, 80], [115, 77, 134, 77], [115, 78, 136, 78]]
    }
  };
  const throwOrigin = { x: 72, y: 69 };
  const throwRate = 7.5;
  const throwCycle = 2.64;
  const throws = [
    { frame: 3, x: 192, y: 87, direction: 1 },
    { frame: 5, x: 54, y: 94, direction: -1 }
  ];

  window.createMontanaArt = (ctx, timing) => {
    const game = ctx.canvas.closest(".game-program");
    const dialogueBox = game.querySelector(".quest-dialogue");
    const images = new Map();
    const transitionRank = [];
    const journey = window.createMontanaJourneyArt(ctx, timing);
    let facade;
    let speechFloor = 175;
    let loaded = false;
    let lastPlayer;
    let lastSkills = 0;
    let grewAt = -10;
    ctx.imageSmoothingEnabled = false;

    const flags = [
      { x: 18, y: 59, w: 17, h: 9 },
      { x: 100, y: 4, w: 43, h: 18 },
      { x: 189, y: 4, w: 35, h: 16 },
      { x: 275, y: 4, w: 36, h: 18 },
      { x: 351, y: 57, w: 24, h: 12 }
    ];
    const artFiles = ["title-bg", "castle-front", "computer", "courier", "win-bg", "ozon-bg", "wb-bg", "stomp", "ground-a", "ground-b"];
    async function readImage(key, prefix) {
      const image = new Image();
      image.decoding = "async";
      image.src = `assets/sm-${prefix}-${key}.webp`;
      await image.decode();
      images.set(key, image);
    }
    const ready = Promise.all([
      window.smSprites.ready,
      journey.ready,
      ...artFiles.map(key => readImage(key, "scene")),
      ...Object.keys(clipSizes).map(key => readImage(key, "motion"))
    ]).then(([sprites]) => {
      if (!sprites) return false;
      makeFacade();
      game.dataset.illustrated = "";
      loaded = true;
      return true;
    }).catch(() => false);

    new ResizeObserver(() => {
      if (dialogueBox.hidden) return;
      const bounds = game.getBoundingClientRect();
      if (bounds.height) speechFloor = (dialogueBox.getBoundingClientRect().top - bounds.top) * HEIGHT / bounds.height - 4;
    }).observe(dialogueBox);

    for (let y = 0; y < 15; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const salt = ((x * 3137) ^ (y * 9781) ^ ((x + 31) * (y + 151))) & 255;
        transitionRank.push({ x: x * 20, y: y * 18, rank: (salt / 255) * .75 + (y / 15) * .25 });
      }
    }

    function surface(width, height) {
      const image = document.createElement("canvas");
      image.width = width;
      image.height = height;
      return image;
    }

    function box(color, x, y, width, height) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    }

    function polygon(points) {
      ctx.beginPath();
      ctx.moveTo(Math.round(points[0]), Math.round(points[1]));
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(Math.round(points[i]), Math.round(points[i + 1]));
      ctx.closePath();
    }

    function shape(color, ...points) {
      polygon(points);
      ctx.fillStyle = color;
      ctx.fill();
    }

    function words(value, x, y, size, color) {
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = `${size}px Cozette, monospace`;
      ctx.fillText(value, Math.round(x), Math.round(y));
    }

    function spark(x, y, size, color) {
      box(color, x - size, y, size * 2 + 1, 1);
      box(color, x, y - size, 1, size * 2 + 1);
    }

    function backdrop(name, x = 0, y = 0, width = WIDTH, height = HEIGHT) {
      ctx.drawImage(images.get(name), Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    }

    const sprite = (...args) => window.smSprites.draw(ctx, ...args);

    function drawFrame(name, index, left, top, scale = 1, flip = false) {
      const [width, height] = clipSizes[name];
      const drawWidth = Math.round(width * scale);
      const drawHeight = Math.round(height * scale);
      ctx.save();
      ctx.translate(Math.round(left) + (flip ? drawWidth : 0), Math.round(top));
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(images.get(name), index % 4 * width, Math.floor(index / 4) * height, width, height,
        0, 0, drawWidth, drawHeight);
      ctx.restore();
    }

    function drawOnGround(name, index, x, y, scale, flip = false) {
      const [width, height] = clipSizes[name];
      drawFrame(name, index, x - width * scale / 2, y - (height - 3) * scale, scale, flip);
    }

    function makeFacade() {
      const image = images.get("castle-front");
      facade = surface(image.width, image.height);
      const painter = facade.getContext("2d");
      painter.drawImage(image, 0, 0);
      for (const flag of flags) {
        painter.clearRect(flag.x + 2, Math.max(0, flag.y - 4), flag.w + 3, flag.h + 8);
      }
    }

    function ripples(time, title) {
      // The title shore occupies the left foreground. The open water starts to its right.
      for (let i = 0; i < 53; i += 1) {
        const t = (time * (.57 + (i % 7) * .11) + i * .383) % 1;
        const y = (title ? 179 : 168) + (i * 13) % (title ? 66 : 38);
        const minX = title ? (y > 225 ? 321 : 164) : 0;
        const x = minX + ((i * 73 + time * (8 + (i % 7))) % (WIDTH - minX));
        if (x + 18 > WIDTH || (title && x < 231 && y >= 210)) continue;
        const light = Math.sin(t * Math.PI);
        ctx.globalAlpha = light * (title && i % 4 === 0 ? .50 : .30);
        const tint = title && x > 222 && x < 320 ? "#ffd6b8" : "#d8fffb";
        box(tint, Math.floor(x / 2) * 2, y, Math.round((4 + (i % 9) * 2) * light), i % 6 === 0 ? 2 : 1);
      }
      ctx.globalAlpha = 1;
    }

    function drift(time, count, bright = false) {
      for (let i = 0; i < count; i += 1) {
        const run = (i * 71 + time * (26 + i % 34)) % (WIDTH + 96);
        const x = WIDTH + 28 - run;
        const y = 9 + (i * 37) % 200 + Math.sin(time * 2.14 + i) * 3;
        const stretch = 2 + i % 12;
        box(bright ? "#ffe6c659" : "#fef4d33a", x, y, stretch, 1);
        if (i % 5 === 0) box("#fff1c843", x - 2, y + 1, 2, 1);
      }
    }

    function titleScene(state) {
      backdrop("title-bg");
      const gust = state.time * .86 + Math.sin(state.time * 2.1) * .13;
      const frame = state.motion ? Math.floor(gust * 8) % 8 : 0;
      if (state.motion) ripples(state.time, true);
      box("#211e3860", 11, 243, 52, 4);
      box("#211e384d", 87, 250, 97, 5);
      drawFrame("title-dog", frame, -22, 136);
      drawFrame("title-hero", frame, 14, 48);
      if (state.motion) drift(state.time, 27, true);
    }

    function castle(gate, time, floor) {
      const x = Math.round(gate - 137);
      const y = floor - 152;
      const sx = 272 / facade.width;
      const sy = 154 / facade.height;
      ctx.drawImage(facade, x, y, 272, 154);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      for (const [index, flag] of flags.entries()) {
        box("#755968", flag.x, flag.y - 2, 2, flag.h + 10);
        box("#f1bc8a", flag.x, flag.y - 3, 2, 2);
        for (let section = 0; section < flag.w; section += 2) {
          const progress = section / flag.w;
          const bend = Math.round(Math.sin(time * 12 - progress * 5 + index) * 7 * progress);
          const slack = Math.round(progress * 3);
          const height = flag.h - Math.round(progress * (progress > .82 ? 9 : 4));
          const color = (Math.sin(time * 12 - progress * 6 + index) > -.23) ? "#b44258" : "#8c3049";
          box(color, flag.x + 2 + section, flag.y + bend + slack, 2, height);
          box("#e88378", flag.x + 2 + section, flag.y + bend + slack, 2, 2);
          if (progress < .62) box("#d45c64", flag.x + 2 + section, flag.y + bend + slack + 3, 2, 2);
        }
      }
      ctx.restore();
    }

    function hero(actor, screenX, time, { scale = 1, pose, motion = true } = {}) {
      const walking = Math.abs(actor.vx) > 40;
      const stride = Math.floor(time * 14) % strideSequence.length;
      pose ??= time - actor.shotAt < .22 ? "shoot" : !actor.grounded ? (actor.vy < 0 ? "rise" : "fall") :
        time - actor.landAt < .105 ? "land" : walking ? `run${strideSequence[stride]}` : "idle";
      const opacity = actor.invincible > 0 && Math.floor(time * 14) % 2 !== 0 && motion ? .57 : 1;
      const settle = motion ? (pose === "land" ? -3 : pose === "shoot" ? -1 : pose === "rise" ? 2 : 0) : 0;
      const bob = pose === "idle" && motion ? Math.round((1 + Math.sin(time * 4)) / 2) : 0;
      if (actor.grounded) {
        box("#19162461", screenX - 13 * scale, actor.y - 1, 26 * scale, 4);
        box("#1916246d", screenX - 8 * scale, actor.y, 16 * scale, 2);
      }
      sprite(`hero/tier${actor.skills}/${pose}`, screenX, actor.y - bob, 90 * scale - settle, 80 * scale + settle,
        { flip: actor.facing < 0, anchor: "feet", alpha: opacity });
    }

    function courier(enemy, screenX, y, time, pose, alpha = 1) {
      const frame = pose ?? `ride${Math.floor(time * 14) % 4 + 1}`;
      sprite(`courier/${frame}`, screenX, y, 72, 64, { flip: enemy.facing > 0, anchor: "feet", alpha });
    }

    function hardSkill(x, y, time, phase = 0, bullet = false) {
      const py = y + (bullet ? 0 : Math.round(Math.sin(time * 5.2 + phase) * 4));
      const index = Math.floor(time * (bullet ? 20 : 10) + phase) % 4 + 1;
      sprite(`fx/${bullet ? "shot" : "pickup"}${index}`, x, py, bullet ? 43 : 40, bullet ? 19 : 45);
    }

    function particles(items, camera = 0) {
      for (const piece of items) {
        ctx.globalAlpha = unit(piece.life / .36);
        box(piece.color, piece.x - camera, piece.y, piece.size, piece.size);
      }
      ctx.globalAlpha = 1;
    }

    function levelScene(state, loss = false) {
      const { time, camera, level, player, effects, skills, motion } = state;
      journey.sky(state);
      const gate = level.door - camera;
      if (state.levelIndex === 1 && gate < WIDTH + 138) castle(gate, motion ? time : 0, level.floor);
      journey.earth(state);
      for (const item of skills) {
        if (!item.claimed && item.x - camera > -26 && item.x - camera < WIDTH + 26) {
          hardSkill(item.x - camera, item.y, motion ? time : 0, item.x * .033);
        }
      }
      journey.encounters(state, loss);
      if (!loss) {
        particles(effects, camera);
        hero(player, player.x - camera, time, { motion });
      }
    }

    function pixelCurtain(progress, color = INK, center = null) {
      const amount = unit(progress);
      if (!amount) return;
      if (amount === 1) {
        box(color, 0, 0, WIDTH, HEIGHT);
        return;
      }
      ctx.globalAlpha = amount * .39;
      box(color, 0, 0, WIDTH, HEIGHT);
      for (const cell of transitionRank) {
        const distance = center ? Math.hypot(cell.x + 10 - center.x, cell.y + 9 - center.y) / 445 : 0;
        const rank = center ? cell.rank * .31 + distance * .69 : cell.rank;
        const seal = smooth((amount - rank * .82) / .18);
        if (!seal) continue;
        ctx.globalAlpha = seal;
        box(color, cell.x, cell.y, 20, 18);
      }
      ctx.globalAlpha = 1;
    }

    function waves(items, time) {
      const index = Math.floor(time * 23) % 4 + 1;
      for (const { x, y, direction } of items) {
        if (x < -38 || x > WIDTH + 38) continue;
        sprite(`fx/wave${index}`, x - direction * 10, y + 3, 57, 34, { flip: direction < 0, anchor: "feet" });
        for (let i = 0; i < 4; i += 1) {
          const spread = ((Math.floor(time * 64) + i * 5) % 20);
          box(i % 2 ? "#ffd19ba4" : "#da776e80", x - direction * spread, y - 3 - i * 3, 2, 1);
        }
      }
    }

    function glimmer(time) {
      for (const [index, x] of [51, 102, 207, 240, 368, 433, 456].entries()) {
        const phase = ((time * (.73 + index * .03) + index * .31) % 1);
        const y = 31 + (index * 23) % 113 + Math.sin(phase * 2 * Math.PI) * 2;
        if (phase < .64) spark(x, y, phase < .4 ? 1 : 2, index % 3 === 0 ? "#ffe1a3b4" : "#b3d5e59a");
      }
    }

    function bossFigure(state, screenY) {
      const { boss, mode, age, time } = state;
      if (mode === "boss-fall" || mode === "desk") {
        const index = mode === "boss-fall" ? Math.min(7, Math.floor(age * 8.6)) : 7;
        if (index >= 4) box("#190e27a9", boss.x - 68, screenY - 2, 134, 4);
        drawOnGround("hr-ko", index, boss.x, screenY, .84);
        return;
      }
      const airborne = boss.air > 5;
      const lamp = boss.attack?.lampAt && !boss.attack.impact && !boss.open;
      const bracing = boss.warning && (mode !== "demonstration" || age < timing.demoSlam - .28);
      const pose = airborne ? 4 : boss.hit > 0 ? 6 : boss.slam > 0 ? 3 : bracing ? 1 :
        boss.warning || lamp ? 2 : boss.open ? 7 : mode === "fight" ? 0 : 5;
      const sway = pose === 0 && state.motion ? Math.round((1 + Math.sin(time * 4)) / 2) : 0;
      journey.frame("hr_phase_poses", pose, boss.x - 87, screenY - 154 - boss.air - sway, 174, 154, boss.facing > 0);
    }

    function arenaLamp(state) {
      const { attack } = state.boss;
      const mount = 237;
      if (state.mode !== "fight" || !attack?.lampAt) {
        journey.frame("hr_falling_lamp", 0, mount - 35, -7, 70, 49);
        return;
      }
      const elapsed = state.age - attack.at;
      const remains = attack.lampAt - elapsed;
      const target = attack.x;
      if (remains > .47) {
        const wobble = state.motion && Math.floor(state.time * 9) % 2 !== 0 ? 1 : 0;
        journey.frame("hr_falling_lamp", wobble, mount - 35, -7, 70, 49);
      } else if (remains > 0) {
        const travel = 1 - remains / .47;
        const x = mount + (target - mount) * ease(travel);
        journey.frame("hr_falling_lamp", 2, x - 35, -4 + 182 * travel ** 1.4, 70, 49);
      } else if (remains > -.64) {
        ctx.globalAlpha = unit((remains + .64) * 3.5);
        journey.frame("hr_falling_lamp", 3, target - 40, 161);
        journey.frame("hr_attack_fx", 4 + Math.min(3, Math.floor(-remains * 10)), target - 40, 193);
        ctx.globalAlpha = 1;
      }
      if (remains > 0 && (attack.kind !== "cross" || elapsed > .68)) {
        const pose = state.motion ? Math.floor(state.time * 12) % 4 : 2;
        journey.frame("hr_attack_fx", pose, target - 40, 187);
        box("#ffd397b0", target - 29, 216, 58, 2);
      }
    }

    function dialoguePortrait(state) {
      const { actor, emotion, startedAt, typing } = state.dialogue;
      const elapsed = state.age - startedAt;
      const isHero = actor === "hero";
      box("#26192f51", 0, 0, WIDTH, HEIGHT);
      const scale = isHero ? .91 : 1.04;
      const insetX = isHero ? 128 : 340;
      const bob = state.motion && typing ? Math.round(Math.sin(elapsed * 12)) : 0;
      if (state.mode === "morning") {
        journey.frame("tyu_intro_portraits", emotion === "tired" ? 1 : 3, 92, speechFloor - 61 + bob, 69, 69);
        return;
      }
      drawFrame("portraits", portraitFrames[emotion], insetX - 48 * scale, speechFloor - 88 * scale + bob, scale);
    }

    function reloadGauge(player, time) {
      const progress = unit((time - player.shotAt) / timing.shotRecharge);
      const width = 42;
      const x = clamp(player.x - width / 2, 4, WIDTH - width - 4);
      const y = player.y - 62;
      const fill = Math.floor((width - 2) * progress);
      box("#160e1ed9", x - 1, y - 1, width + 2, 8);
      box(progress === 1 ? "#ffe0a2" : "#c09880", x, y, width, 6);
      box("#332438", x + 1, y + 1, width - 2, 4);
      box(progress === 1 ? "#ffcd76" : "#d49a60", x + 1, y + 1, fill, 4);
      box("#fff0c8", x + 1, y + 1, fill, 1);
    }

    function arenaScene(state, loss = false) {
      const { motion, mode, boss, player, effects, shots, age, time } = state;
      let shake = 0;
      if (motion && mode !== "intro" && mode !== "outro") {
        const strength = mode === "boss-fall" ? boss.shake * 5.3 : Math.min(.50, boss.shake) * 9.5;
        shake = Math.sin(time * 87) * strength;
        if (loss) shake = state.age < .29 ? Math.sin(time * 67) * (1 - state.age / .29) * 6 : 0;
      }
      box(INK, 0, 0, WIDTH, HEIGHT);
      ctx.save();
      ctx.translate(Math.round(shake), Math.round(shake * .38));
      journey.frame("hr_arena_lamp_clean", 0, -6, -2, WIDTH + 12, HEIGHT + 3);
      arenaLamp(state);
      if (motion) glimmer(time);
      if (state.dialogue) {
        ctx.restore();
        dialoguePortrait(state);
        return;
      }
      const underDemo = mode === "demonstration" && age < timing.demoSlam && boss.warning;
      if ((mode === "fight" && boss.warning) || underDemo) {
        const glow = motion ? .21 + Math.sin(time * 27) * .10 : .28;
        box(`rgba(249,125,83,${glow})`, 0, 215, WIDTH, 5);
        if (mode === "fight") words("ПРЫЖОК!", boss.x, 41, 12, "#ffdcac");
      }
      bossFigure(state, 217);
      if (mode === "fight") {
        const healthLeft = boss.x - (boss.maxHp * 12 - 2) / 2;
        words("HR", healthLeft - 14, 58, 11, "#fcead2");
        if (boss.open) words("Z", boss.x, 75, 12, "#fff0c4");
        for (let i = 0; i < boss.maxHp; i += 1) {
          box("#261e35", healthLeft + i * 12, 62, 10, 5);
          if (i < boss.hp) box(boss.open ? "#ffd395" : "#ef9296", healthLeft + i * 12 + 1, 63, 8, 3);
        }
        for (const shot of shots) {
          for (let i = 1; i < 5; i += 1) box(i % 2 ? "#94d4c590" : "#ad7fba72", shot.x - shot.direction * i * 6, shot.y + i % 3 - 3, 6, 2);
          hardSkill(shot.x, shot.y, time, 0, true);
        }
        if (boss.hit > .21) sprite("fx/impact", boss.x - 26, 142, 47, 42, { alpha: (boss.hit - .21) * 4.5 });
      }
      if (mode === "fight" || mode === "demonstration") waves(state.waves, time);
      if (!loss) {
        if (mode === "desk" && age >= timing.deskWalk) {
          sprite("turnaround/hero-side", player.x, 217, 18, 45, { anchor: "feet" });
        } else hero(player, player.x, time, { motion });
      }
      particles(effects);
      if (mode === "fight") reloadGauge(player, time);
      ctx.restore();
    }

    function impactFrame(age, impactAt, contact) {
      if (age < impactAt) return Math.floor(age / impactAt * contact);
      return Math.min(7, contact + Math.floor((age - impactAt) * 17));
    }

    function impactPose(state, x, floor, name, impactAt, contact, hang, flip) {
      const progress = unit(state.age / impactAt);
      const airborne = Math.sin(progress * Math.PI) * hang;
      const startAltitude = Math.max(0, floor - state.impact.y);
      const feet = floor - startAltitude * (1 - progress) - airborne;
      if (progress === 1) {
        box("#1b152485", x - 23, floor - 2, 46, 4);
      }
      drawOnGround(name, impactFrame(state.age, impactAt, contact), x, feet, .42 + state.player.skills * .025, flip);
    }

    function shaft(state) {
      const { age, impact, camera, motion, endCause, player, level } = state;
      const at = timing.lossImpact[endCause];
      const progress = unit(age / at);
      const pit = impact.pit;
      const widening = Math.round(smooth(progress) * 31);
      const left = Math.round(pit.from - camera) - widening;
      const right = Math.round(pit.to - camera) + widening;
      const center = (left + right) / 2;
      const depth = 344;
      const descent = Math.round((impact.y + depth - 229) * smooth(progress));
      const floor = impact.y + depth - descent;
      const stone = images.get(endCause === "ozon" ? "ground-a" : "ground-b");
      box(INK, 0, 0, WIDTH, HEIGHT);
      const wall = ctx.createLinearGradient(left, 0, right, 0);
      wall.addColorStop(0, "#342a43");
      wall.addColorStop(.24, "#241e33");
      wall.addColorStop(.62, "#1c1829");
      wall.addColorStop(1, "#382b42");
      box(wall, left, 0, right - left, HEIGHT);
      for (let row = Math.floor(descent / 26); row * 26 < descent + HEIGHT + 26; row += 1) {
        const y = row * 26 - descent;
        const notch = (row * 73) % 15;
        ctx.globalAlpha = .21;
        for (let x = left - stone.width; x > -stone.width; x -= stone.width) ctx.drawImage(stone, x, y);
        for (let x = right; x < WIDTH; x += stone.width) ctx.drawImage(stone, x, y);
        ctx.globalAlpha = 1;
        shape("#49364b", left - 11, y, left + notch, y + 5, left + notch - 7, y + 17, left - 16, y + 20);
        shape("#47374b", right + 11, y - 5, right - notch, y + 5, right - notch + 6, y + 17, right + 14, y + 14);
        box("#72586e", left - 14, y + 4, 13 + notch, 2);
        box("#67536b", right - notch + 5, y + 5, 15, 2);
      }
      if (floor < HEIGHT) {
        box("#403346", 0, floor, WIDTH, HEIGHT - floor);
        for (let x = 0; x < WIDTH; x += stone.width) {
          ctx.globalAlpha = .41;
          ctx.drawImage(stone, x, Math.round(floor));
        }
        ctx.globalAlpha = 1;
        box("#ac8b76", 0, floor, WIDTH, 3);
      }

      const streetEdge = level.floor + 57 - descent;
      if (streetEdge > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, WIDTH, streetEdge);
        ctx.clip();
        ctx.translate(0, -descent);
        levelScene(state, true);
        const seam = ctx.createLinearGradient(0, level.floor + 43, 0, level.floor + 57);
        seam.addColorStop(0, "#17142600");
        seam.addColorStop(1, INK);
        box(seam, 0, level.floor + 43, WIDTH, 14);
        ctx.restore();
      }

      const x = impact.x - camera + (center - impact.x + camera) * smooth(progress);
      const landingY = impact.y + depth * progress ** 1.65 - descent;
      if (motion && descent > 57 && progress < .94) {
        for (let i = 0; i < 15; i += 1) {
          const streak = (i * 43 + 540 - descent * 1.6) % HEIGHT;
          const driftX = left + 5 + ((i * 93) % Math.max(12, right - left - 11));
          box(i % 3 ? "#a08a9c45" : "#d8b3966b", driftX, streak, 1 + i % 2, 7 + i % 14);
        }
      }
      if (progress === 1) box("#1b152485", x - 26, floor - 2, 52, 4);
      drawOnGround("hero-pit", impactFrame(age, at, 3), x, landingY,
        .42 + player.skills * .025 + progress * .11, impact.direction < 0);
      particles(state.effects);
    }

    function lossAction(state) {
      const { endCause, impact, age, camera, time, level } = state;
      const at = timing.lossImpact[endCause];
      if (endCause === "courier") {
        levelScene(state, true);
        const route = ease(age / at);
        const x = impact.x - camera + 38 * impact.direction * route;
        const bike = impact.enemyX - camera + 23 * impact.direction * ease(age / .35);
        courier({ facing: impact.direction }, bike, level.floor + (age > .5 ? 2 : 0), time,
          age < .24 ? "crash" : "squash");
        impactPose(state, x, level.floor, "hero-bike-hit", at, 5, 30, impact.direction > 0);
        if (age < .24) sprite("fx/impact", impact.x - camera, impact.y - 20, 45, 37, { alpha: 1 - age / .24 });
        particles(state.effects);
      } else if (endCause === "hr") {
        arenaScene(state, true);
        const stop = clamp(impact.x + impact.direction * -35 * ease(age / at), 27, 452);
        impactPose(state, stop, 217, "hero-hr-hit", at, 4, 33, false);
        if (age < .21) sprite("fx/impact", impact.x, impact.y - 19, 47, 41, { alpha: 1 - age / .21 });
      } else if (impact.pit) {
        shaft(state);
      } else {
        levelScene(state, true);
        const x = impact.x - camera - impact.direction * 23 * ease(age / at);
        impactPose(state, x, level.floor, "hero-hr-hit", at, 4, 23, impact.direction > 0);
        if (age < .24) sprite("fx/impact", impact.x - camera, impact.y - 20, 45, 37, { alpha: 1 - age / .24 });
        particles(state.effects);
      }
      const p = (age - at - timing.lossHold) / timing.fadeOut;
      if (p > 0) pixelCurtain(p);
    }

    const cryingFrame = time => Math.floor(time * 6) % 8;

    function tears(time, setting) {
      const interval = .13;
      const latest = Math.floor(time / interval);
      for (let emission = Math.max(0, latest - 7); emission <= latest; emission += 1) {
        const born = emission * interval;
        const age = time - born;
        const eye = emission % 2 * 2;
        const eyes = setting.eyes[cryingFrame(born)];
        if (!eyes || age >= .83) continue;
        const startX = setting.x + eyes[eye];
        const startY = setting.y + eyes[eye + 1];
        const driftX = eye ? 8 : -11;
        if (age < .64) {
          const p = age / .64;
          const x = startX + driftX * p * p;
          const y = startY + (setting.surface - startY) * p * p;
          const tail = Math.round(2 + p * 7);
          box("#559bddbc", x + 1, y - tail + 1, 2, tail);
          box("#a8defa", x, y - tail, 2, tail + 1);
          box("#e8fbff", x, y - 1, 2, 2);
        } else {
          const bounce = (age - .64) / .19;
          for (const direction of [-1, 1]) {
            const x = startX + driftX + direction * bounce * 15;
            const y = setting.surface - Math.sin(Math.PI * bounce) * 8;
            box("#9bd9f79e", x, y, 2, 1);
          }
        }
      }
    }

    function inFrontOf(name, outline) {
      ctx.save();
      polygon(outline);
      ctx.clip();
      backdrop(name);
      ctx.restore();
    }

    function lossReveal(state) {
      const after = { hr: "stomp", wildberries: "wb", gull: "wb", oil: "ozon" };
      const image = after[state.endCause] || state.endCause;
      const elapsed = state.age + (state.mode === "lost" ? timing.blackHold + timing.fadeIn : 0);
      const setting = crying[image];
      if (setting) {
        const time = Math.max(0, elapsed - timing.blackHold);
        const plate = `${image}-bg`;
        backdrop(plate);
        drawFrame(`hero-cry-${image}`, state.motion ? cryingFrame(time) : 0, setting.x, setting.y);
        inFrontOf(plate, setting.counter);
        if (state.motion) tears(time, setting);
      } else {
        backdrop(image);
      }
      if (state.motion && image === "courier") {
        for (let i = 0; i < 49; i += 1) {
          const x = (i * 43 - state.time * 99 % WIDTH + WIDTH) % WIDTH;
          const y = (i * 29 + state.time * 157) % HEIGHT;
          box(i % 5 ? "#aacbe15e" : "#f2d69a88", x, y, 2, 7 + i % 6);
          box("#b9d1e338", x + 2, y - 4, 1, 6);
        }
      }
      if (state.mode === "loss-reveal") pixelCurtain(1 - (state.age - timing.blackHold) / timing.fadeIn);
    }

    function deskScene(state) {
      const step = state.age - timing.deskWalk;
      const closeUp = smooth((step - .10) / .42);
      if (closeUp < 1) arenaScene(state);
      if (closeUp > 0) {
        ctx.globalAlpha = closeUp;
        backdrop("computer");
        if (state.motion) glimmer(state.time);
        ctx.globalAlpha = 1;
      }
      const glow = (step - timing.deskHold) / timing.deskLight;
      if (glow > 0) pixelCurtain(smooth(glow), "#fff0c8", { x: 398, y: 170 });
    }

    function flyingCash(phase) {
      for (const hand of throws) {
        for (let i = 0; i < 13; i += 1) {
          const age = phase - hand.frame / throwRate - i * .024;
          const lifetime = 1.16 + (i % 5) * .10;
          if (age < 0 || age > lifetime) continue;
          const speedX = 29 + (i * 29) % 89;
          const lift = 68 + (i * 41) % 81;
          const x = throwOrigin.x + hand.x + hand.direction * speedX * age;
          const y = throwOrigin.y + hand.y - lift * age + (61 + i % 5 * 9) * age * age;
          const spin = age * (9 + i % 8) * (i % 3 ? 1 : -1) + i;
          const yaw = (1 + Math.cos(spin * .95)) * .5;
          const width = 8 + (i * 3) % 7;
          const height = 2 + Math.floor(yaw * 6);
          ctx.save();
          ctx.translate(Math.round(x), Math.round(y));
          ctx.rotate(spin);
          ctx.globalAlpha = Math.min(1, (lifetime - age) * 6);
          shape("#47795f", -width / 2, -height / 2, width / 2 - 1, -height / 2 - 1, width / 2 + 1, height / 2, -width / 2, height / 2 + 1);
          box(i % 3 ? "#a5ce71" : "#d8d78e", -width / 2 + 1, -height / 2, width - 2, height);
          if (height >= 4) {
            box("#64846b", -2, -1, 4, 2);
            box("#daeea3", -width / 2 + 1, -height / 2, width - 3, 1);
          }
          ctx.restore();
          if (i % 7 === 0 && age < .19) spark(x, y - 4, 2, "#ffeb98");
        }
      }
    }

    function winScene(state) {
      const elapsed = state.age + (state.mode === "win" ? timing.fadeIn : 0);
      const phase = Math.max(0, elapsed - .35) % throwCycle;
      const forward = Math.min(7, Math.floor(phase * throwRate));
      const reset = Math.max(0, Math.floor((phase - 1.59) * 8.5));
      const frame = state.motion ? Math.max(0, forward - reset) : 0;
      backdrop("win-bg");
      drawFrame("hero-throw", frame, throwOrigin.x, throwOrigin.y);
      inFrontOf("win-bg", [0, 241, 480, 241, 480, 270, 0, 270]);
      if (state.motion) {
        glimmer(state.time);
        flyingCash(phase);
      }
      if (state.mode === "win-reveal") pixelCurtain(1 - state.age / timing.fadeIn, "#fff0c8", { x: 398, y: 170 });
    }

    function render(state) {
      if (!loaded) {
        box(INK, 0, 0, WIDTH, HEIGHT);
        return;
      }
      if (lastPlayer === state.player && state.player.skills > lastSkills) grewAt = state.time;
      if (lastPlayer !== state.player) grewAt = -10;
      lastPlayer = state.player;
      lastSkills = state.player.skills;
      const { mode, age, time, motion } = state;
      switch (mode) {
        case "title":
          titleScene(state);
          break;
        case "wake":
        case "morning":
        case "dress":
          journey.bedroom(state);
          if (state.dialogue) dialoguePortrait(state);
          if (mode === "wake") pixelCurtain(1 - age / .65);
          break;
        case "exit-home":
          journey.departure(state, hero);
          pixelCurtain(Math.max(1 - age / .27, (age - timing.exitHome + .30) / .30));
          break;
        case "flight":
          journey.flight(state, pixelCurtain);
          break;
        case "level":
        case "board":
        case "gate":
          levelScene(state);
          if (motion && time - grewAt < .48) sprite("fx/growth", state.player.x - state.camera, state.player.y - 21, 86, 74,
            { alpha: .66 * (1 - (time - grewAt) / .48) });
          if (mode === "level") pixelCurtain(1 - age / .38);
          else pixelCurtain(age / timing.fadeOut);
          break;
        case "loss":
          lossAction(state);
          break;
        case "loss-reveal":
        case "lost":
          lossReveal(state);
          break;
        case "desk":
          deskScene(state);
          break;
        case "win-reveal":
        case "win":
          winScene(state);
          break;
        default:
          arenaScene(state);
          if (mode === "gate-in") pixelCurtain(1 - (age - timing.blackHold) / timing.fadeIn);
      }
    }

    return { render, ready };
  };
})();
