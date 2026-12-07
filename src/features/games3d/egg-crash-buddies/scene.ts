import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { AIRBAG_COST, BELT_COST, CRUMPLE, DRIVE_SECONDS, EGGS, METER, ROAD_Y, RUN_UP, SLOTS, WALL_X, caseOf, crashTestOf, meterY, type EggState } from "./rules";

function car(kit: Kit, colour: string) {
  const group = kit.group();
  const body = kit.box(colour, 1, 70, 90, group);
  const wheels = [0, 1].map(() => kit.ball("#1d2440", 22, group));
  for (const wheel of wheels) wheel.scale.z = 2.4;
  /** Places the car with its back and front at these stage x positions. */
  return (back: number, front: number) => {
    const length = Math.max(40, front - back);
    body.scale.x = length;
    kit.place(body, back + length / 2, ROAD_Y - 70, 0);
    kit.place(wheels[0]!, back + 40, ROAD_Y - 24, 0);
    kit.place(wheels[1]!, front - 50, ROAD_Y - 24, 0);
  };
}

function road(kit: Kit) {
  kit.ground(ROAD_Y, "#5b6278", 200, -50);
  for (let x = 40; x < 900; x += 90) kit.place(kit.box(kit.flat("#ffd23f"), 44, 7, 8), x, ROAD_Y + 24, -40);
}

/** The three car tests: one car against a wall, or two against each other, with what is being set. */
function buildCase(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  road(kit);
  const headOn = entry.id === "the-head-on-collision";
  const heavy = car(kit, "#3f7fd1");
  const light = headOn ? car(kit, "#f08c00") : null;
  if (!headOn) kit.place(kit.box("#c9d1e0", 50, 260, 120), WALL_X + 25, ROAD_Y - 130, 0);
  const bag = entry.id === "the-airbag" ? kit.ball(kit.flat("#ffffff", 0.9), 40) : null;
  const zone = entry.id === "the-crumple-zone" ? kit.box(kit.flat("#ffd23f", 0.85), 1, 60, 100) : null;
  const driver = entry.id === "the-airbag" ? kit.critter("#ffd8a8", 22) : null;
  const value = kit.label("", 30);
  const note = kit.caption(430, 110, 54);

  return ({ current: state }: FrameView<EggState>) => {
    const lab = state.lab!;
    const set = lab.tune.values.value;
    const tested = lab.judged?.value ?? null;
    value.set(entry.text(set));
    value.at(430, 210, 60);
    note(lab.judged?.message ?? "");
    if (headOn) {
      heavy(WALL_X - 560, WALL_X - 300);
      light!(WALL_X - 280 + (tested === null ? set * 4 : 0), WALL_X - 100 + (tested === null ? set * 4 : 0));
      return;
    }
    const front = WALL_X - (tested === null ? 140 : 0);
    // The crumple zone is drawn 120 px per metre in front of the cabin.
    const crumple = zone ? set * 120 : 0;
    heavy(front - 260 - crumple, front - crumple);
    if (zone) {
      zone.visible = true;
      zone.scale.x = Math.max(4, crumple);
      kit.place(zone, front - crumple / 2, ROAD_Y - 70, 0);
    }
    if (driver) kit.place(driver, front - 120, ROAD_Y - 125, 30);
    if (bag) {
      // A longer stop is a deeper, softer bag.
      const size = 0.5 + set / 150;
      bag.scale.setScalar(size);
      kit.place(bag, front - 70, ROAD_Y - 125, 30);
    }
  };
}

