import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { CAROUSEL_RADIUS, ROTOR_RADIUS, TOWER_HEIGHT } from "./cases";
import { FLOOR_Y, PX_PER_M, canAdjust, caseOf, toStage, trackAt, trackLength, type CoasterState } from "./rules";

const PIECES = 150;
const POSTS = 24;

function build(kit: Kit, level: number) {
  kit.ground(FLOOR_Y + 6, "#6bbf59");
  const rails = Array.from({ length: PIECES }, () => kit.rod("#e03131", 7));
  const posts = Array.from({ length: POSTS }, () => kit.rod("#868e96", 4));
  const handle = (what: "height" | "radius") => {
    const knob = kit.ring(kit.flat("#ffd23f"), 13, 3.5);
    knob.visible = canAdjust(level, what);
    return knob;
  };
  const hillHandle = handle("height");
  const loopHandle = handle("radius");
  const hillLabel = kit.label("", 18);
  const loopLabel = kit.label("", 18);
  const car = kit.group();
  kit.box("#3b5bdb", 30, 16, 34, car).position.y = kit.u(10);
  for (const side of [-1, 1]) kit.ball("#1d2440", 6, car).position.set(kit.u(side * 10), kit.u(2), kit.u(18));
  kit.critter("#ffd8a8", 8, car).position.y = kit.u(24);
  let shape = "";

  return ({ current: state }: { current: CoasterState }) => {
    const length = trackLength(state.radius);
    const next = `${state.height}/${state.radius}`;
    if (next !== shape) {
      shape = next;
      const at = (i: number) => toStage(trackAt(state.height, state.radius, (i / PIECES) * length));
      rails.forEach((rail, i) => rail.span(at(i), at(i + 1)));
      posts.forEach((post, i) => {
        const point = at((i / POSTS) * (PIECES * 0.42));
        post.span(point, { x: point.x, y: FLOOR_Y }, -14);
      });
      const crest = toStage({ x: 0, y: state.height });
      kit.place(hillHandle, crest.x, crest.y, 14);
      hillLabel.set(`h = ${state.height.toFixed(1)} m`);
      hillLabel.at(crest.x + 40, crest.y - 28, 30);
      const middle = trackAt(state.height, state.radius, 0).x + (500 - 70) / PX_PER_M;
      const peak = toStage({ x: middle, y: 2 * state.radius });
      kit.place(loopHandle, peak.x, peak.y, 14);
      loopLabel.set(`R = ${state.radius.toFixed(2)} m`);
      loopLabel.at(peak.x, toStage({ x: middle, y: state.radius }).y, 20);
    }
    const here = state.fall ?? trackAt(state.height, state.radius, state.s);
    const where = toStage(here);
    kit.place(car, where.x, where.y, 6);
    const ahead = trackAt(state.height, state.radius, Math.min(length, state.s + 0.2));
    const behind = trackAt(state.height, state.radius, Math.max(0, state.s - 0.2));
    // Stage angles run clockwise on screen.
    kit.turn(car, state.fall ? Math.atan2(-state.fall.vy, state.fall.vx) : Math.atan2(-(ahead.y - behind.y), ahead.x - behind.x));
  };
}

