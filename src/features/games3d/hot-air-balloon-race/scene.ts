import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { CEILING, COURSES, VIEW, toStage, viewLeft, type BalloonRaceState } from "./rules";

function buildScene(kit: Kit, level: number) {
  const course = COURSES[level]!;
  kit.ground(VIEW.ground, "#6fae5a");
  const top = CEILING + 25;
  // Every obstacle is drawn exactly where the rules count a crash.
  const obstacles = course.obstacles.map((box) => {
    const high = Math.min(box.top, top);
    const width = (box.x1 - box.x0) * VIEW.perMetreX;
    const height = (high - box.bottom) * VIEW.perMetreY;
    const made = kit.group();
    if (box.kind === "hill") {
      kit.box("#4c8a48", width, height, 90, made);
      kit.box("#e9f3ff", width, 8, 94, made).position.y = kit.u(height / 2 - 4);
    } else {
      kit.box("#6c7686", width, height, 70, made);
      for (let x = 20; x < width; x += 45) kit.ball("#6c7686", 24, made).position.set(kit.u(x - width / 2), kit.u(-height / 2 + 14), 0);
      kit.label("storm", 18, "#ffffff", "rgb(29 36 64 / 80%)", made).sprite.position.set(0, kit.u(-height / 2 + 40), kit.u(60));
    }
    return { made, x: (box.x0 + box.x1) / 2, altitude: (box.bottom + high) / 2 };
  });
  const goal = kit.group();
  if (course.landing) {
    const width = (course.landing[1] - course.landing[0]) * VIEW.perMetreX;
    kit.box("#e03131", width, 8, 90, goal);
    kit.box("#ffffff", width * 0.5, 10, 92, goal);
    kit.box("#e03131", width * 0.2, 12, 94, goal);
    kit.label("land here", 18, "#1d2440", "rgb(255 255 255 / 92%)", goal).sprite.position.set(0, kit.u(26), kit.u(60));
  } else {
    kit.box("#1d2440", 6, 100, 6, goal).position.y = kit.u(50);
    kit.box("#ffd23f", 44, 28, 4, goal).position.set(kit.u(24), kit.u(86), 0);
  }
  const goalX = course.landing ? (course.landing[0] + course.landing[1]) / 2 : course.length;
  // The height limit: aeroplanes fly above it.
  const ceiling = toStage(0, 0, CEILING).y;
  for (let x = 0; x < 960; x += 60) kit.rod("#e03131", 4).span({ x, y: ceiling }, { x: x + 34, y: ceiling });
  kit.label(`${CEILING} m limit`, 17).at(750, ceiling + 22, 20);
  const trees = Array.from({ length: 8 }, (_, i) => ({ tree: kit.tree(0, VIEW.ground, 46 + (i % 3) * 14, -70), offset: i * 150 }));
  const balloon = kit.group();
  const envelope = kit.ball("#ff6b6b", 38, balloon);
  envelope.scale.y = 1.2;
  envelope.position.y = kit.u(66);
  const band = kit.ring("#ffd43b", 38, 6, balloon);
  band.position.y = kit.u(66);
  band.rotation.x = Math.PI / 2;
  kit.box("#8b5a2b", 24, 18, 24, balloon).position.y = kit.u(9);
  for (const side of [-1, 1]) kit.box("#5c3a1e", 2, 26, 2, balloon).position.set(kit.u(side * 10), kit.u(28), 0);
  const flame = kit.cone(kit.flat("#ff922b"), 8, 22, balloon);
  flame.position.y = kit.u(30);
  const vent = kit.label("vent open", 16, "#1d2440", "rgb(255 255 255 / 92%)", balloon);
  vent.sprite.position.set(0, kit.u(124), kit.u(20));

  return ({ current: state, time, reducedMotion }: { current: BalloonRaceState; time: number; reducedMotion: boolean }) => {
    const left = viewLeft(state.x);
    for (const { made, x, altitude } of obstacles) {
      const spot = toStage(left, x, altitude);
      kit.place(made, spot.x, spot.y);
    }
    const flag = toStage(left, goalX, 0);
    kit.place(goal, flag.x, flag.y, 25);
    for (const { tree, offset } of trees) tree.position.copy(kit.pos(((offset - left * 0.8) % 1200 + 1200) % 1200 - 120, VIEW.ground, -70));
    const spot = toStage(left, state.x, state.altitude);
    kit.place(balloon, spot.x, spot.y, 30);
    flame.visible = state.burning;
    flame.scale.y = reducedMotion ? 1 : 0.8 + 0.3 * Math.sin(time * 30);
    vent.sprite.visible = state.venting;
  };
}

export const createRaceView = (options: ViewOptions) => createPlaneView<BalloonRaceState>(options, { plane: "wall", theme: "day", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
