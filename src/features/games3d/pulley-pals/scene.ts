import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { JOBS, MAX_SEGMENTS, type PulleyState } from "./rules";

const FLOOR_Y = 470;
const PX_PER_M = 60;
const RIG_X = 600;
const CEILING = 70;

function makeCrate(kit: Kit, size: number) {
  const crate = kit.group();
  kit.box("#d99a4e", size, size, size, crate);
  for (const side of [-1, 1]) {
    kit.box("#8b5a2b", size + 3, 6, size + 3, crate).position.y = kit.u(side * (size / 2 - 4));
    kit.box("#8b5a2b", 6, size + 3, size + 3, crate).position.x = kit.u(side * (size / 2 - 4));
  }
  return crate;
}

function build(kit: Kit, level: number) {
  const job = JOBS[level]!;
  kit.ground(FLOOR_Y, "#8a7560", 220);
  for (const x of [100, 860]) {
    kit.rod("#1d2440", 2).span({ x, y: -60 }, { x, y: 60 }, -60);
    kit.place(kit.cone("#ffb02e", 26, 26), x, 70, -60);
    kit.place(kit.ball(kit.flat("#fff2b3"), 10), x, 86, -60);
  }
  for (const height of new Set(job.crates.map((crate) => crate.height))) {
    const y = FLOOR_Y - height * PX_PER_M;
    kit.place(kit.box("#8b5a2b", 240, 10, 90), 815, y + 5, -10);
    kit.label(`${height} m shelf`, 18).at(900, y + 24, 50);
  }
  kit.place(kit.box("#4a5578", 160, 16, 60), RIG_X, CEILING - 12);

  const shelved = job.crates.map((crate, index) => {
    const made = makeCrate(kit, 44);
    kit.place(made, 722 + (index % 4) * 54, FLOOR_Y - crate.height * PX_PER_M - 22, -10);
    return made;
  });
  const waiting = job.crates.map(() => makeCrate(kit, 38));
  const load = makeCrate(kit, 60);
  const loadLabel = kit.label("", 22);

  const strands = Array.from({ length: MAX_SEGMENTS }, () => kit.rod("#e8c48a", 3.5));
  const wheel = () => {
    const made = kit.group();
    kit.ring("#ffb347", 10, 3.5, made);
    kit.disc("#4a5578", 6, made);
    return made;
  };
  const upper = Array.from({ length: Math.ceil(MAX_SEGMENTS / 2) }, wheel);
  const lower = wheel();
  // The free end runs over the ceiling to Pip.
  const along = kit.rod("#e8c48a", 3.5);
  const down = kit.rod("#e8c48a", 3.5);
  const pip = kit.group();
  kit.can("#2d6a9f", 22, 52, pip).position.y = kit.u(26);
  kit.critter("#ffcf99", 28, pip).position.y = kit.u(76);
  kit.cone("#e2463b", 22, 24, pip).position.y = kit.u(112);
  const sweat = kit.label("", 22, "#ffffff", "#c2410c");
  const sparkles = kit.bits();
  let pulledBefore = 0;

  return ({ current: state, time, reducedMotion }: { current: PulleyState; time: number; reducedMotion: boolean }) => {
    const crate = job.crates[state.crate];
    shelved.forEach((made, index) => (made.visible = index < state.crate));
    waiting.forEach((made, index) => {
      made.visible = index > state.crate;
      if (made.visible) kit.place(made, 400 + (index - state.crate - 1) * 46, FLOOR_Y - 19, -50);
    });
    const crateTop = FLOOR_Y - state.lift * PX_PER_M - 60;
    const n = state.segments;
    const spacing = 18;
    const left = RIG_X - ((n - 1) * spacing) / 2;
    load.visible = lower.visible = loadLabel.sprite.visible = crate !== undefined;
    strands.forEach((strand, i) => {
      strand.mesh.visible = crate !== undefined && i < n;
      if (strand.mesh.visible) strand.span({ x: left + i * spacing, y: CEILING }, { x: left + i * spacing, y: crateTop - 10 }, 8);
    });
    upper.forEach((made, i) => {
      made.visible = crate !== undefined && i < Math.ceil(n / 2);
      if (made.visible) kit.place(made, left + i * spacing * 2 + spacing / 2, CEILING + 6, 12);
    });
    if (crate) {
      kit.place(load, RIG_X, crateTop + 30);
      kit.place(lower, RIG_X, crateTop - 8, 12);
      lower.visible = n > 1;
      loadLabel.set(`${crate.mass} kg`);
      loadLabel.at(RIG_X, crateTop + 30, 48);
    }
    const bob = state.ropePulled > pulledBefore && !reducedMotion ? Math.sin(time * 10) * 5 : 0;
    pulledBefore = state.ropePulled;
    kit.place(pip, 250, FLOOR_Y - 6 + bob, 20);
    along.span({ x: left - 9, y: CEILING }, { x: 286, y: CEILING }, 8);
    down.span({ x: 286, y: CEILING }, { x: 282, y: FLOOR_Y - 60 + bob }, 8, 30);
    sweat.set(state.straining ? "Too heavy!" : "");
    sweat.at(250, FLOOR_Y - 150, 40);
    sparkles(state.sparkles, 40);
  };
}

export const createPulleyView = (options: ViewOptions) => createPlaneView<PulleyState>(options, { plane: "wall", theme: "lab", build, events: (state) => state.events });