function buildEggs(kit: Kit, level: number) {
  const test = crashTestOf(level);
  road(kit);
  kit.place(kit.box("#c9d1e0", 50, 260, 120), WALL_X + 25, ROAD_Y - 130, 0);
  const move = car(kit, "#3f7fd1");
  const zone = kit.box(kit.flat("#ffd23f"), 1, 56, 100);
  const eggs = test.eggs.map((id) => {
    const size = EGGS[id].size;
    const group = kit.group();
    const shell = kit.ball("#fff6d8", size, group);
    shell.scale.set(0.8, 1.1, 0.8);
    for (const side of [-1, 1]) kit.ball("#1d2440", 3, group).position.set(kit.u(side * size * 0.28), kit.u(size * 0.2), kit.u(size * 0.8));
    const belt = kit.box(kit.flat("#e03131"), size * 2, 7, 6, group);
    belt.rotation.z = -0.7;
    belt.position.z = kit.u(size * 0.86);
    const crack = kit.label("CRACK!", 22, "#ffffff", "rgb(201 42 42 / 95%)");
    return { group, shell, belt, crack };
  });
  const bag = kit.ball(kit.flat("#ffffff", 0.9), 30);
  const slot = (spot: { x: number; y: number }) => ({ ring: kit.place(kit.ring(kit.flat("#ffd23f"), 24, 4), spot.x, spot.y, 70), text: kit.label("", 18), spot });
  const slots = { crumple: slot(SLOTS.crumple), seatbelt: slot(SLOTS.seatbelt), airbag: slot(SLOTS.airbag) };
  const budget = kit.label("", 20);
  budget.at(260, 130, 40);
  // The force meter, with the force each kind of egg on board can take.
  kit.place(kit.box(kit.flat("#ffffff", 0.7), 36, METER.bottom - METER.top, 4), METER.x, (METER.top + METER.bottom) / 2, 20);
  for (const force of [1, 10, 100, 1000]) kit.label(`${force} N`, 15).at(METER.x - 48, meterY(force), 30);
  for (const id of new Set(test.eggs)) kit.place(kit.box(kit.flat("#e03131"), 46, 4, 8), METER.x, meterY(EGGS[id].strength), 34);
  kit.label("Force", 16).at(METER.x, METER.top - 22, 30);
  const bars = test.eggs.map(() => ({ good: kit.box(kit.flat("#2bd98a"), 9, 1, 8), bad: kit.box(kit.flat("#ff6b5a"), 9, 1, 8) }));
  const note = kit.caption(430, 96, 56, 18);
  const bits = kit.bits();

  return ({ current: state, reducedMotion }: FrameView<EggState>) => {
    const hit = state.phase === "crunch" || state.phase === "done";
    const crumplePx = hit ? Math.min(1, state.phase === "done" ? 1 : state.timer / 0.25) * CRUMPLE[state.setup.crumple].length * 200 : 0;
    const front = state.phase === "building" ? WALL_X - RUN_UP : state.phase === "driving" ? WALL_X - RUN_UP * (1 - state.timer / DRIVE_SECONDS) : WALL_X;
    const length = CRUMPLE[state.setup.crumple].length * 200;
    const left = Math.max(6, length - crumplePx);
    const back = front - 330 + crumplePx;
    move(back, front - (state.setup.crumple === "none" ? 0 : left));
    zone.visible = state.setup.crumple !== "none";
    zone.scale.x = left;
    kit.place(zone, front - left / 2, ROAD_Y - 70, 0);
    const shake = state.phase === "crunch" && !reducedMotion ? Math.sin(state.timer * 60) * 5 * Math.exp(-state.timer * 4) : 0;
    eggs.forEach((egg, i) => {
      const x = back + 80 + i * 62 + shake;
      const cracked = (state.phase === "done" || (state.phase === "crunch" && state.timer > 0.3)) && Boolean(state.outcome?.[i]?.cracked);
      kit.place(egg.group, x, ROAD_Y - 105 - EGGS[test.eggs[i]!].size, 20);
      egg.shell.scale.set(cracked ? 1.15 : 0.8, cracked ? 0.6 : 1.1, 0.8);
      egg.belt.visible = state.setup.seatbelt;
      egg.crack.sprite.visible = cracked;
      egg.crack.at(x, ROAD_Y - 190 - i * 26, 60);
    });
    bag.visible = state.setup.airbag && hit;
    kit.place(bag, back + 80 + test.eggs.length * 62, ROAD_Y - 130, 20);
    const building = state.phase === "building";
    const words = {
      crumple: `${CRUMPLE[state.setup.crumple].label} (${CRUMPLE[state.setup.crumple].cost})`,
      seatbelt: state.setup.seatbelt ? `Seatbelt (${BELT_COST})` : "No seatbelt",
      airbag: state.setup.airbag ? `Airbag (${AIRBAG_COST})` : "No airbag",
    };
    for (const name of ["crumple", "seatbelt", "airbag"] as const) {
      const entry = slots[name];
      entry.ring.visible = entry.text.sprite.visible = building;
      entry.text.set(building ? words[name] : "");
      entry.text.at(entry.spot.x, entry.spot.y - 42, 70);
    }
    budget.set(`Parts: ${Object.values({ c: CRUMPLE[state.setup.crumple].cost, s: state.setup.seatbelt ? BELT_COST : 0, a: state.setup.airbag ? AIRBAG_COST : 0 }).reduce((sum, cost) => sum + cost, 0)} of ${test.budget} coins`);
    const fill = state.phase === "crunch" ? Math.min(1, state.timer / 0.6) : 1;
    bars.forEach((bar, i) => {
      const outcome = hit ? state.outcome?.[i] : undefined;
      bar.good.visible = Boolean(outcome && !outcome.cracked);
      bar.bad.visible = Boolean(outcome?.cracked);
      if (!outcome) return;
      const top = meterY(1 + (outcome.crash.averageForce - 1) * fill);
      for (const box of [bar.good, bar.bad]) {
        box.scale.y = Math.max(2, METER.bottom - top);
        kit.place(box, METER.x - 12 + i * 11, (METER.bottom + top) / 2, 30);
      }
    });
    note(building || state.phase === "done" ? (state.message ?? "") : "");
    bits(state.fx);
  };
}

export const createEggView = (options: ViewOptions) => createPlaneView<EggState>(options, { plane: "wall", theme: "day", build: (kit, level) => (caseOf(level) ? buildCase(kit, level) : buildEggs(kit, level)), events: (state) => state.events });
