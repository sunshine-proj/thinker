import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { elementSymbol } from "../../../physics/nuclear";
import { bindingPerNucleonAt, chartName, splitEnergy, type ChartCase, type Walk } from "./chart";
import { BINS, DECAY_TILES, MOST_NEUTRONS, MOST_PROTONS, NUCLEUS, UNDO, chartOf, cluster, puzzleOf, whereNow, type IsotopeState } from "./rules";

const PROTON = "#ff6b5a";
const NEUTRON = "#aeb7cc";

/** Up to `most` particles drawn as the rules place them. */
function nucleus(kit: Kit, most: number) {
  const balls = Array.from({ length: most }, () => kit.ball(PROTON, NUCLEUS.ball));
  return (protons: number, neutrons: number, dx = 0, scale = 1) => {
    const spots = cluster(protons, neutrons);
    balls.forEach((ball, i) => {
      const spot = spots[i];
      ball.visible = !!spot;
      if (!spot) return;
      ball.material = kit.paint(spot.proton ? PROTON : NEUTRON);
      ball.scale.setScalar(scale);
      kit.place(ball, NUCLEUS.x + dx + (spot.x - NUCLEUS.x) * scale, NUCLEUS.y + (spot.y - NUCLEUS.y) * scale, (i % 3) * 8);
    });
  };
}

function buildPuzzle(kit: Kit, level: number) {
  const puzzle = puzzleOf(level);
  for (const [spot, colour, name] of [[BINS.proton, PROTON, "+ proton"], [BINS.neutron, NEUTRON, "+ neutron"]] as const) {
    kit.place(kit.disc(kit.flat(colour, 0.25), BINS.radius), spot.x, spot.y, -10);
    for (let i = 0; i < 6; i += 1) kit.place(kit.ball(colour, NUCLEUS.ball), spot.x + ((i % 3) - 1) * 26, spot.y + (i < 3 ? -12 : 12), 4);
    kit.label(name, 18).at(spot.x, spot.y + 84, 20);
  }
  const show = nucleus(kit, MOST_PROTONS + MOST_NEUTRONS);
  const name = kit.label("", 24);
  name.at(NUCLEUS.x, 410, 60);
  const say = kit.caption(NUCLEUS.x, 78, 60, 17);
  const sparks = kit.bits();
  return ({ current: state, time, reducedMotion }: FrameView<IsotopeState>) => {
    const shake = !reducedMotion && state.last !== null && state.last !== "stable" ? Math.sin(time * 40) * 4 : 0;
    show(state.protons, state.neutrons, shake);
    name.set(`${elementSymbol(state.protons)}-${state.protons + state.neutrons}${state.matched ? " · stable ✓" : state.last && state.last !== "stable" ? " · pop!" : ""}`);
    say(puzzle.goal);
    sparks(state.fx, 60);
  };
}

function buildWalk(kit: Kit, walk: Walk) {
  // A corner of the chart of nuclides: protons upwards, neutrons to the right.
  const neutronsOf = (n: { protons: number; mass: number }) => n.mass - n.protons;
  const span = Math.max(neutronsOf(walk.from), neutronsOf(walk.to)) - Math.min(neutronsOf(walk.from), neutronsOf(walk.to));
  const cell = span > 4 ? 18 : 60;
  const middle = { protons: (walk.from.protons + walk.to.protons) / 2, neutrons: (neutronsOf(walk.from) + neutronsOf(walk.to)) / 2 };
  const spot = (n: { protons: number; mass: number }) => ({ x: 480 + (neutronsOf(n) - middle.neutrons) * cell, y: 230 - (n.protons - middle.protons) * cell });
  const mark = (n: { protons: number; mass: number }, colour: string) => {
    const at = spot(n);
    kit.place(kit.ring(kit.flat(colour), 16, 4), at.x, at.y, 6);
    kit.label(chartName(n.protons, n.mass), 16).at(at.x + 52, at.y, 30);
  };
  mark(walk.from, "#5ab4ff");
  mark(walk.to, "#2bd98a");
  kit.label("more protons ↑", 15).at(130, 170, 20);
  kit.label("more neutrons →", 15).at(130, 200, 20);
  const trail = kit.dots("#ffd23f", 6, 30);
  const here = kit.ball("#ffd23f", 11);
  for (const tile of DECAY_TILES) {
    kit.place(kit.box(kit.flat("#3a4478"), 180, 54, 10), tile.x, tile.y, 0);
    kit.label(tile.label, 18).at(tile.x, tile.y, 20);
  }
  kit.place(kit.box(kit.flat("#5a3a58"), 110, 54, 10), UNDO.x, UNDO.y, 0);
  kit.label("undo", 18).at(UNDO.x, UNDO.y, 20);
  const say = kit.caption(480, 74, 66, 17);
  return ({ current: state }: FrameView<IsotopeState>) => {
    const steps = state.walk!.steps;
    trail.set(steps.map((_, i) => spot(whereNow(walk.from, steps.slice(0, i + 1)))), undefined, 8);
    const at = spot(whereNow(walk.from, steps));
    kit.place(here, at.x, at.y, 14);
    say(state.walk!.message ?? walk.goal);
  };
}

