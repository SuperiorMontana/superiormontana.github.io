(() => {
  "use strict";

  const floor = 207;
  const stage = (from, place, art) => ({ from, place, art });
  const gap = (from, to, cause) => ({ from, to, cause });
  const prop = (x, y, width, kind, tile) => ({ x, y, width, kind, tile, height: floor - y });
  const rider = (x, min, max, speed) => ({ x, min, max, speed, kind: "courier" });

  function defineLevel(config) {
    const ground = [];
    let edge = 0;
    for (const pit of config.pits) {
      ground.push({ x: edge, y: floor, width: pit.from - edge });
      edge = pit.to;
    }
    ground.push({ x: edge, y: floor, width: config.width - edge });
    const terrain = [...ground, ...config.blocks];
    if (config.bridge) {
      const { from, to } = config.bridge;
      config.bridge.roadway = { x: from, y: floor, width: to - from };
      config.bridge.service = { x: from + 38, y: 223, width: to - from - 76 };
      terrain.push(config.bridge.service);
    }
    return { floor, ground, terrain, ...config };
  }

  const tyumen = defineLevel({
    city: "Тюмень",
    width: 5630,
    door: 5475,
    stages: [
      stage(0, "Тюмень · Дворы", "tyu_yard_a"),
      stage(655, "Тюмень · Дворы", "tyu_yard_b"),
      stage(1605, "Набережная Туры", "tyu_tura_bg"),
      stage(3000, "Нефтяная станция", "tyu_oil_station_bg"),
      stage(4760, "Аэропорт Рощино", "tyu_roshchino_bg")
    ],
    pits: [gap(952, 1026, "ozon"), gap(2155, 2233, "ozon"), gap(2836, 2920, "ozon"), gap(3849, 3925, "ozon")],
    blocks: [
      prop(252, 183, 41, "crate", 10), prop(584, 184, 72, "platform", 7), prop(703, 164, 71, "platform", 7),
      prop(1128, 184, 40, "crate", 10), prop(1396, 173, 68, "platform", 8), prop(1738, 185, 49, "crate", 10),
      prop(2081, 182, 63, "platform", 5), prop(2450, 177, 69, "platform", 11), prop(2670, 185, 40, "crate", 10),
      prop(3117, 173, 95, "platform", 8), prop(3278, 154, 78, "platform", 11), prop(3569, 184, 40, "crate", 10),
      prop(3758, 173, 67, "platform", 8), prop(4115, 183, 40, "crate", 10), prop(4183, 170, 72, "platform", 8),
      prop(4511, 181, 70, "platform", 11), prop(4892, 184, 48, "crate", 10), prop(5109, 174, 85, "platform", 7)
    ],
    enemies: [
      rider(490, 395, 541, 48), rider(1210, 1172, 1370, 51), rider(2340, 2250, 2428, 52), rider(4646, 4604, 4785, 52),
      { kind: "oil", x: 3100, phase: .4 }, { kind: "oil", x: 3430, phase: 1.9 }, { kind: "oil", x: 3727, phase: 2.5 }
    ],
    oilBoss: { x: 4285, stop: 4345 },
    skills: [{ id: "oil", x: 4470, y: 173 }],
    checkpoints: [{ x: 837 }, { x: 2590 }, { x: 4020 }, { x: 4564, requires: "oil" }]
  });

  const bridge = { from: 4744, to: 4932 };
  const petersburg = defineLevel({
    city: "Петербург",
    width: 7100,
    door: 6870,
    stages: [
      stage(0, "Пулково", "spb_pulkovo_bg"),
      stage(390, "Петербург · Дворы", "spb_yard_a"),
      stage(1370, "Петербург · Дворы", "spb_yard_b"),
      stage(2280, "Крыши над Обводным", "spb_roofs_bg"),
      stage(4210, "Разводной мост", "spb_bridge_bg"),
      stage(5270, "Набережная", "spb_roofs_bg"),
      stage(6330, "Замок HH.ru", "spb_bridge_bg")
    ],
    pits: [
      gap(1240, 1314, "wildberries"), gap(2738, 2824, "wildberries"), gap(3462, 3543, "wildberries"),
      gap(4028, 4114, "wildberries"), gap(bridge.from, bridge.to, "wildberries"),
      gap(5525, 5610, "wildberries"), gap(5905, 5995, "wildberries")
    ],
    bridge,
    blocks: [
      prop(535, 183, 43, "crate", 10), prop(777, 179, 68, "platform", 9), prop(956, 184, 47, "crate", 10),
      prop(1140, 170, 86, "platform", 6), prop(1395, 182, 75, "platform", 6), prop(1470, 164, 69, "platform", 5),
      prop(1741, 192, 68, "platform", 8), prop(1812, 171, 75, "platform", 9), prop(1874, 155, 110, "platform", 6),
      prop(2142, 183, 46, "crate", 10), prop(2360, 184, 88, "platform", 4), prop(2434, 165, 126, "platform", 6),
      prop(2540, 142, 128, "platform", 6), prop(2670, 178, 62, "platform", 7), prop(2810, 183, 113, "platform", 5),
      prop(2972, 171, 111, "platform", 6), prop(3130, 149, 133, "platform", 4), prop(3278, 178, 102, "platform", 7),
      prop(3370, 194, 86, "platform", 6), prop(3551, 180, 118, "platform", 5), prop(3620, 161, 130, "platform", 6),
      prop(3800, 183, 42, "crate", 10), prop(3945, 180, 75, "platform", 7), prop(4158, 172, 87, "platform", 6),
      prop(4520, 188, 58, "platform", 11), prop(5059, 170, 114, "platform", 6), prop(5333, 183, 41, "crate", 10),
      prop(5429, 181, 84, "platform", 7), prop(5630, 185, 69, "platform", 6), prop(5824, 176, 75, "platform", 8),
      prop(6010, 188, 90, "platform", 6), prop(6201, 183, 40, "crate", 10), prop(6404, 172, 97, "platform", 9)
    ],
    enemies: [
      rider(690, 615, 765, 54), rider(1010, 1018, 1128, 57), rider(1582, 1557, 1721, 53),
      rider(2222, 2200, 2350, 53), rider(4453, 4300, 4494, 58), rider(5726, 5704, 5811, 57),
      { kind: "gull", x: 2660, phase: 0 }, { kind: "gull", x: 3225, phase: .6 },
      { kind: "gull", x: 3758, phase: 1.1 }, { kind: "gull", x: 5902, phase: 1.6 }
    ],
    skills: [{ id: "courtyard", x: 1930, y: 129 }, { id: "bridge", x: 5120, y: 144 }],
    checkpoints: [{ x: 1357 }, { x: 2324 }, { x: 4194 }, { x: 5193, requires: "bridge" }, { x: 6638 }]
  });

  window.montanaJourney = Object.freeze({ levels: [tyumen, petersburg], floor });
})();
