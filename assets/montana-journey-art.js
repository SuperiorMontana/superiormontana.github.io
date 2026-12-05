(() => {
  "use strict";

  const WIDTH = 480;
  const HEIGHT = 270;
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const airportSigns = {
    tyu_roshchino_bg: { title: "РОЩИНО", x: 261, y: 138, size: 12 },
    flight_runway: { title: "РОЩИНО", x: 275, y: 168, size: 9 },
    spb_pulkovo_bg: { title: "ПУЛКОВО", x: 385, y: 127, size: 11 }
  };

  window.createMontanaJourneyArt = (ctx, timing) => {
    const atlases = ["places", "sprites"].map(name => {
      const image = new Image();
      image.decoding = "async";
      image.src = `assets/sm-journey-${name}.webp`;
      return image;
    });
    const ready = Promise.all(atlases.map(image => image.decode()));

    function frame(name, index = 0, x = 0, y = 0, width, height, flip = false) {
      const [group, left, top, cellWidth, cellHeight, columns] = window.montanaJourneyFrames[name];
      const sourceX = left + index % columns * cellWidth;
      const sourceY = top + Math.floor(index / columns) * cellHeight;
      const w = Math.round(width ?? cellWidth);
      const h = Math.round(height ?? cellHeight);
      const drawX = Math.round(x);
      const drawY = Math.round(y);
      if (!flip) {
        ctx.drawImage(atlases[group], sourceX, sourceY, cellWidth, cellHeight, drawX, drawY, w, h);
        return;
      }
      ctx.save();
      ctx.translate(drawX + w, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(atlases[group], sourceX, sourceY, cellWidth, cellHeight, 0, 0, w, h);
      ctx.restore();
    }

    function box(color, x, y, width, height) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    }

    function label(value, x, y, size, color = "#ddecf2") {
      ctx.fillStyle = color;
      ctx.font = `${size}px Cozette, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(value, Math.round(x), Math.round(y));
    }

    function airportSign(name) {
      const sign = airportSigns[name];
      if (sign) label(sign.title, sign.x, sign.y, sign.size);
    }

    function district(stage, camera) {
      if (airportSigns[stage.art]) {
        frame(stage.art);
        airportSign(stage.art);
        return;
      }
      const offset = (camera - stage.from + 220) * .22;
      const column = Math.floor(offset / WIDTH);
      const remainder = offset - column * WIDTH;
      frame(stage.art, 0, -remainder, 0, WIDTH, HEIGHT, column % 2 !== 0);
      if (remainder >= .5) frame(stage.art, 0, WIDTH - remainder, 0, WIDTH, HEIGHT, column % 2 === 0);
    }

    function sky(state) {
      const { camera, level, time, motion } = state;
      const middle = camera + 238;
      const stages = level.stages;
      const index = Math.max(0, stages.findLastIndex(stage => stage.from - 85 <= middle));
      const next = stages[index];
      const blend = index ? smooth((middle - next.from + 85) / 170) : 1;
      if (blend < 1) district(stages[index - 1], camera);
      if (blend > 0) {
        ctx.globalAlpha = blend;
        district(next, camera);
        ctx.globalAlpha = 1;
      }
      if (!motion) return;
      if (next.art === "tyu_tura_bg" || next.art === "spb_roofs_bg" || next.art === "spb_bridge_bg") {
        for (let i = 0; i < 21; i += 1) {
          const run = (i * 93 + time * (14 + i % 4) + (4800 - camera) * .13) % (WIDTH + 65);
          const y = (next.art === "tyu_tura_bg" ? 147 : 159) + i * 19 % 42;
          ctx.globalAlpha = .18 + .16 * Math.sin(time * 4 + i * 5) ** 2;
          frame("world_weather_fx", 4 + (Math.floor(time * 4) + i) % 4, run - 44, y - 10, 52, 25);
        }
        ctx.globalAlpha = 1;
      }
      if (state.levelIndex === 0 && next.art !== "tyu_roshchino_bg") {
        for (let i = 0; i < 26; i += 1) {
          const x = (i * 97 + time * 38 - camera * .12 + 960) % WIDTH;
          const y = (i * 53 + time * (97 + i % 3 * 21)) % HEIGHT;
          box("#c9d6e02b", x, y, 1, 6 + i % 4);
        }
      }
    }

    function earth(state) {
      const { level, levelIndex, camera, time, motion } = state;
      const tiles = levelIndex === 0 ? "tyu_tiles" : "spb_tiles";
      const stone = levelIndex === 0 ? "#282932" : "#292435";
      for (const pit of level.pits) {
        const x = pit.from - camera;
        const width = pit.to - pit.from;
        if (x + width < 0 || x > WIDTH || pit.from === level.bridge?.from) continue;
        for (let row = 0; row < 64; row += 8) {
          const shade = row < 16 ? "#1c1c2b93" : row < 40 ? "#191826de" : "#171624";
          box(shade, x, level.floor + row, width, 8);
        }
        frame(tiles, 3, x - 5, level.floor + 5, 16, 63);
        frame(tiles, 3, x + width - 11, level.floor + 5, 16, 63, true);
      }
      for (const strip of level.ground) {
        const x = strip.x - camera;
        const right = x + strip.width;
        if (right < 0 || x > WIDTH) continue;
        const land = strip.y;
        const pixelX = Math.round(x);
        ctx.save();
        ctx.beginPath();
        ctx.rect(pixelX, land, Math.round(right) - pixelX, HEIGHT - land);
        ctx.clip();
        box(stone, x, land + 20, strip.width, HEIGHT - land - 20);
        const first = Math.max(0, Math.floor(-x / 64)) * 64;
        for (let dx = first; dx < strip.width && x + dx < WIDTH; dx += 64) {
          frame(tiles, 0, x + dx, land - 4);
          frame(tiles, 3, x + dx, land + 32, 64, 37);
          box("#17162466", x + dx, land + 42, 64, 24);
        }
        if (strip.x > 0) frame(tiles, 2, x, land - 4);
        if (strip.x + strip.width < level.width) frame(tiles, 1, right - 64, land - 4);
        ctx.restore();
      }
      if (level.bridge) drawBridge(state);
      for (const block of level.blocks) {
        const x = block.x - camera;
        if (x + block.width < 0 || x > WIDTH) continue;
        if (block.kind === "crate") {
          const height = block.height;
          frame(tiles, block.tile, x - block.width * .20, block.y - 2, block.width * 1.4, height + 4);
        } else if (levelIndex === 1 && (block.tile === 4 || block.tile === 6)) {
          const roof = block.tile === 4;
          frame("spb_platforms", roof ? 2 : 1, x, block.y - (roof ? 8 : 9), block.width, 55);
        } else {
          frame(tiles, block.tile, x, block.y - 4, block.width, 38);
        }
      }
      for (const checkpoint of level.checkpoints) {
        const x = checkpoint.x - camera;
        if (x < -32 || x > WIDTH + 32) continue;
        const active = checkpoint.x === state.checkpoint.x;
        const pose = active ? (motion ? 1 + Math.floor(time * 6) % 3 : 2) : 0;
        frame("world_checkpoints", levelIndex * 4 + pose, x - 19, level.floor - 48, 38, 50);
      }
      if (levelIndex === 0 && state.oilBoss && !state.oilBoss.dead) {
        const x = state.oilBoss.stop - camera + 17;
        if (x > -28 && x < WIDTH + 28) {
          frame("spb_bridge_props", 7, x - 22, level.floor - 42, 44, 44);
          frame("spb_bridge_props", 5, x - 18, level.floor - 36, 36, 34);
          box("#ffbc8f", x - 2, level.floor - 34, 4, 2);
        }
      }
      if (levelIndex === 0 && level.door - camera < WIDTH) {
        const x = level.door - camera;
        frame("world_checkpoints", 1 + (motion ? Math.floor(time * 4) % 2 : 0), x - 21, level.floor - 51, 42, 53);
        label("ПОСАДКА →", x, level.floor - 57, 9);
      }
    }

    function drawBridge(state) {
      const { camera, level, bridge, time, motion } = state;
      const { from, to, service } = level.bridge;
      const left = from - camera;
      const right = to - camera;
      if (right < -50 || left > WIDTH + 50) return;
      const roadway = level.floor;
      const length = (to - from) / 2 + 1;
      for (let x = service.x; x < service.x + service.width; x += 56) {
        const width = Math.min(56, service.x + service.width - x);
        frame("spb_bridge_props", 5, x - camera, service.y - 3, width, 37);
        frame("spb_bridge_props", 7, x - camera + 7, service.y + 8, 41, 47);
      }
      for (const direction of [1, -1]) {
        const x = direction === 1 ? left : right;
        ctx.save();
        ctx.translate(Math.round(x), roadway);
        ctx.rotate(-direction * bridge.angle);
        frame(direction === 1 ? "spb_bridge_left" : "spb_bridge_right", 0, direction === 1 ? 0 : -length, -22, length, 38);
        ctx.restore();
        const lamp = bridge.signal ? (motion ? 1 + Math.floor(time * 5) % 3 : 2) : 0;
        frame("spb_bridge_props", lamp, x - 23 - 15 * direction, roadway - 34, 46, 37);
      }
    }

    function encounters(state, hideImpactEnemy) {
      const { camera, level, levelIndex, motion, time, player } = state;
      const floor = level.floor;
      for (const puddle of state.puddles) {
        const x = puddle.x - camera;
        if (x < -38 || x > WIDTH + 38) continue;
        ctx.globalAlpha = clamp((3.8 - puddle.age) * 2.4);
        frame("tyu_oil_puddle", Math.min(3, Math.floor(puddle.age * 9)), x - 31, floor - 20, 62, 22);
        ctx.globalAlpha = 1;
      }
      for (const drop of state.oilDrops) {
        const x = drop.x - camera;
        box("#241a25", x - 3, drop.y - 3, 7, 7);
        box("#44334c", x - 2, drop.y - 4, 3, 4);
        box("#a0889a", x - 2, drop.y - 3, 2, 1);
      }
      const boss = state.oilBoss;
      if (boss && boss.x - camera >= -65 && boss.x - camera < WIDTH + 65) {
        const x = boss.x - camera;
        frame("tyu_oil_boss", boss.vulnerable && !boss.hit && motion && time % .46 < .23 ? 5 : boss.pose,
          x - 64, floor - 110);
        if (boss.awake && !boss.dead) {
          const y = floor - 105;
          box("#211b29da", x - 16, y, 32, 6);
          for (let i = 0; i < boss.hp; i += 1) box(boss.vulnerable ? "#ffbd77" : "#bc94b0", x - 14 + i * 15, y + 2, 13, 2);
          if (boss.vulnerable) label("↓", x, y + 13, 13, "#ffdaa5");
        }
      }
      for (const enemy of state.enemies) {
        if (hideImpactEnemy && enemy.x === state.impact.enemyX) continue;
        const x = enemy.x - camera;
        if (x < -60 || x > WIDTH + 60 || (enemy.dead && enemy.age > 1)) continue;
        ctx.globalAlpha = enemy.dead ? clamp(1 - enemy.age) : 1;
        if (enemy.kind === "courier") {
          const pose = enemy.dead ? 7 : enemy.alert > 0 ? (motion ? 1 + Math.floor(time * 14) % 3 : 1) :
            enemy.engages ? (motion ? 4 + Math.floor(time * 13) % 3 : 4) : (motion ? Math.floor(time * (levelIndex ? 11 : 8)) % 3 : 0);
          frame("courier_variants", pose, x - 36, floor - 62, 72, 64, enemy.facing > 0);
          if (enemy.alert > 0 && !enemy.dead) frame("world_weather_fx", 8 + (motion ? Math.floor(time * 16) % 2 : 1),
            x + 17 * enemy.facing - 18, floor - 51, 37, 19, enemy.facing < 0);
        } else if (enemy.kind === "oil") {
          frame("tyu_oil_blob", enemy.dead ? 7 : enemy.pose || 0, x - 31, enemy.y - 49, 62, 51);
        } else {
          if (enemy.shadow) {
            ctx.globalAlpha = enemy.warning ? .96 : .63;
            frame("spb_gull_shadow", 0, enemy.target - camera - 25, floor - 5, 50, 16);
            if (enemy.warning) box("#edc698bc", enemy.target - camera - 11, floor - 2, 22, 2);
            ctx.globalAlpha = 1;
          }
          if (enemy.y < floor || enemy.dead) frame("spb_gull", enemy.dead ? 7 : enemy.pose || 0,
            x - 33, enemy.y - 48, 66, 59, enemy.facing < 0);
        }
        ctx.globalAlpha = 1;
      }
      const landing = time - player.landAt;
      if (motion && landing >= 0 && landing < .28 && player.y >= floor - 1) {
        frame("world_weather_fx", Math.min(3, Math.floor(landing * 15)), player.x - camera - 23, player.y - 17, 46, 24);
      }
    }

    function bedroom(state) {
      const { time, age, mode, motion } = state;
      ctx.save();
      ctx.beginPath();
      ctx.rect(284, 28, 171, 105);
      ctx.clip();
      frame("tyu_intro_window", 0, 284, 28, 171, 105);
      const passing = motion ? (time * 44 + 80) % 343 : 139;
      frame("tyu_intro_bus", 0, 520 - passing, 92, 83, 30);
      if (motion) for (let i = 0; i < 19; i += 1) {
        const x = 287 + (i * 47 + time * 8) % 166;
        const y = 30 + (i * 27 + time * 69) % 107;
        box("#e1e9f447", x, y, 1, 4 + i % 4);
      }
      ctx.restore();
      frame("tyu_intro_room");
      const phone = motion && mode === "wake" && age < .9 ? Math.floor(age * 11) % 4 : 0;
      frame("tyu_intro_props", phone, 160, 142, 45, 45);
      if (mode === "dress") {
        const stage = Math.min(7, Math.floor(age / timing.dress * 8));
        frame("tyu_intro_get_ready", stage, 82 + age * 41, 105);
      } else {
        const stage = mode === "wake" ? Math.min(7, Math.floor(Math.max(0, age - .42) * 4.1)) : 7;
        frame("tyu_intro_wake", stage, 28 + Math.min(stage, 5) * 5, stage < 5 ? 105 : 103);
      }
    }

    function departure(state, hero) {
      const progress = smooth(state.age / (timing.exitHome * .93));
      const open = Math.min(3, Math.floor(progress * 5));
      frame("tyu_intro_entry");
      frame("tyu_intro_door", open, 349, 69, 92, 155);
      const actor = { ...state.player, facing: 1, vx: 105, y: 223 - progress * 12 };
      hero(actor, 110 + progress * 281, state.time, { scale: 1.53 - progress * .26, motion: state.motion });
    }

    function flight(state, curtain) {
      const { age, time, motion } = state;
      const runway = 2.30;
      const arrival = 6.56;
      if (age < runway) {
        frame("flight_runway");
        airportSign("flight_runway");
        const travel = age / runway;
        const x = -115 + travel * 576;
        const y = 171 - 103 * smooth((travel - .40) / .60);
        frame("flight_plane", Math.min(3, Math.floor(travel * 4)), x, y, 155, 62);
        if (motion) for (let i = 0; i < 8; i += 1) box("#e7d5ad50", (i * 73 + time * 19) % WIDTH, 220 + i % 6 * 5, 11, 1);
        curtain(Math.max(1 - age / .44, (age - runway + .28) / .28));
      } else if (age < arrival) {
        const cabinAge = age - runway;
        frame("flight_view_city", 0, 229, 67, 214, 107);
        ctx.globalAlpha = smooth((cabinAge - .55) / .84);
        frame("flight_view_clouds", 0, 229, 67, 214, 107);
        ctx.globalAlpha = smooth((cabinAge - 2.61) / .82);
        frame("flight_view_arrival", 0, 229, 67, 214, 107);
        ctx.globalAlpha = 1;
        frame("flight_cabin");
        const asleep = cabinAge >= 1.2 && cabinAge < 3.32;
        const pose = asleep ? (cabinAge > 1.67 ? 3 : 2) : cabinAge > 3.46 ? 0 : 1;
        frame("flight_seated_hero", pose, 56, 111, 100, 100);
        if (asleep && motion) label("z", 119 + time * 4 % 10, 140 - time * 11 % 19, 9, "#e0e9faab");
        curtain(Math.max(1 - cabinAge / .29, (age - arrival + .32) / .32));
      } else {
        const step = age - arrival;
        frame("spb_pulkovo_bg");
        airportSign("spb_pulkovo_bg");
        label("САНКТ-ПЕТЕРБУРГ", 385, 154, 9);
        curtain(Math.max(1 - step / .48, (age - timing.flight + .27) / .27));
      }
    }

    return { ready, frame, sky, earth, encounters, bedroom, departure, flight };
  };
})();