function buildCase(kit: Kit, entry: ChartCase) {
  const text = kit.label("", 22);
  const say = kit.caption(480, 74, 66, 17);
  if (entry.kind === "peak") {
    const xOf = (mass: number) => 200 + (mass / 250) * 600;
    const yOf = (value: number) => 420 - ((value - 5) / 4) * 260;
    kit.dots("#9aa9c9", 3, 250).set(Array.from({ length: 243 }, (_, i) => ({ x: xOf(i + 8), y: Math.min(420, yOf(bindingPerNucleonAt(i + 8))) })));
    kit.label("held tighter ↑", 15).at(150, 200, 20);
    kit.label("heavier →", 15).at(740, 445, 20);
    const knot = kit.ball("#ffd23f", 11);
    const stem = kit.rod("#ffd23f", 3);
    return ({ current: state }: FrameView<IsotopeState>) => {
      const mass = state.lab!.tune.values.value;
      const y = Math.min(420, yOf(bindingPerNucleonAt(mass)));
      kit.place(knot, xOf(mass), y, 10);
      stem.span({ x: xOf(mass), y: 430 }, { x: xOf(mass), y }, 6);
      text.set(entry.text(mass));
      text.at(480, 140, 30);
      say(state.lab!.judged?.message ?? entry.goal);
    };
  }
  if (entry.kind === "split") {
    const pieces = [kit.ball("#3ed6a5", 100), kit.ball("#5cc461", 100)];
    return ({ current: state }: FrameView<IsotopeState>) => {
      const mass = state.lab!.tune.values.value;
      const judged = state.lab!.judged?.value === mass;
      [mass, 236 - mass].forEach((size, i) => {
        const radius = Math.cbrt(size / 236);
        pieces[i]!.scale.setScalar(radius);
        kit.place(pieces[i]!, 480 + (i ? 1 : -1) * (judged ? 170 : 100 * radius), 270, 0);
      });
      text.set(judged ? `${entry.text(mass)} · ${splitEnergy(mass).toFixed(0)} MeV` : entry.text(mass));
      text.at(480, 410, 80);
      say(state.lab!.judged?.message ?? entry.goal);
    };
  }
  const show = nucleus(kit, 72);
  return ({ current: state }: FrameView<IsotopeState>) => {
    const neutrons = state.lab!.tune.values.value;
    show(27, neutrons, 0, 0.75);
    text.set(entry.text(neutrons));
    text.at(480, 420, 80);
    say(state.lab!.judged?.message ?? entry.goal);
  };
}

export const createIsotopeView = (options: ViewOptions) =>
  createPlaneView<IsotopeState>(options, {
    plane: "wall",
    theme: "night",
    build: (kit, level) => {
      const chart = chartOf(level);
      return chart?.kind === "tune" ? buildCase(kit, chart.case) : chart ? buildWalk(kit, chart.walk) : buildPuzzle(kit, level);
    },
    events: (state) => state.events,
  });
