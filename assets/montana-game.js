(() => {
  "use strict";

  const game = document.querySelector(".game-program");
  const crt = game.closest(".crt");
  const canvas = game.querySelector(".quest-map");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  const cover = game.querySelector(".quest-cover");
  const start = game.querySelector(".quest-start");
  const assetStatus = game.querySelector(".quest-loading");
  const hud = game.querySelector(".quest-hud");
  const location = game.querySelector(".quest-location");
  const skillCount = game.querySelector(".quest-skill-count b");
  const health = game.querySelector(".quest-health");
  const healthIcons = Array.from(game.querySelectorAll(".quest-health-icons span"));
  const healthText = health.lastElementChild;
  const callout = game.querySelector(".quest-callout");
  const dialogue = game.querySelector(".quest-dialogue");
  const speaker = game.querySelector(".quest-speaker");
  const line = game.querySelector(".quest-line");
  const lineText = game.querySelector(".quest-line-text");
  const announcement = game.querySelector(".quest-announcement");
  const next = game.querySelector(".quest-next");
  const result = game.querySelector(".quest-result");
  const resultTitle = game.querySelector(".quest-result-title");
  const restart = game.querySelector(".quest-restart");
  const controls = game.querySelector(".game-controls");
  const fireButton = controls.querySelector(".quest-fire");
  const controlButtons = [...controls.querySelectorAll("[data-game-control]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const floor = 207;
  const arenaFloor = 217;
  const level = {
    width: 1952, floor, door: 1819,
    ground: [
      { x: 0, y: floor, width: 515 },
      { x: 578, y: floor, width: 600 },
      { x: 1246, y: floor, width: 706 }
    ],
    pits: [
      { from: 515, to: 578, cause: "ozon" },
      { from: 1178, to: 1246, cause: "wildberries" }
    ],
    blocks: [
      { x: 135, y: 185, width: 43, height: 22, kind: "crate" },
      { x: 218, y: 174, width: 66, height: 8, kind: "awning" },
      { x: 659, y: 185, width: 39, height: 22, kind: "crate" },
      { x: 791, y: 170, width: 63, height: 8, kind: "awning" },
      { x: 1371, y: 185, width: 45, height: 22, kind: "crate" },
      { x: 1535, y: 168, width: 68, height: 8, kind: "awning" },
      { x: 1667, y: 185, width: 40, height: 22, kind: "crate" }
    ]
  };
  const timing = Object.freeze({
    fadeOut: .51, blackHold: .12, fadeIn: .49,
    arrivalWalk: 1.5, arrivalHold: .38,
    demoSlam: .72, demoJump: 1.44, demoJumpLength: .69, demoEnd: 2.48,
    bossFall: 1.05, deskWalk: 1.45, deskHold: .62, deskLight: 1.26,
    lossImpact: { ozon: .78, wildberries: .78, courier: .54, hr: .62 }, lossHold: .60,
    shotRecharge: 2.5
  });
  const terrain = [...level.ground, ...level.blocks];
  const arenaTerrain = [{ x: 0, y: arenaFloor, width: canvas.width }];
  const skillSpots = [{ x: 250, y: 151 }, { x: 824, y: 147 }, { x: 1570, y: 145 }];
  const courierSpots = [
    { x: 449, min: 315, max: 480, speed: 47 },
    { x: 1084, min: 953, max: 1144, speed: 49 }
  ];
  const scenes = {
    intro: [
      { actor: "hr", emotion: "dismissive", speaker: "HR", text: "че приперься, нефор?" },
      { actor: "hero", emotion: "asking", speaker: "Superior Montana", text: "работу ищу. есть норм офферы?" },
      { actor: "hr", emotion: "stern", speaker: "HR", text: "иж чего захотел. в стране кризис. какая еще работа???" },
      { actor: "hero", emotion: "intrigued", speaker: "Superior Montana", text: "четенькая..." },
      { actor: "hero", emotion: "wry", speaker: "Superior Montana", text: "и тд..." },
      { actor: "hero", emotion: "defiant", speaker: "Superior Montana", text: "67" }
    ],
    outro: [
      { actor: "hero", emotion: "amused", speaker: "Superior Montana", text: "лол" },
      { actor: "hero", emotion: "triumphant", speaker: "Superior Montana", text: "слит ботяра" }
    ]
  };
  const keys = new Map([
    ["ArrowLeft", "left"], ["ArrowRight", "right"], ["ArrowUp", "jump"],
    ["Space", "jump"], ["KeyZ", "fire"]
  ]);
  const step = 1 / 120;
  const speed = 152;
  const held = new Map();
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function newPlayer(x, y, skills = 0) {
    return { x, y, skills, vx: 0, vy: 0, facing: 1, grounded: true, grace: .12, hp: 3,
      invincible: 0, landAt: -Infinity, shotAt: -Infinity };
  }

  function newBoss() {
    const hp = 6;
    return { x: 344, hp, maxHp: hp, warning: false, hit: 0, slam: 0, shake: 0 };
  }

  const state = {
    mode: "title", time: 0, age: 0, endCause: "", impact: null, motion: !reducedMotion.matches,
    player: newPlayer(47, floor), camera: 0, skills: [], enemies: [], effects: [], shots: [], waves: [],
    boss: newBoss(),
    lineIndex: 0, dialogue: null, deskStart: 0, nextSlam: 3.8
  };
  let art;
  let jumpBuffer = 0;
  let shotRequested = false;
  let messageTime = 0;
  let dialogueCharacters = [];
  let dialogueTimes = [];
  let dialogueVisible = 0;
  let dialoguePointer = "";
  let pitCause;
  let frame = null;
  let lastFrame;
  let accumulator = 0;
  let visible = false;

  function clearInput() {
    held.clear();
    jumpBuffer = 0;
    shotRequested = false;
    for (const button of controlButtons) delete button.dataset.pressed;
  }

  function focus(target) {
    if (!game.hidden && !(crt.hasAttribute("data-switching"))) target.focus({ preventScroll: true });
  }

  function formatHud() {
    skillCount.textContent = `${state.player.skills} / 3`;
    healthIcons.forEach((heart, index) => {
      const empty = index >= state.player.hp;
      heart.textContent = empty ? "♡" : "♥";
      heart.toggleAttribute("data-empty", empty);
    });
    healthText.textContent = `Здоровье ${state.player.hp} из 3`;
  }

  function updateLocation(value) {
    if (location.textContent !== value) location.textContent = value;
  }

  function setScene(mode) {
    clearInput();
    state.mode = mode;
    state.age = 0;
    game.dataset.questState = mode;
    const walking = mode === "level";
    const fighting = mode === "fight";
    cover.hidden = mode !== "title";
    controls.hidden = !walking && !fighting;
    hud.hidden = controls.hidden;
    health.hidden = !fighting;
    fireButton.hidden = !fighting;
    dialogue.hidden = !Object.hasOwn(scenes, mode);
    state.dialogue = null;
    announcement.textContent = "";
    result.hidden = mode !== "win" && mode !== "lost";
    callout.hidden = true;
    messageTime = 0;
    if (!result.hidden) {
      resultTitle.textContent = mode === "win" ? "Работа найдена" : "Смерть в нищете...";
      restart.textContent = mode === "win" ? "Сыграть снова" : "Начать заново";
      focus(restart);
    }
    if (!dialogue.hidden) {
      state.lineIndex = 0;
      setDialogueLine();
      focus(next);
    }
    if (walking || fighting) {
      formatHud();
      focus(canvas);
    }
  }

  function message(value, duration = 2.8) {
    if (callout.textContent !== value) callout.textContent = value;
    callout.hidden = false;
    messageTime = duration;
  }

  function setDialogueLine() {
    const entry = scenes[state.mode][state.lineIndex];
    state.dialogue = { actor: entry.actor, emotion: entry.emotion, typing: state.motion, startedAt: state.age };
    dialogue.dataset.actor = entry.actor;
    speaker.textContent = entry.speaker;
    line.dataset.full = entry.text;
    announcement.textContent = `${entry.speaker}. ${entry.text}`;
    dialogueCharacters = Array.from(entry.text);
    let delay = .085;
    dialogueTimes = dialogueCharacters.map(character => {
      const time = delay;
      delay += character === " " ? .02 : /[.,!?]/.test(character) ? .095 : .035;
      return time;
    });
    showDialogueText(state.motion ? 0 : dialogueCharacters.length);
  }

  function showDialogueText(count) {
    dialogueVisible = count;
    lineText.textContent = dialogueCharacters.slice(0, count).join("");
    state.dialogue.typing = count < dialogueCharacters.length;
    dialogue.toggleAttribute("data-typing", state.dialogue.typing);
  }

  function updateDialogueText() {
    if (!state.dialogue.typing) return;
    const elapsed = state.age - state.dialogue.startedAt;
    let count = dialogueVisible;
    while (count < dialogueTimes.length && dialogueTimes[count] <= elapsed) count += 1;
    if (count !== dialogueVisible) showDialogueText(count);
  }

  function startRun() {
    state.player = newPlayer(47, floor);
    state.camera = 0;
    state.skills = skillSpots.map(item => ({ ...item, claimed: false }));
    state.enemies = courierSpots.map(item => ({ ...item, facing: -1, dead: false, age: 0, engages: false }));
    state.effects.length = 0;
    state.shots.length = 0;
    state.waves.length = 0;
    state.endCause = "";
    state.impact = null;
    pitCause = undefined;
    setScene("level");
    updateLocation("Дворцовая набережная");
  }

  function enterCastle() {
    state.player.vx = 0;
    state.player.facing = 1;
    setScene("gate");
  }

  function openCastle() {
    state.player = newPlayer(45, arenaFloor, state.player.skills);
    state.boss = newBoss();
    state.effects.length = 0;
    state.shots.length = 0;
    state.waves.length = 0;
    setScene("gate-in");
  }

  function startDemonstration() {
    state.player.facing = 1;
    state.waves.length = 0;
    setScene("demonstration");
  }

  function updateDemonstration(dt, previousAge) {
    const { age, player, boss } = state;
    boss.warning = age >= .16 && age < timing.demoSlam;
    boss.slam = age >= timing.demoSlam ? Math.max(0, .35 - (age - timing.demoSlam)) : 0;
    boss.shake = age >= timing.demoSlam ? Math.max(0, .29 - (age - timing.demoSlam)) : 0;
    if (previousAge < timing.demoSlam && age >= timing.demoSlam) {
      state.waves.push({ x: boss.x - 40, y: arenaFloor, direction: -1 });
      burst(boss.x - 36, arenaFloor - 3, ["#ffe1a3", "#e38871", "#b96171"], 24, 1.0);
    }
    for (const wave of state.waves) wave.x += wave.direction * 190 * dt;
    const jump = clamp((age - timing.demoJump) / timing.demoJumpLength, 0, 1);
    player.y = arenaFloor - 184 * jump * (1 - jump);
    player.grounded = jump === 0 || jump === 1;
    player.vy = player.grounded ? 0 : -184 / timing.demoJumpLength * (1 - 2 * jump);
    if (previousAge < timing.demoJump + timing.demoJumpLength && jump === 1) player.landAt = state.time;
    if (age >= timing.demoEnd) {
      state.waves.length = 0;
      boss.warning = false;
      boss.slam = 0;
      boss.shake = 0;
      startFight();
    }
  }

  function startFight() {
    state.nextSlam = 3.8;
    setScene("fight");
    updateLocation("Замок hh.ru");
    message("Z — выпустить HARD SKILL", 2.55);
  }

  function advanceDialogue() {
    const entries = scenes[state.mode];
    if (!entries) return;
    if (state.dialogue.typing) {
      showDialogueText(dialogueCharacters.length);
      return;
    }
    state.lineIndex += 1;
    if (state.lineIndex < entries.length) return setDialogueLine();
    if (state.mode === "intro") startDemonstration();
    else {
      state.deskStart = state.player.x;
      setScene("desk");
    }
  }

  function finishBoss() {
    state.boss.warning = false;
    state.player.grounded = true;
    state.player.y = arenaFloor;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.facing = 1;
    state.player.invincible = 0;
    state.waves.length = 0;
    state.shots.length = 0;
    setScene("boss-fall");
  }

  function lose(cause, enemy) {
    const player = state.player;
    state.endCause = cause;
    state.impact = { x: player.x, y: player.y, direction: enemy?.facing ?? player.facing, enemyX: enemy?.x };
    state.effects.length = 0;
    setScene("loss");
  }

  function updateLoss(previousAge) {
    const at = timing.lossImpact[state.endCause];
    if (previousAge < at && state.age >= at) {
      const pit = level.pits.find(item => item.cause === state.endCause);
      const x = state.endCause === "courier" ? state.impact.x + state.impact.direction * 38 - state.camera :
        state.endCause === "hr" ? state.impact.x - 34 : (pit.from + pit.to) / 2 - state.camera;
      const y = state.endCause === "courier" ? floor : state.endCause === "hr" ? arenaFloor : 229;
      burst(clamp(x, 12, 468), y - 2, ["#fff1c7", "#d2a99d", "#8c677c"], 21, .85);
    }
    if (state.age >= at + timing.lossHold + timing.fadeOut) setScene("loss-reveal");
  }

  function burst(x, y, colors, count = 15, strength = 1) {
    for (let i = 0; i !== count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const force = (25 + Math.random() * 74) * strength;
      state.effects.push({ x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - 26,
        life: .32 + Math.random() * .52, size: 2 + i % 3, color: colors[i % colors.length] });
    }
  }

  function tickEffects(dt) {
    for (const effect of state.effects) {
      effect.x += effect.vx * dt;
      effect.vy += 190 * dt;
      effect.y += effect.vy * dt;
      effect.life -= dt;
    }
    state.effects = state.effects.filter(effect => effect.life > 0);
  }

  function enterInput(id, action) {
    if (held.has(id)) return;
    held.set(id, action);
    if (action === "jump") jumpBuffer = .15;
    if (action === "fire" && state.mode === "fight" && state.time - state.player.shotAt >= timing.shotRecharge) {
      shotRequested = true;
    }
  }

  function movePlayer(dt, bounds, platforms) {
    const player = state.player;
    let left = false;
    let right = false;
    for (const input of held.values()) {
      if (input === "left") left = true;
      if (input === "right") right = true;
    }
    const direction = Number(right) - Number(left);
    player.vx = direction * speed;
    if (direction) player.facing = direction;
    const radius = 9 + player.skills * 1.45;
    const height = 34 + player.skills * 3.1;
    const previousFeet = player.y;
    if (player.grounded) player.grace = .115;
    else player.grace = Math.max(0, player.grace - dt);
    if (jumpBuffer > 0 && player.grace > 0) {
      player.vy = -335;
      player.grace = 0;
      player.grounded = false;
      jumpBuffer = 0;
      if (state.motion) burst(player.x, player.y - 2, ["#e7b49e", "#e2ced0"], 6, .48);
    }
    jumpBuffer = Math.max(0, jumpBuffer - dt);
    let nextX = clamp(player.x + player.vx * dt, bounds[0], bounds[1]);
    for (const block of platforms) {
      if (block.kind !== "crate" || player.y <= block.y || player.y - height >= block.y + block.height) continue;
      if (direction > 0 && player.x <= block.x - radius + .01 && nextX > block.x - radius) nextX = block.x - radius;
      const edge = block.x + block.width + radius;
      if (direction < 0 && player.x >= edge - .01 && nextX < edge) nextX = edge;
    }
    player.x = nextX;
    player.vy += 945 * dt;
    player.y += player.vy * dt;
    const wasGrounded = player.grounded;
    player.grounded = false;
    for (const platform of platforms) {
      if (player.x + radius * .84 <= platform.x || player.x - radius * .84 >= platform.x + platform.width) continue;
      const goingDown = player.vy >= 0;
      if (goingDown && previousFeet <= platform.y && player.y >= platform.y) {
        if (!wasGrounded) player.landAt = state.time;
        if (!wasGrounded && player.vy > 152 && state.motion) burst(player.x, platform.y - 1, ["#e3b4a1", "#a589a0"], 5, .47);
        player.y = platform.y;
        player.vy = 0;
        player.grounded = true;
      } else if (!goingDown && platform.kind === "crate") {
        const bottom = platform.y + platform.height;
        if (previousFeet - height >= bottom && player.y - height < bottom) {
          player.y = bottom + height;
          player.vy = 0;
        }
      }
    }
    player.invincible = Math.max(0, player.invincible - dt);
    return { previousFeet, radius, height };
  }

  function patrol(dt, before) {
    const { player } = state;
    for (const enemy of state.enemies) {
      if (enemy.dead) {
        enemy.age += dt;
        continue;
      }
      const distance = player.x - enemy.x;
      if (Math.abs(distance) < 225) enemy.engages = true;
      if (enemy.engages) {
        enemy.facing = Math.sign(distance) || enemy.facing;
        enemy.x = clamp(enemy.x + enemy.facing * enemy.speed * dt, enemy.min, enemy.max);
      }
      if (Math.abs(player.x - enemy.x) > before.radius + 18) continue;
      const top = floor - 42;
      if (player.vy > 0 && before.previousFeet <= top + 5 && player.y >= top) {
        enemy.dead = true;
        player.y = top;
        player.vy = -228;
        player.grounded = false;
        player.grace = 0;
        burst(enemy.x, top + 12, ["#ffdc7f", "#ffd095", "#bd8da1"], 22, 1.12);
      } else if (player.y > top + 3 && player.y - before.height < floor - 2) {
        lose("courier", enemy);
        return;
      }
    }
  }

  function updateWalk(dt) {
    const { player } = state;
    const before = movePlayer(dt, [10, level.width - 12], terrain);
    if (player.y < floor + 1) pitCause = undefined;
    else if (!pitCause) {
      const pit = level.pits.find(({ from, to }) => player.x >= from && player.x <= to);
      pitCause = pit?.cause;
    }
    if (player.y > floor + 18) {
      const nearest = player.x < (level.pits[0].to + level.pits[1].from) / 2 ? "ozon" : "wildberries";
      lose(pitCause || nearest);
      return;
    }
    patrol(dt, before);
    if (state.mode !== "level") return;
    for (const item of state.skills) {
      if (item.claimed || Math.abs(player.x - item.x) > 22 || player.y < item.y - 14 || player.y - before.height > item.y + 13) continue;
      item.claimed = true;
      player.skills += 1;
      formatHud();
      burst(item.x, item.y, ["#fff5d5", "#ffd083", "#e6a1a0", "#a6d9cd"], 26, 1.13);
      message(player.skills === 3 ? "Все HARD SKILL собраны. Замок открыт." : `HARD SKILL ${player.skills} / 3`, 1.55);
    }
    const target = clamp(player.x - 212 + player.facing * 12, 0, level.width - canvas.width);
    state.camera += (target - state.camera) * (1 - Math.exp(-7.6 * dt));
    const district = player.x > 1680 ? "Замок hh.ru" : player.x > 1253 ? "Исаакиевская площадь" : player.x > 580 ? "Канал Грибоедова" : "Дворцовая набережная";
    updateLocation(district);
    if (player.x < level.door - 14) return;
    if (player.skills < state.skills.length) {
      player.x = level.door - 14;
      if (player.vx > 0 && callout.hidden) message(`У входа нужны все HARD SKILL. Сейчас ${player.skills} / ${state.skills.length}.`);
      return;
    }
    if (player.y >= floor - 14) enterCastle();
  }

  function updateFight(dt) {
    const { player, boss } = state;
    movePlayer(dt, [23, boss.x - 52], arenaTerrain);
    boss.hit = Math.max(0, boss.hit - dt);
    boss.slam = Math.max(0, boss.slam - dt);
    boss.shake = Math.max(0, boss.shake - dt);
    if (shotRequested) {
      shotRequested = false;
      player.facing = 1;
      player.shotAt = state.time;
      state.shots.push({ x: player.x + 19, y: player.y - 29, direction: 1 });
      burst(player.x + 20, player.y - 29, ["#fff2c3", "#c2f0db", "#a382aa"], 7, .54);
    }
    for (const shot of state.shots) {
      shot.x += 410 * dt;
      if (shot.x < boss.x - 33) continue;
      shot.spent = true;
      boss.hp -= 1;
      boss.hit = .42;
      boss.shake = .19;
      burst(shot.x, shot.y, ["#f0eef2", "#b3dfcf", "#f6c68f", "#e697a4"], 24, 1.06);
      if (boss.hp === 0) {
        finishBoss();
        return;
      }
    }
    state.shots = state.shots.filter(shot => !shot.spent && shot.x < canvas.width + 20);
    boss.warning = state.age > state.nextSlam - .96;
    if (state.age >= state.nextSlam) {
      state.nextSlam += 3.35;
      boss.warning = false;
      boss.slam = .40;
      boss.shake = .30;
      state.waves.push({ x: boss.x - 40, y: arenaFloor, direction: -1 });
      burst(boss.x - 36, arenaFloor - 3, ["#ffb48e", "#dc8493", "#ce9296"], 21, .94);
    }
    for (const wave of state.waves) {
      wave.x += wave.direction * 176 * dt;
      if (wave.spent || player.invincible || Math.abs(player.x - wave.x) > 19 || player.y < arenaFloor - 24) continue;
      wave.spent = true;
      player.hp -= 1;
      formatHud();
      if (player.hp === 0) {
        lose("hr");
        return;
      }
      player.invincible = 1.18;
      player.vy = -164;
      player.grounded = false;
      player.grace = 0;
      burst(player.x, player.y - 19, ["#f793a3", "#ffd2ac"], 15, .95);
    }
    state.waves = state.waves.filter(wave => wave.x > -43);
  }

  function update(dt) {
    const previousAge = state.age;
    state.time += dt;
    state.age += dt;
    if (messageTime > 0) {
      messageTime -= dt;
      if (messageTime <= 0) callout.hidden = true;
    }
    tickEffects(dt);
    switch (state.mode) {
      case "level":
        updateWalk(dt);
        break;
      case "fight":
        updateFight(dt);
        break;
      case "gate":
        if (state.age >= timing.fadeOut) openCastle();
        break;
      case "gate-in":
        if (state.age >= timing.blackHold + timing.fadeIn) setScene("arrival");
        break;
      case "arrival": {
        const progress = Math.min(state.age / timing.arrivalWalk, 1);
        state.player.x = 45 + 78 * progress;
        state.player.vx = progress < 1 ? speed : 0;
        if (progress === 1 && state.age >= timing.arrivalWalk + timing.arrivalHold) setScene("intro");
        break;
      }
      case "intro":
      case "outro":
        updateDialogueText();
        break;
      case "demonstration":
        updateDemonstration(dt, previousAge);
        break;
      case "boss-fall":
        state.boss.shake = Math.max(0, 1 - state.age / timing.bossFall);
        if (previousAge < .57 && state.age >= .57) {
          burst(state.boss.x - 47, arenaFloor - 5, ["#f0c2aa", "#9e7b90", "#c98a7f"], 34, .94);
        }
        if (state.age >= timing.bossFall) {
          state.boss.shake = 0;
          setScene("outro");
        }
        break;
      case "desk": {
        const player = state.player;
        const progress = Math.min(state.age / timing.deskWalk, 1);
        player.x = state.deskStart + (411 - state.deskStart) * progress;
        player.vx = progress < 1 ? speed : 0;
        player.facing = 1;
        if (state.age >= timing.deskWalk + timing.deskHold + timing.deskLight) setScene("win-reveal");
        break;
      }
      case "win-reveal":
        if (state.age >= timing.fadeIn) setScene("win");
        break;
      case "loss":
        updateLoss(previousAge);
        break;
      case "loss-reveal":
        if (state.age >= timing.blackHold + timing.fadeIn) setScene("lost");
        break;
      default:
        break;
    }
  }

  function loop(now) {
    const delta = lastFrame === undefined ? 0 : Math.min(.09, (now - lastFrame) / 1000);
    lastFrame = now;
    accumulator += delta;
    while (accumulator >= step) {
      update(step);
      accumulator -= step;
    }
    art.render(state);
    frame = requestAnimationFrame(loop);
  }

  function syncAnimation() {
    const active = !game.hidden && visible && !document.hidden;
    if (active && frame === null) {
      if (!art) {
        art = window.createMontanaArt(context, level, timing);
        art.ready.then(loaded => {
          start.disabled = !loaded;
          assetStatus.hidden = loaded;
          if (!loaded) assetStatus.textContent = "Сцену не удалось загрузить. Обнови страницу.";
          else if (!game.hidden && state.mode === "title") {
            const focused = document.activeElement;
            if (focused === canvas || focused?.closest(".crt-key") || focused === document.body) focus(start);
          }
        });
      }
      frame = requestAnimationFrame(loop);
    } else if (!active && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
      lastFrame = undefined;
      accumulator = 0;
      clearInput();
    }
  }

  start.addEventListener("click", startRun);
  restart.addEventListener("click", startRun);
  next.addEventListener("pointerdown", ({ pointerType }) => { dialoguePointer = pointerType; });
  next.addEventListener("click", event => {
    const pointer = event.pointerType || dialoguePointer || "mouse";
    const repeatedMouseClick = event.detail > 1 && pointer === "mouse" && !event.sourceCapabilities?.firesTouchEvents;
    if (repeatedMouseClick || game.hidden || crt.hasAttribute("data-switching")) return;
    advanceDialogue();
  });
  next.addEventListener("keydown", event => {
    if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
  });
  reducedMotion.addEventListener("change", () => {
    state.motion = !reducedMotion.matches;
    if (!state.motion && state.dialogue?.typing) showDialogueText(dialogueCharacters.length);
  });
  crt.addEventListener("monitor-program", syncAnimation);
  document.addEventListener("visibilitychange", syncAnimation);
  window.addEventListener("blur", clearInput);
  game.addEventListener("focusout", event => {
    if (!game.contains(event.relatedTarget)) clearInput();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }).observe(game);

  game.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || game.hidden || crt.hasAttribute("data-switching")) return;
    const actionable = state.mode === "level" || state.mode === "fight";
    const action = keys.get(event.code) || (/^[zZяЯ]$/.test(event.key) ? "fire" : keys.get(event.key));
    if (!actionable || !action || (action === "fire" && state.mode !== "fight")) return;
    if (event.code === "Space" && event.target.closest("button")) return;
    event.preventDefault();
    enterInput(event.code || event.key, action);
  });
  window.addEventListener("keyup", event => held.delete(event.code || event.key));

  for (const button of controlButtons) {
    button.addEventListener("pointerdown", event => {
      button.setPointerCapture(event.pointerId);
      button.dataset.pressed = "";
      enterInput(event.pointerId, button.dataset.gameControl);
    });
    const release = event => {
      held.delete(event.pointerId);
      delete button.dataset.pressed;
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, release);
    button.addEventListener("click", event => {
      if (event.detail !== 0) return;
      enterInput(button, button.dataset.gameControl);
      setTimeout(() => held.delete(button), 160);
    });
  }

  setScene("title");
})();
