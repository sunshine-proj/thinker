import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { GROUND_Y, LOOP_RADIUS, PX_PER_M, RUN_UP, courseOf, rampTop, skaterAt, stageX, stageY, type SkateState } from "./rules";

const LOOP_PIECES = 36;

function build(kit: Kit, level: number) {
  const course = courseOf(level);
  kit.ground(GROUND_Y, "#adb5bd", 200, -40);
  const ramp = kit.rod("#be4bdb", 14);
  const posts = [0, 1, 2].map(() => kit.rod("#862e9c", 7));
  const flat = kit.rod("#862e9c", 8);
  flat.span({ x: stageX(-RUN_UP), y: GROUND_Y }, { x: stageX(0), y: GROUND_Y });
  const height = kit.label("", 18);
  let kicker: ReturnType<Kit["rod"]> | null = null;
  if (course.kind === "loop") {
    const at = (i: number) => {
      const angle = (i / LOOP_PIECES) * 2 * Math.PI;
      return { x: stageX(LOOP_RADIUS * Math.sin(angle)), y: stageY(LOOP_RADIUS * (1 - Math.cos(angle))) };
    };
    for (let i = 0; i < LOOP_PIECES; i += 1) kit.rod("#7048e8", 8).span(at(i), at(i + 1), -14);
  } else {
    const from = stageX(course.landFrom!);
    const to = stageX(course.landTo!);
    kit.place(kit.box(kit.flat("#51cf66"), to - from, 8, 90), (from + to) / 2, GROUND_Y - 2, 0);
    kit.label(`LAND ${course.landFrom}–${course.landTo} m${course.airtime ? ` · ${course.airtime} s up` : ""}`, 18).at((from + to) / 2, GROUND_Y - 34, 40);
    kicker = kit.rod("#ffa94d", 10);
    for (let metres = 2; metres <= 12; metres += 2) kit.label(`${metres}`, 13).at(stageX(metres), GROUND_Y + 22, 0);
  }
  const skater = kit.group();
  kit.box("#ff6b6b", 38, 6, 20, skater).position.y = kit.u(6);
  for (const side of [-1, 1]) kit.ball("#1d2440", 4, skater).position.set(kit.u(side * 13), kit.u(2), kit.u(8));
  kit.box("#1c7ed6", 16, 22, 14, skater).position.y = kit.u(22);
  kit.critter("#ffd8a8", 11, skater).position.y = kit.u(42);

  return ({ current: state }: FrameView<SkateState>) => {
    const { height: tall, kicker: angle } = state.tune.values;
    const top = { x: stageX(rampTop(tall)), y: stageY(tall) };
    const foot = { x: stageX(-RUN_UP), y: GROUND_Y };
    ramp.span(top, foot);
    posts.forEach((post, i) => {
      const part = i / 3;
      const point = { x: top.x + (foot.x - top.x) * part, y: top.y + (foot.y - top.y) * part };
      post.span(point, { x: point.x, y: GROUND_Y }, -20);
    });
    height.set(`${tall.toFixed(2)} m`);
    height.at(top.x + 26, top.y - 56, 30);
    if (kicker) {
      const radians = (angle * Math.PI) / 180;
      kicker.span({ x: stageX(0) - 34 * Math.cos(radians), y: GROUND_Y }, { x: stageX(0), y: GROUND_Y - 34 * Math.sin(radians) }, 4);
    }
    const here = skaterAt(state);
    kit.place(skater, stageX(here.x), here.y * -PX_PER_M + GROUND_Y - 4, 10);
    let tilt = 0;
    if (state.phase === "ramp" || state.phase === "ready") tilt = 0.61;
    else if (course.kind === "loop" && (state.phase === "loop" || state.phase === "landed")) tilt = -state.loopAngle;
    else if (state.phase === "air" && state.flight) tilt = Math.atan2(-state.flight.vy, state.flight.vx);
    // A spin trick: one full turn in the air.
    if (course.kind === "spin" && state.phase === "air") tilt -= state.airtime * ((2 * Math.PI) / course.airtime!);
    if (state.phase === "crashed") tilt = 2.2;
    kit.turn(skater, tilt);
  };
}

export const createSkateView = (options: ViewOptions) => createPlaneView<SkateState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
