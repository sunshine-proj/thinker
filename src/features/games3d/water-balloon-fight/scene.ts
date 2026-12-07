import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { GROUND_Y, PX_PER_M, THROW_HEIGHT, fightVerdict, gardenOf, stageX, stageY, surfaceAt, type WaterState } from "./rules";

function build(kit: Kit, level: number) {
  const garden = gardenOf(level);
  kit.ground(GROUND_Y, "#69db7c", 200, -40);
  if (garden.balcony) {
    const { x0, x1, height } = garden.balcony;
    kit.place(kit.box("#e9c46a", (x1 - x0) * PX_PER_M, height * PX_PER_M, 60), stageX((x0 + x1) / 2), stageY(height / 2), -34);
  }
  if (garden.fence) {
    const { x, height } = garden.fence;
    kit.place(kit.box("#8d6e63", 10, height * PX_PER_M, 110), stageX(x), stageY(height / 2), 0);
  }
  const buckets = garden.targets.map((x) => {
    const y = surfaceAt(garden, x);
    const empty = kit.place(kit.can("#f76707", 13, 28, undefined, 17), stageX(x), stageY(y) - 14, 0);
    const full = kit.place(kit.can("#339af0", 13, 28, undefined, 17), stageX(x), stageY(y) - 14, 0);
    const label = kit.label("", 17);
    label.at(stageX(x), stageY(y) - 52, 30);
    return { x, empty, full, label };
  });
  // The thrower.
  kit.place(kit.box("#1c7ed6", 20, 50, 20), stageX(0) - 12, stageY(0.45), 0);
  kit.place(kit.critter("#ffd8a8", 16), stageX(0) - 12, stageY(1.15), 0);
  const aim = kit.arrow("#1d2440", 5);
  const balloon = kit.ball("#4dabf7", 12);
  const trail = kit.dots("#a5d8ff", 3.5, 120);
  const splash = kit.dots("#4dabf7", 6, 12);
  const note = kit.caption(480, 90, 60, 19);
  let since = 0;
  let thrown = -1;

  return ({ current: state, time, reducedMotion }: FrameView<WaterState>) => {
    buckets.forEach((bucket, i) => {
      bucket.empty.visible = !state.splashed[i];
      bucket.full.visible = state.splashed[i]!;
      bucket.label.set(state.splashed[i] ? "✓" : `${bucket.x} m`);
    });
    const { angle, speed } = state.tune.values;
    const radians = (angle * Math.PI) / 180;
    const hand = { x: stageX(0), y: stageY(THROW_HEIGHT) };
    // The arrow points along the throw, longer for a harder one.
    aim.span(hand, { x: hand.x + Math.cos(radians) * speed * 8, y: hand.y - Math.sin(radians) * speed * 8 }, 20);
    balloon.visible = state.balloon !== null;
    if (state.balloon) kit.place(balloon, stageX(state.balloon.x), stageY(state.balloon.y), 10);
    trail.set(state.trail.filter((_, i) => i % 6 === 0).map((point) => ({ x: stageX(point.x), y: stageY(point.y) })));
    if (state.thrown !== thrown || state.balloon) {
      thrown = state.thrown;
      since = time;
    }
    const age = time - since;
    const burst = !state.balloon && state.last && age < 0.7 && !reducedMotion;
    splash.set(
      burst
        ? Array.from({ length: 12 }, (_, i) => ({ x: stageX(state.last!.x) + Math.cos((i / 12) * 2 * Math.PI) * age * 90, y: stageY(state.last!.y) - Math.abs(Math.sin((i / 12) * 2 * Math.PI)) * age * 90 + age * age * 90 }))
        : [],
      () => 1 - age,
      14,
    );
    note(state.thrown > 0 ? fightVerdict(state, level).message : "");
  };
}

export const createFightView = (options: ViewOptions) => createPlaneView<WaterState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
