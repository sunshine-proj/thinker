import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateTemperatureFromKeV } from "../../../physics/nuclear";
import { DT_BARRIER_KEV, DT_ENERGY_PER_KG, HEAT_TARGET_JOULES, TARGET_KEV, furnaceOf, fusionRate } from "./furnace";
import { STAGE_CORE, type FurnaceState } from "./rules";

const { x: X, y: Y } = STAGE_CORE;

function build(kit: Kit, level: number) {
  const entry = furnaceOf(level);
  const { minimum, maximum } = entry.knobs.value;
  const glow = kit.flat(entry.colour, 0.3);
  const halo = kit.place(kit.disc(glow, 100), X, Y, -30);
  const core = entry.kind === "star" || entry.kind === "temperature" ? kit.ball(kit.flat("#6a6f80"), 80) : null;
  if (core) kit.place(core, X, Y, -20);
  const cold = kit.flat("#6a6f80");
  const lit = kit.flat(entry.colour);
  // A thermometer or measure on the left shows the setting itself, never the result.
  kit.place(kit.box("#e9f3ff", 22, 260, 8), 150, Y, 0);
  const level0 = kit.box(kit.flat("#ff6b5a"), 14, 250, 12);
  const nuclei = [kit.ball("#ff6b5a", entry.kind === "barrier" ? 26 : 14), kit.ball("#ff8fb1", entry.kind === "barrier" ? 30 : 14)];
  const pellet = entry.kind === "fuel" ? kit.ball("#b9ff5a", 40) : null;
  const result = kit.label("", 20);
  result.at(X, 410, 90);
  const setting = kit.label("", 18);
  setting.at(150, Y - 156, 30);
  const say = kit.caption(X, 80, 62, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<FurnaceState>) => {
    const value = state.lab.tune.values.value;
    const judged = state.lab.judged?.value === value ? state.lab.judged : null;
    const part = (value - minimum) / (maximum - minimum);
    level0.scale.y = Math.max(0.02, part);
    kit.place(level0, 150, Y + 125 * (1 - Math.max(0.02, part)), 6);
    setting.set(entry.text(value));
    const shine = judged && entry.kind === "star" ? Math.min(1, Math.log10(1 + fusionRate(value * 1e6) * 10) / 3) : 0;
    halo.visible = core !== null && judged !== null;
    halo.scale.setScalar(1 + shine * 0.8);
    if (core) core.material = judged ? lit : cold;
    const wobble = reducedMotion ? 0 : Math.sin(time * (3 + part * 14)) * 5;
    let gap = 120;
    if (entry.kind === "barrier") {
      // Before the throw they wait apart; after it they stop where all their energy has gone into the push apart.
      if (judged) gap = 56 * Math.max(1, DT_BARRIER_KEV / value);
      else gap = 240;
      gap = Math.min(300, gap);
    } else if (entry.kind === "star") {
      gap = 40 + wobble;
    }
    nuclei.forEach((ball, i) => {
      ball.visible = entry.kind !== "fuel";
      const side = i === 0 ? -1 : 1;
      kit.place(ball, X + (side * gap) / 2, Y + (entry.kind === "temperature" ? side * (30 + wobble) : 0), 80);
    });
    if (pellet) {
      pellet.scale.setScalar(Math.cbrt(value / 3));
      kit.place(pellet, X, Y, 20);
    }
    let text = "";
    if (judged) {
      if (entry.kind === "temperature") text = `${((value * 1e6) / calculateTemperatureFromKeV(TARGET_KEV) * TARGET_KEV).toFixed(1)} of ${TARGET_KEV} keV`;
      else if (entry.kind === "fuel") text = `${(((value / 1000) * DT_ENERGY_PER_KG) / HEAT_TARGET_JOULES).toFixed(2)} of 1 TJ`;
    }
    result.set(text);
    say(state.lab.judged?.message ?? entry.goal);
    sparks(state.fx, 90);
  };
}

export const createFurnaceView = (options: ViewOptions) => createPlaneView<FurnaceState>(options, { plane: "wall", theme: "space", build, events: (state) => state.events });
