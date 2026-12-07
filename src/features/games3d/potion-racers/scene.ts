import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { jarSeconds, watchDepthCm, WATCH, JAR, type LabCase } from "./lab";
import { TUBE_BOTTOM, TUBE_DEPTH, TUBE_TOP, TUBE_WIDTH, caseOf, depthNow, potionOf, raceOf, secondsText, tubeX, type PotionState } from "./rules";

const HEIGHT = TUBE_BOTTOM - TUBE_TOP;
const marbleY = (part: number) => TUBE_TOP + 16 + part * (HEIGHT - 34);

function buildRace(kit: Kit, level: number) {
  const race = raceOf(level);
  kit.place(kit.box("#3a2a4a", 900, 24, 120), 480, TUBE_BOTTOM + 14, 0);
  const tubes = race.marbles.map((marble, index) => {
    const x = tubeX(level, index);
    const liquid = kit.own("#ffffff", 0.6);
    kit.place(kit.box(liquid, TUBE_WIDTH - 8, HEIGHT, 30), x, TUBE_TOP + HEIGHT / 2, -20);
    const rim = [-1, 1].map((side) => {
      const wall = kit.rod(kit.flat("#e9f3ff"), 5);
      wall.span({ x: x + (side * TUBE_WIDTH) / 2, y: TUBE_TOP - 20 }, { x: x + (side * TUBE_WIDTH) / 2, y: TUBE_BOTTOM }, 0);
      return wall.mesh;
    });
    const picked = kit.ring(kit.flat("#ffd23f"), 22, 3);
    const ball = kit.ball(marble.colour, 7 + marble.radius * 4000);
    kit.label(`${marble.name}: ${marble.material} ${marble.radius * 1000} mm`, 15).at(x, TUBE_TOP - 38 - (index % 2) * 22, 20);
    const potion = kit.label("", 15);
    potion.at(x, TUBE_BOTTOM + 36, 70);
    const time = kit.label("", 15);
    time.at(x, TUBE_BOTTOM + 60, 70);
    return { x, liquid, rim, picked, ball, potion, time };
  });
  race.potions.forEach((id, i) => {
    const potion = potionOf(id);
    kit.place(kit.box(potion.colour, 26, 30, 20), 760, 120 + i * 52, 0);
    kit.label(`${potion.name} ${potion.viscosity} Pa·s`, 13).at(868, 112 + i * 52, 20);
    kit.label(`${potion.density} kg/m³`, 12).at(868, 130 + i * 52, 20);
  });
  const clock = kit.label("", 18);
  clock.at(90, 110, 20);
  const say = kit.caption(850, 300, 22, 16);
  const sparks = kit.bits();

  return ({ current: state }: FrameView<PotionState>) => {
    const pouring = state.phase === "pouring";
    tubes.forEach((tube, index) => {
      const potion = potionOf(state.pours[index]!);
      tube.liquid.color.set(potion.colour);
      const part = pouring ? 0 : depthNow(race.marbles[index]!, potion, state.raceTime) / TUBE_DEPTH;
      kit.place(tube.ball, tube.x, marbleY(part), 10);
      kit.place(tube.picked, tube.x, marbleY(part), 20);
      tube.picked.visible = pouring && index === state.selected;
      tube.potion.set(potion.name);
      const arrival = state.judgement?.arrivals[index];
      tube.time.set(pouring || arrival === undefined ? "" : state.landed[index] ? `✓ ${secondsText(arrival)}` : Number.isFinite(arrival) ? "…" : "floats!");
    });
    clock.set(race.target.kind === "window" ? `clock ${state.raceTime.toFixed(1)} s · hourglass ${race.target.from}–${race.target.to} s` : `race clock ${state.raceTime.toFixed(1)} s`);
    say(state.phase === "racing" ? "And they're off!" : (state.judgement?.message ?? race.goal));
    sparks(state.fx, 30);
  };
}

/** One tall jar: a flag to place, a thickness to match, or a marble to size. */
function buildLab(kit: Kit, entry: LabCase) {
  const jar = (x: number, colour: string) => {
    kit.place(kit.box(kit.own(colour, 0.6), 100, HEIGHT, 30), x, TUBE_TOP + HEIGHT / 2, -20);
    for (const side of [-1, 1]) kit.rod(kit.flat("#e9f3ff"), 5).span({ x: x + side * 54, y: TUBE_TOP - 20 }, { x: x + side * 54, y: TUBE_BOTTOM }, 0);
    return kit.ball("#8fa3c8", 12);
  };
  const two = entry.kind === "jar";
  const mine = jar(two ? 560 : 430, two ? "#e0c060" : "#ff8fb1");
  const honey = two ? jar(320, "#ffb02e") : null;
  if (two) {
    kit.label("honey: 25 s for 10 cm", 17).at(320, 80, 20);
    kit.label("your jar", 17).at(560, 80, 20);
  }
  const flag = kit.group();
  kit.box("#ffd23f", 130, 5, 34, flag);
  flag.visible = entry.kind === "watch";
  const text = kit.label("", 22);
  const clock = kit.label("", 18);
  clock.at(200, 130, 30);
  const say = kit.caption(430, 458, 66, 17);

  return ({ current: state }: FrameView<PotionState>) => {
    const lab = state.lab!;
    const value = lab.tune.values.value;
    const dropped = lab.judged?.value === value ? value : null;
    // The drop is replayed four times faster than life.
    const seconds = dropped === null ? 0 : state.shownFor * 4;
    let part = 0;
    if (entry.kind === "watch") {
      part = (Math.min(seconds, WATCH.seconds) / WATCH.seconds) * (watchDepthCm() / (TUBE_DEPTH * 100));
      kit.place(flag, 430, marbleY(value / (TUBE_DEPTH * 100)), 10);
      clock.set(`${Math.min(seconds, WATCH.seconds).toFixed(1)} of ${WATCH.seconds} s`);
    } else if (entry.kind === "jar") {
      part = dropped === null ? 0 : Math.min(1, seconds / jarSeconds(dropped));
      kit.place(honey!, 320, marbleY(Math.min(1, seconds / JAR.seconds)), 10);
      clock.set(`${seconds.toFixed(0)} s`);
    } else {
      mine.scale.setScalar(value / 2);
      part = dropped === null ? 0 : Math.min(1, seconds / 6);
      clock.set("");
    }
    kit.place(mine, two ? 560 : 430, marbleY(part), 10);
    text.set(entry.text(value));
    text.at(two ? 790 : 660, 250, 40);
    say(lab.judged?.message ?? entry.goal);
  };
}

export const createPotionView = (options: ViewOptions) =>
  createPlaneView<PotionState>(options, { plane: "wall", theme: "night", build: (kit, level) => { const found = caseOf(level); return found ? buildLab(kit, found) : buildRace(kit, level); }, events: (state) => state.events });
