import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { FLOOR_Y, PX_PER_M, canAdjust, toStage, trackAt, trackLength, type CoasterState } from "./rules";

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

export const createCoasterView = (options: ViewOptions) => createPlaneView<CoasterState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
