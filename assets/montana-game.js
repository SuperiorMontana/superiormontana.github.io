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
  const resume = game.querySelector(".quest-resume");
  const controls = game.querySelector(".game-controls");
  const fireButton = controls.querySelector(".quest-fire");
  const controlButtons = [...controls.querySelectorAll("[data-game-control]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const { floor, levels } = window.montanaJourney;
  const arenaFloor = 217;
  const timing = Object.freeze({
    fadeOut: .51, blackHold: .12, fadeIn: .49,
    wake: 2.64, dress: 1.82, exitHome: 1.65, flight: 8.45,
    arrivalWalk: 1.5, arrivalHold: .38,
    demoSlam: .72, demoJump: 1.44, demoJumpLength: .69, demoEnd: 2.48,
    bossFall: 1.05, deskWalk: 1.45, deskHold: .62, deskLight: 1.26,
    lossImpact: { ozon: .78, wildberries: .78, courier: .54, hr: .62, oil: .64, gull: .64 }, lossHold: .60,
    shotRecharge: 2.5
  });
  const arenaTerrain = [{ x: 0, y: arenaFloor, width: canvas.width }];
  const scenes = {
    morning: [
      { actor: "hero", emotion: "tired", speaker: "Superior Montana", text: "фак. обыденность надоела" },
      { actor: "hero", emotion: "ready", speaker: "Superior Montana", text: "ладно. пора что-то менять" }
    ],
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
  const maxSkills = levels.reduce((total, area) => total + area.skills.length, 0);
  const held = new Map();
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function newPlayer(x, y, skills = 0) {
    return { x, y, skills, vx: 0, vy: 0, facing: 1, grounded: true, grace: .12, hp: 3,
      invincible: 0, slow: 0, landAt: -Infinity, shotAt: -Infinity };
  }

  function newBoss() {
    const hp = 6;
    return { x: 344, hp, maxHp: hp, warning: false, hit: 0, slam: 0, shake: 0, attack: null,
      open: false, facing: -1, air: 0, lastStrike: 0, nextAttack: .8, patterns: 0 };
  }

  const state = {
    mode: "title", time: 0, age: 0, endCause: "", impact: null, motion: !reducedMotion.matches,
    level: levels[0], levelIndex: 0, checkpoint: null, collected: new Set(),
    player: newPlayer(47, floor), camera: 0, skills: [], enemies: [], effects: [], shots: [], waves: [],
    oilBoss: null, oilDrops: [], puddles: [], bridge: { angle: 0, signal: false }, boss: newBoss(),
    lineIndex: 0, dialogue: null, deskStart: 0
  };
  let art;
  let jumpBuffer = 0;
  let shotRequested = false;
  let messageTime = 0;
  let dialogueCharacters = [];
  let dialogueTimes = [];
  let dialogueVisible = 0;
  let dialoguePointer = "";
  let currentPit;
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
    skillCount.textContent = `${state.player.skills} / ${maxSkills}`;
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
    health.hidden = !walking && !fighting;
    fireButton.hidden = !fighting;
    dialogue.hidden = !Object.hasOwn(scenes, mode);
    state.dialogue = null;
    announcement.textContent = "";
    result.hidden = mode !== "win" && mode !== "lost";
    callout.hidden = true;
    messageTime = 0;
    resume.hidden = mode !== "lost" || !state.checkpoint;
    if (!result.hidden) {
      resultTitle.textContent = mode === "win" ? "Работа найдена" : "Смерть в нищете...";
      restart.textContent = mode === "win" ? "Сыграть снова" : "Начать заново";
      focus(resume.hidden ? restart : resume);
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
    let delay = state.mode === "morning" && state.lineIndex > 0 ? .4 : .085;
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
    state.collected.clear();
    state.checkpoint = null;
    state.player = newPlayer(47, floor);
    state.endCause = "";
    state.impact = null;
    setScene("wake");
    focus(canvas);
  }

  function startLevel(index, x = 47) {
    const level = levels[index];
    state.level = level;
    state.levelIndex = index;
    state.checkpoint = { index, x };
    state.player = newPlayer(x, floor, state.collected.size);
    state.camera = clamp(x - 212, 0, level.width - canvas.width);
    state.skills = level.skills.map(item => ({ ...item, claimed: state.collected.has(item.id) }));
    state.enemies = level.enemies.map(item => ({ ...item, origin: item.x, y: floor, facing: -1, dead: false,
      age: 0, phase: item.phase ?? 0, alert: 0, engages: false, target: item.x }));
    state.oilBoss = level.oilBoss ? { ...level.oilBoss, hp: 2, phase: 0, pose: 0,
      awake: false, vulnerable: false, hit: 0, dead: state.collected.has("oil") } : null;
    state.effects.length = 0;
    state.shots.length = 0;
    state.waves.length = 0;
    state.oilDrops.length = 0;
    state.puddles.length = 0;
    state.bridge.angle = 0;
    state.bridge.signal = false;
    state.endCause = "";
    state.impact = null;
    currentPit = null;
    setScene("level");
    updateLocation(level.stages.findLast(place => place.from <= x).place);
  }

  function retry() {
    if (state.mode !== "lost" || !state.checkpoint) return;
    if (state.endCause !== "hr") return startLevel(state.checkpoint.index, state.checkpoint.x);
    state.player = newPlayer(65, arenaFloor, state.collected.size);
    state.boss = newBoss();
    state.effects.length = 0;
    state.shots.length = 0;
    state.waves.length = 0;
    state.endCause = "";
    state.impact = null;
    startFight();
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
    setScene("fight");
    updateLocation("Замок HH.ru");
    message("Z — HARD SKILL после удара HR", 2.65);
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
    if (state.mode === "morning") setScene("dress");
    else if (state.mode === "intro") startDemonstration();
    else {
      state.deskStart = state.player.x;
      setScene("desk");
    }
  }

  function finishBoss() {
    state.boss.warning = false;
    state.boss.attack = null;
    state.boss.air = 0;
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
    state.impact = { x: player.x, y: player.y, direction: enemy?.facing ?? player.facing, enemyX: enemy?.x, pit: currentPit };
    state.effects.length = 0;
    setScene("loss");
  }

  function updateLoss(previousAge) {
    const at = timing.lossImpact[state.endCause];
    if (previousAge < at && state.age >= at) {
      const { x: spot, direction, pit } = state.impact;
      const x = pit ? (pit.from + pit.to) / 2 - state.camera : state.endCause === "hr" ? spot - 34 : spot + direction * 38 - state.camera;
      const y = pit ? 229 : state.endCause === "hr" ? arenaFloor : floor;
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
    player.slow = Math.max(0, player.slow - dt);
    player.vx = direction * speed * (player.slow > 0 ? .57 : 1);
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

  function hurtPlayer(cause, enemy) {
    const { player } = state;
    if (player.invincible) return;
    player.hp -= 1;
    formatHud();
    if (player.hp === 0) {
      lose(cause, enemy);
      return;
    }
    player.invincible = 1.16;
    player.vy = -164;
    player.grounded = false;
    player.grace = 0;
    burst(player.x, player.y - 19, ["#f793a3", "#ffd2ac"], 15, .95);
  }

  function stomped(before, top) {
    return state.player.vy > 0 && before.previousFeet <= top + 5 && state.player.y >= top;
  }

  function bounce(x, top, colors) {
    const player = state.player;
    player.y = top;
    player.vy = -228;
    player.grounded = false;
    player.grace = 0;
    burst(x, top + 9, colors, 20, 1);
  }

  function updateCourier(enemy, dt, before) {
    const { player } = state;
    const distance = player.x - enemy.x;
    if (!enemy.engages && Math.abs(distance) < 184) {
      enemy.engages = true;
      enemy.alert = .68;
    }
    if (enemy.engages) {
      enemy.facing = Math.sign(distance) || enemy.facing;
      enemy.alert = Math.max(0, enemy.alert - dt);
      if (!enemy.alert) enemy.x = clamp(enemy.x + enemy.facing * enemy.speed * dt, enemy.min, enemy.max);
    }
    if (Math.abs(player.x - enemy.x) > before.radius + 15) return;
    const top = floor - 35;
    if (stomped(before, top)) {
      enemy.dead = true;
      bounce(enemy.x, top, ["#ffdc7f", "#ffd095", "#bd8da1"]);
    } else if (!player.invincible && player.y > top + 4 && player.y - before.height < floor - 2) {
      lose("courier", enemy);
    }
  }

  function splashOil(x) {
    state.puddles.push({ x, age: 0 });
    burst(x, floor - 2, ["#31263b", "#797089", "#ce9567"], 11, .65);
  }

  function updateOil(enemy, dt, before) {
    const { player } = state;
    if (Math.abs(player.x - enemy.origin) > 300) return;
    enemy.phase += dt;
    const beat = enemy.phase % 3.18;
    const jump = clamp((beat - .66) / .86, 0, 1);
    const direction = player.x < enemy.origin ? -1 : 1;
    if (jump === 0) enemy.facing = direction;
    enemy.x = enemy.origin + enemy.facing * jump * 43;
    enemy.y = floor - 156 * jump * (1 - jump);
    enemy.pose = beat < .38 ? 0 : beat < .66 ? 1 : beat < 1.55 ? 2 + Math.min(3, Math.floor(jump * 4)) : 0;
    const top = enemy.y - 22;
    if (Math.abs(player.x - enemy.x) > before.radius + 13) return;
    if (stomped(before, top)) {
      enemy.dead = true;
      splashOil(enemy.x);
      bounce(enemy.x, top, ["#3f304b", "#82738e", "#dcad79"]);
    } else if (player.y > top + 4 && player.y - before.height < enemy.y - 2) {
      hurtPlayer("oil", enemy);
    }
  }

  function updateGull(enemy, dt, before) {
    const { player } = state;
    if (Math.abs(player.x - enemy.origin) > 365) return;
    const previous = enemy.phase % 4.42;
    enemy.phase += dt;
    const beat = enemy.phase % 4.42;
    if (beat < .88) {
      enemy.x = enemy.origin + Math.sin(enemy.phase * 4) * 55;
      enemy.y = 90 + Math.sin(enemy.phase * 6) * 9;
      enemy.pose = Math.floor(enemy.phase * 9) % 2;
      enemy.facing = Math.cos(enemy.phase * 4) < 0 ? -1 : 1;
    }
    if (beat >= .88 && previous < .88) {
      enemy.startX = enemy.x;
      enemy.target = clamp(player.x, enemy.origin - 130, enemy.origin + 132);
      enemy.facing = Math.sign(enemy.target - enemy.x) || -1;
    }
    if (beat >= .88 && beat < 1.66) {
      enemy.y = 93;
      enemy.pose = beat < 1.18 ? 2 : 3;
    } else if (beat >= 1.66) {
      const dive = clamp((beat - 1.66) / .49, 0, 1);
      const recover = clamp((beat - 2.68) / .80, 0, 1);
      enemy.x = (enemy.startX ?? enemy.origin) + (enemy.target - (enemy.startX ?? enemy.origin)) * dive;
      enemy.y = 93 + 99 * dive ** 1.2 - recover * 105;
      enemy.pose = beat < 2.02 ? 4 : beat < 2.24 ? 5 : beat < 2.42 ? 6 : beat < 2.68 ? 7 : Math.floor(beat * 9) % 2;
    }
    enemy.shadow = beat >= .88 && beat < 2.16;
    enemy.warning = beat >= 1.18 && beat < 1.66;
    if (beat < 1.70 || beat >= 2.68 || Math.abs(player.x - enemy.x) > before.radius + 12) return;
    const top = enemy.y - 22;
    if (stomped(before, top)) {
      enemy.dead = true;
      enemy.shadow = false;
      bounce(enemy.x, top, ["#f4e3d3", "#bbbfcc", "#9ba7ce"]);
    } else if (beat < 2.22 && player.y > top + 5 && player.y - before.height < enemy.y - 2) {
      hurtPlayer("gull", enemy);
    }
  }

  function updateOilBoss(dt, before) {
    const { oilBoss: boss, player } = state;
    if (!boss || boss.dead) return;
    if (!boss.awake && Math.abs(player.x - boss.x) < 200) {
      boss.awake = true;
      message("Прыгай на нефтяного монстра, когда он опустится", 3.2);
    }
    if (!boss.awake) return;
    const previous = boss.phase;
    boss.phase = (boss.phase + dt) % 4.48;
    boss.hit = Math.max(0, boss.hit - dt);
    const phase = boss.phase;
    boss.vulnerable = phase >= 1.80 && phase < 3.38;
    boss.pose = boss.hit ? 6 : phase < .47 ? 0 : phase < .83 ? 1 : phase < 1.43 ? 2 : phase < 1.72 ? 3 : boss.vulnerable ? 4 : 0;
    if (previous < 1.44 && phase >= 1.44) {
      state.oilDrops.push({ x: boss.x - 26, y: floor - 39, vx: -110, vy: -43 });
    }
    const top = floor - (boss.vulnerable ? 34 : boss.pose === 2 ? 68 : 48);
    if (Math.abs(player.x - boss.x) > before.radius + 33) return;
    if (boss.vulnerable && !boss.hit && stomped(before, top)) {
      boss.hp -= 1;
      boss.hit = .42;
      bounce(boss.x, top, ["#392938", "#80718e", "#e0ad74"]);
      if (boss.hp === 0) {
        boss.dead = true;
        boss.pose = 7;
        message("Путь к Рощино открыт", 2.3);
      }
    } else if (player.y > top + 9 && player.y - before.height < floor - 9) {
      hurtPlayer("oil");
    }
  }

  function updateOilDrops(dt) {
    for (const drop of state.oilDrops) {
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      drop.vy += 166 * dt;
      if (drop.y >= floor) splashOil(drop.x);
    }
    state.oilDrops = state.oilDrops.filter(drop => drop.y < floor);
    const { player } = state;
    for (const puddle of state.puddles) {
      puddle.age += dt;
      if (player.grounded && player.y >= floor - 3 && Math.abs(player.x - puddle.x) < 29) player.slow = .78;
    }
    state.puddles = state.puddles.filter(item => item.age < 3.8);
  }

  function bridgeTerrain(level) {
    if (!level.bridge) return level.terrain;
    const cycle = state.age % 8.6;
    const progress = clamp(Math.min((cycle - 3.15) / 1.12, (7.72 - cycle) / 1.10), 0, 1);
    state.bridge.angle = .91 * progress * progress * (3 - 2 * progress);
    state.bridge.signal = cycle >= 2.30 && cycle < 7.72;
    return state.bridge.angle < .07 ? [...level.terrain, level.bridge.roadway] : level.terrain;
  }

  function updateWalk(dt) {
    const { player, level, levelIndex } = state;
    const blockedByOil = state.oilBoss && !state.oilBoss.dead;
    const maximum = blockedByOil ? state.oilBoss.stop : level.door - 10;
    const before = movePlayer(dt, [10, maximum], bridgeTerrain(level));
    if (player.y < floor + 1) currentPit = null;
    else if (!currentPit) currentPit = level.pits.find(({ from, to }) => player.x >= from && player.x <= to);
    if (player.y > floor + 28) {
      currentPit ||= level.pits.reduce((nearest, pit) =>
        Math.abs((pit.from + pit.to) / 2 - player.x) < Math.abs((nearest.from + nearest.to) / 2 - player.x) ? pit : nearest);
      lose(currentPit.cause);
      return;
    }

    for (const enemy of state.enemies) {
      if (enemy.dead) enemy.age += dt;
      else if (enemy.kind === "courier") updateCourier(enemy, dt, before);
      else if (enemy.kind === "oil") updateOil(enemy, dt, before);
      else updateGull(enemy, dt, before);
      if (state.mode !== "level") return;
    }
    updateOilBoss(dt, before);
    if (state.mode !== "level") return;
    updateOilDrops(dt);

    for (const item of state.skills) {
      if (item.claimed || Math.abs(player.x - item.x) > 25 || player.y < item.y - 14 || player.y - before.height > item.y + 13) continue;
      item.claimed = true;
      state.collected.add(item.id);
      player.skills = state.collected.size;
      formatHud();
      burst(item.x, item.y, ["#fff5d5", "#ffd083", "#e6a1a0", "#a6d9cd"], 26, 1.13);
      message(player.skills === maxSkills ? "Все HARD SKILL собраны. Замок открыт." : `HARD SKILL ${player.skills} / ${maxSkills}`, 1.55);
    }
    if (player.grounded) {
      const checkpoint = level.checkpoints.findLast(item => item.x <= player.x && item.x > state.checkpoint.x &&
        (!item.requires || state.collected.has(item.requires)));
      if (checkpoint) {
        state.checkpoint = { index: levelIndex, x: checkpoint.x };
        player.hp = 3;
        formatHud();
        message("Контрольная точка", 1.45);
      }
    }
    const target = clamp(player.x - 212 + player.facing * 12, 0, level.width - canvas.width);
    state.camera += (target - state.camera) * (1 - Math.exp(-7.6 * dt));
    updateLocation(level.stages.findLast(place => place.from <= player.x).place);
    if (player.x < level.door - 13 || player.y < floor - 15) return;
    const need = levelIndex === 0 ? 1 : maxSkills;
    if (state.collected.size < need) {
      if (player.vx > 0 && callout.hidden) message(levelIndex === 0 ? "Для посадки нужен HARD SKILL" : `У входа нужны все HARD SKILL. Сейчас ${player.skills} / ${need}.`);
      return;
    }
    if (levelIndex === 0) setScene("board");
    else enterCastle();
  }

  const bossPatterns = {
    wave: { strikes: [.94], recovery: 1.03, duration: 3.28 },
    double: { strikes: [.89, 1.83], recovery: 1.96, duration: 4.32 },
    lamp: { strikes: [], lampAt: 1.55, recovery: 1.65, duration: 3.95 },
    cross: { strikes: [2.28], lampAt: 1.40, recovery: 2.42, duration: 4.36 }
  };

  function attackBoss() {
    const { boss, player, age } = state;
    if (!boss.attack && age >= boss.nextAttack) {
      const kind = boss.hp > 4 ? "wave" : boss.hp > 2 ? (boss.patterns % 2 ? "lamp" : "double") : "cross";
      boss.patterns += 1;
      boss.attack = { kind, at: age, x: clamp(player.x + player.vx * .10, 48, 432), from: boss.x, strike: 0, impact: false };
    }
    const attack = boss.attack;
    if (!attack) return;
    const pattern = bossPatterns[attack.kind];
    const elapsed = age - attack.at;
    boss.open = elapsed >= pattern.recovery;
    boss.facing = player.x < boss.x ? -1 : 1;
    if (attack.kind === "cross") {
      const progress = clamp(elapsed / .68, 0, 1);
      const destination = attack.from > 240 ? 120 : 357;
      boss.x = attack.from + (destination - attack.from) * progress;
      boss.air = 215 * progress * (1 - progress);
      if (elapsed < .70) attack.x = clamp(player.x + player.vx * .085, 48, 432);
    }
    const strike = pattern.strikes[attack.strike];
    boss.warning = strike !== undefined && strike - elapsed < .73;
    if (strike !== undefined && elapsed >= strike) {
      attack.strike += 1;
      boss.lastStrike = attack.strike;
      boss.slam = .36;
      boss.shake = .24;
      boss.warning = false;
      const x = boss.x + 37 * boss.facing;
      state.waves.push({ x, y: arenaFloor, direction: boss.facing, speed: attack.kind === "cross" ? 193 : 165 });
      burst(x, arenaFloor - 3, ["#ffb48e", "#dc8493", "#ce9296"], 20, .92);
    }
    if (pattern.lampAt) {
      attack.lampAt = pattern.lampAt;
      if (!attack.impact && elapsed >= pattern.lampAt) {
        attack.impact = true;
        boss.shake = .16;
        burst(attack.x, arenaFloor - 5, ["#fff0c1", "#b0a7c7", "#ef916e"], 17, .87);
        if (Math.abs(player.x - attack.x) < 32) hurtPlayer("hr");
      }
    }
    if (elapsed >= pattern.duration) {
      boss.attack = null;
      boss.nextAttack = age + .22;
      boss.open = false;
    }
  }

  function updateFight(dt) {
    const { player, boss } = state;
    const previousX = player.x;
    movePlayer(dt, [23, canvas.width - 23], arenaTerrain);
    boss.hit = Math.max(0, boss.hit - dt);
    boss.slam = Math.max(0, boss.slam - dt);
    boss.shake = Math.max(0, boss.shake - dt);
    attackBoss();
    if (state.mode !== "fight") return;
    if (boss.air < 12 && Math.abs(player.x - boss.x) < 43) {
      const side = Math.sign(previousX - boss.x) || -1;
      player.x = boss.x + side * 43;
    }
    if (shotRequested) {
      shotRequested = false;
      player.shotAt = state.time;
      const x = player.x + 19 * player.facing;
      const y = player.y - 29;
      state.shots.push({ x, y, direction: player.facing });
      burst(x, y, ["#fff2c3", "#c2f0db", "#a382aa"], 7, .54);
    }
    for (const shot of state.shots) {
      const from = shot.x;
      shot.x += shot.direction * 410 * dt;
      const contact = boss.x - shot.direction * 34;
      if ((contact - from) * shot.direction < -20 || (shot.x - contact) * shot.direction < 0 || shot.y < 86 - boss.air || shot.y > arenaFloor - boss.air) continue;
      shot.spent = true;
      if (!boss.open) {
        burst(contact, shot.y, ["#c6afc0", "#785b7e"], 10, .45);
        if (callout.hidden) message("Выстрели, когда HR опустит руки", 1.28);
        continue;
      }
      boss.hp -= 1;
      boss.hit = .42;
      boss.shake = .19;
      burst(contact, shot.y, ["#f0eef2", "#b3dfcf", "#f6c68f", "#e697a4"], 24, 1.06);
      if (boss.hp === 0) {
        finishBoss();
        return;
      }
    }
    state.shots = state.shots.filter(shot => !shot.spent && shot.x > -20 && shot.x < canvas.width + 20);
    for (const wave of state.waves) {
      wave.x += wave.direction * wave.speed * dt;
      if (wave.spent || player.invincible || Math.abs(player.x - wave.x) > 17 || player.y < arenaFloor - 23) continue;
      wave.spent = true;
      hurtPlayer("hr");
      if (state.mode !== "fight") return;
    }
    state.waves = state.waves.filter(wave => !wave.spent && wave.x > -45 && wave.x < canvas.width + 45);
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
      case "wake":
        if (state.age >= timing.wake) setScene("morning");
        break;
      case "dress":
        if (state.age >= timing.dress) setScene("exit-home");
        break;
      case "exit-home":
        if (state.age >= timing.exitHome) startLevel(0);
        break;
      case "level":
        updateWalk(dt);
        break;
      case "board":
        if (state.age >= timing.fadeOut) setScene("flight");
        break;
      case "flight":
        if (state.age >= timing.flight) startLevel(1);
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
      case "morning":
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
        player.facing = Math.sign(411 - state.deskStart) || 1;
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
        art = window.createMontanaArt(context, timing);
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
  resume.addEventListener("click", retry);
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
