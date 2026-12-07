import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { HOLD_BAND, TRIP_POWER, reactorLevelOf, type ReactorState } from "./rules";

const CHART = { left: 90, right: 590, top: 150, bottom: 430 };
const yOf = (power: number) => CHART.bottom - (Math.min(1.3, power) / 1.3) * (CHART.bottom - CHART.top);
const CORE = { x: 780, y: 330 };
const RODS = 5;
/** Seconds of history across the chart. */
const WINDOW = 120;

function build(kit: Kit, level: number) {
  const goal = reactorLevelOf(level);
  // The control room's trend screen.
  kit.place(kit.box(kit.flat("#141b3a"), CHART.right - CHART.left + 20, CHART.bottom - CHART.top + 20, 8), (CHART.left + CHART.right) / 2, (CHART.top + CHART.bottom) / 2, -14);
  const band = yOf(goal.target * (1 - HOLD_BAND)) - yOf(goal.target * (1 + HOLD_BAND));
  kit.place(kit.box(kit.flat("#2bd98a", 0.35), CHART.right - CHART.left, Math.max(6, band), 4), (CHART.left + CHART.right) / 2, yOf(goal.target), -6);
  kit.rod(kit.flat("#ff4d6d"), 3).span({ x: CHART.left, y: yOf(TRIP_POWER) }, { x: CHART.right, y: yOf(TRIP_POWER) });
  kit.label("trip 120 %", 14).at(CHART.left + 50, yOf(TRIP_POWER) - 14, 20);
  kit.label(`target ${(goal.target * 100).toFixed(0)} %`, 15).at(CHART.right - 60, yOf(goal.target) - 18, 40);
  const trend = kit.dots("#ffd23f", 3.5, 121);
  const now = kit.ball("#ffd23f", 9);
  // The core: fuel in a tank of water, with the rods hanging into it.
  kit.place(kit.box(kit.flat("#1d4f7a"), 230, 190, 20), CORE.x, CORE.y, -30);
  const glow = kit.own("#5ab4ff", 0.5);
  kit.place(kit.disc(glow, 70), CORE.x, CORE.y, -14);
  for (let i = 0; i <= RODS; i += 1) kit.place(kit.box("#c98a3c", 16, 170, 16), CORE.x - 95 + i * 38, CORE.y, 0);
  const rods = Array.from({ length: RODS }, (_, i) => ({ x: CORE.x - 76 + i * 38, mesh: kit.box("#aeb7cc", 12, 170, 18) }));
  const power = kit.label("", 26);
  power.at(CORE.x, 122, 30);
  const say = kit.caption(340, 78, 56, 17);

  return ({ current: state, time, reducedMotion }: FrameView<ReactorState>) => {
    const from = Math.max(0, state.time - WINDOW);
    trend.set(state.history.filter((point) => point.t >= from).map((point) => ({ x: CHART.left + ((point.t - from) / WINDOW) * (CHART.right - CHART.left), y: yOf(point.p) })));
    kit.place(now, CHART.left + (Math.min(WINDOW, state.time - from) / WINDOW) * (CHART.right - CHART.left), yOf(state.power), 8);
    // Fully in, a rod reaches the bottom of the core; pulled out, it rises above it.
    const lift = (1 - state.tune.values.rods / 100) * 130;
    for (const rod of rods) kit.place(rod.mesh, rod.x, CORE.y - lift, 8);
    const flicker = reducedMotion ? 0 : Math.sin(time * 9) * 0.03;
    glow.opacity = state.tripped ? 0.05 : Math.min(0.95, 0.12 + state.power * 0.7 + flicker);
    power.set(state.tripped ? "SCRAM!" : `${(state.power * 100).toFixed(1)} %`);
    say(state.tripped ?? goal.goal);
  };
}

export const createReactorView = (options: ViewOptions) => createPlaneView<ReactorState>(options, { plane: "wall", theme: "lab", build, events: (state) => state.events });