/** The three park rides in 3D. They move at the setting shown, so the player sees what they are choosing. */
function buildRide(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  kit.ground(FLOOR_Y, "#6bbf59", 400, 100);
  const value = kit.label("", 26);
  const note = kit.caption(480, 70, 62);
  const read = (state: CoasterState) => {
    value.set(entry.text(state.lab!.tune.values.value));
    value.at(190, 150, 60);
    note(state.lab!.judged?.message ?? "");
    return state.lab!.tune.values.value;
  };

  if (entry.id === "the-drop-tower") {
    // 6.5 px per metre: the fall, then the braking run above the ground.
    const px = 6.5;
    kit.place(kit.box("#868e96", 24, TOWER_HEIGHT * px + 140, 24), 480, FLOOR_Y - (TOWER_HEIGHT * px + 140) / 2, -30);
    const brakes = kit.box(kit.flat("#ffd43b"), 40, 1, 40);
    const top = kit.label("", 17);
    const car = kit.group();
    kit.box("#e03131", 70, 22, 50, car);
    for (const side of [-1, 1]) kit.critter("#ffd8a8", 11, car).position.set(kit.u(side * 18), kit.u(20), kit.u(14));
    let shot = 0;
    let since = 0;
    return ({ current: state, time, reducedMotion }: FrameView<CoasterState>) => {
      const run = read(state);
      brakes.scale.y = run * px;
      kit.place(brakes, 480, FLOOR_Y - (run * px) / 2, -30);
      top.set(`brakes start ${run.toFixed(1)} m up · fall ${TOWER_HEIGHT} m`);
      top.at(660, FLOOR_Y - run * px, 40);
      if (state.lab!.shots !== shot) {
        shot = state.lab!.shots;
        since = time;
      }
      let height = TOWER_HEIGHT + run;
      if (state.lab!.shots > 0) {
        const fall = Math.sqrt((2 * TOWER_HEIGHT) / 9.81);
        const speed = 9.81 * fall;
        const stop = (2 * run) / speed;
        const age = reducedMotion ? fall + stop : time - since;
        height = age < fall ? run + TOWER_HEIGHT - 4.905 * age * age : age < fall + stop ? ((speed * speed) / (4 * run)) * (fall + stop - age) ** 2 : 0;
      }
      kit.place(car, 480, FLOOR_Y - Math.max(0, height) * px - 14, 10);
    };
  }

  const rotor = entry.id === "the-rotor";
  const radius = rotor ? ROTOR_RADIUS * 56 : CAROUSEL_RADIUS * 36;
  const spin = kit.group();
  kit.place(spin, 480, FLOOR_Y - 40, -60);
  kit.can(rotor ? "#7048e8" : "#f06595", radius, 18, spin);
  if (!rotor) {
    kit.can("#ffd43b", 14, 190, spin).position.y = kit.u(95);
    kit.cone("#e64980", radius * 1.05, 60, spin).position.y = kit.u(215);
  }
  const riders = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * 2 * Math.PI;
    const rider = kit.critter(i % 2 ? "#ffd8a8" : "#d0bfff", 18, spin);
    rider.position.set(kit.u(Math.cos(angle) * radius * 0.9), kit.u(34), kit.u(Math.sin(angle) * radius * 0.9));
    return rider;
  });
  if (rotor) for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * 2 * Math.PI;
    kit.box("#9775fa", 8, 130, 8, spin).position.set(kit.u(Math.cos(angle) * radius), kit.u(70), kit.u(Math.sin(angle) * radius));
  }
  kit.label(`radius ${rotor ? ROTOR_RADIUS : CAROUSEL_RADIUS} m`, 17).at(480 + radius + 100, FLOOR_Y - 30, 40);
  let turned = 0;
  let last = 0;

  return ({ current: state, time, reducedMotion }: FrameView<CoasterState>) => {
    const set = read(state);
    const omega = rotor ? (set * 2 * Math.PI) / 60 : (2 * Math.PI) / set;
    if (!reducedMotion) turned += omega * Math.min(0.05, Math.max(0, time - last));
    last = time;
    spin.rotation.y = turned;
    // On the Rotor a failed try with too little spin leaves the riders at the bottom of the wall.
    const slid = rotor && state.lab!.judged !== null && !state.lab!.judged.ok && state.lab!.judged.value < entry.answer;
    for (const rider of riders) rider.position.y = kit.u(rotor ? (slid ? 20 : state.lab!.judged?.ok ? 76 : 44) : 34);
  };
}

export const createCoasterView = (options: ViewOptions) => createPlaneView<CoasterState>(options, { plane: "wall", theme: "day", build: (kit, level) => (caseOf(level) ? buildRide(kit, level) : build(kit, level)), events: (state) => state.events });
