import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { GATE_RADIUS, HEIGHT, PX_PER_M, WIDTH, rinkOf, toStage, type HockeyState } from "./rules";

const R = GATE_RADIUS * PX_PER_M;

function build(kit: Kit, level: number) {
  const rink = rinkOf(level);
  kit.field("#18204a");
  // The walls round the rink.
  const corners = [toStage(0, 0), toStage(WIDTH, 0), toStage(WIDTH, HEIGHT), toStage(0, HEIGHT)];
  corners.forEach((corner, i) => kit.rod("#91a7ff", 10).span(corner, corners[(i + 1) % 4]!, 6));
  // A mark every two metres, so distances and speeds can be judged.
  const marks = [];
  for (let x = 2; x < WIDTH; x += 2) for (let y = 2; y < HEIGHT; y += 2) marks.push(toStage(x, y));
  kit.dots("#3b478a", 3, marks.length).set(marks, undefined, 1);

  const goal = toStage(rink.goalAt.x, rink.goalAt.y);
  kit.place(kit.ring(kit.flat("#ff8787"), R, 4), goal.x, goal.y, 4);
  kit.label("GOAL", 20, "#c92a2a").at(goal.x, goal.y - R - 14, 12);
  const gates = rink.gates.map((gate, i) => {
    const at = toStage(gate.x, gate.y);
    const ring = kit.place(kit.ring(kit.flat("#ffd23f"), R, 2.5), at.x, at.y, 3);
    const gem = kit.ball("#ffd23f", 11);
    kit.place(gem, at.x, at.y, 18);
    kit.label(String(i + 1), 20, "#ffffff", "rgb(95 61 196 / 92%)").at(at.x + 20, at.y - 24, 20);
    return { ring, gem };
  });

  const puckRadius = Math.max(14, 0.35 * PX_PER_M * Math.sqrt(rink.massKg / 2));
  const puck = kit.group();
  kit.can("#74c0fc", puckRadius, 16, puck);
  kit.can("#e7f5ff", puckRadius * 0.55, 20, puck);
  kit.label(`${rink.massKg} kg`, 16, "#1d2440", "rgb(255 255 255 / 85%)", puck).sprite.position.y = kit.u(38);
  const speed = kit.arrow("#51cf66", 5);
  const flame = kit.arrow("#ff922b", 7);
  const trail = kit.dots("#7c8bd9", 3, 121);

  let sled: ReturnType<Kit["group"]> | null = null;
  if (rink.sled) {
    const dock = toStage(rink.sled.dockAt, (rink.start ?? { y: 6 }).y);
    kit.place(kit.ring(kit.flat("#63e6be"), R * 0.8, 4), dock.x, dock.y, 4);
    kit.label(`DOCK ≤ ${rink.sled.maxSpeed} m/s`, 18).at(dock.x, dock.y - R - 10, 12);
    sled = kit.group();
    kit.box("#c98a3c", 40, 30, 18, sled);
    kit.label(`${rink.sled.massKg} kg sled`, 16, "#1d2440", "rgb(255 255 255 / 85%)", sled).sprite.position.y = kit.u(34);
  }

  return ({ current: state, time }: { current: HockeyState; time: number }) => {
    const at = toStage(state.x, state.y);
    kit.place(puck, at.x, at.y, 12);
    speed.span(at, toStage(state.x + state.vx * 1.2, state.y + state.vy * 1.2), 34);
    const firing = state.flame !== null && state.time - state.flame.at < 0.25 ? state.flame : null;
    flame.object.visible = firing !== null;
    // The jet leaves opposite to the push it gives.
    if (firing) flame.span(toStage(state.x - firing.dx * 0.45, state.y - firing.dy * 0.45), toStage(state.x - firing.dx * 1.4, state.y - firing.dy * 1.4), 14);
    trail.set(state.trail.map((point) => toStage(point.x, point.y)), undefined, 3);
    gates.forEach((gate, i) => {
      const done = i < state.next;
      gate.ring.material = kit.flat(done ? "#51cf66" : "#ffd23f");
      gate.gem.visible = !done;
      gate.gem.scale.setScalar(i === state.next ? 1 + 0.2 * Math.sin(time * 5) : 1);
    });
    if (sled && state.sled) {
      const where = toStage(state.sled.x, state.sled.y);
      kit.place(sled, where.x, where.y, 10);
    }
  };
}

export const createRinkView = (options: ViewOptions) => createPlaneView<HockeyState>(options, { plane: "floor", theme: "space", build, events: (state) => state.events });
