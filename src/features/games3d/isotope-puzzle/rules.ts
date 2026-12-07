import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { classifyLightNucleus, elementSymbol, type NucleusVerdict } from "../../../physics/nuclear";
import { CHART_LEVELS, afterDecay, chartName, decaysFor, type ChartLevel, type Decay, type Numbers } from "./chart";

/**
 * Isotope Puzzle (ROADMAP task 313). Tap protons and neutrons into the nucleus and test it: the right mix holds
 * together, a wrong one pops (src/physics/nuclear/stability.ts). The last levels are on the chart of nuclides.
 */
export const POPS_ALLOWED = 4;

export interface Order { readonly label: string; readonly protons?: number; readonly massNumber?: number }
export interface Puzzle { readonly title: string; readonly goal: string; readonly orders: readonly Order[] }

const o = (label: string, protons?: number, massNumber?: number): Order => ({ label, protons, massNumber });

export const PUZZLES: readonly Puzzle[] = Object.freeze<Puzzle[]>([
  { title: "First nuclei", goal: "Build helium-4 (2 protons, 2 neutrons), then carbon-12.", orders: [o("helium-4", 2, 4), o("carbon-12", 6, 12)] },
  { title: "Find the balance", goal: "Build any stable oxygen (8 protons), then any stable neon (10 protons). How many neutrons do they like?", orders: [o("a stable oxygen", 8), o("a stable neon", 10)] },
  { title: "Extra neutrons", goal: "Build a stable nucleus with exactly 13 particles, then the heaviest stable nitrogen.", orders: [o("a stable nucleus with 13 particles", undefined, 13), o("nitrogen-15", 7, 15)] },
  { title: "Lithium twins", goal: "Lithium (3 protons) comes in two stable kinds. Build lithium-6, then lithium-7.", orders: [o("lithium-6", 3, 6), o("lithium-7", 3, 7)] },
  { title: "Tiny nuclei", goal: "Build heavy hydrogen (deuterium, 1 proton and 1 neutron), then helium-3.", orders: [o("deuterium", 1, 2), o("helium-3", 2, 3)] },
  { title: "Odd ones", goal: "Build beryllium-9, then any stable boron (5 protons).", orders: [o("beryllium-9", 4, 9), o("a stable boron", 5)] },
  { title: "Seventeen", goal: "A stable nucleus with 17 particles, then any stable fluorine (9 protons).", orders: [o("a stable nucleus with 17 particles", undefined, 17), o("a stable fluorine", 9)] },
  { title: "Neon family", goal: "Neon has three stable kinds. Build neon-21, then neon-22.", orders: [o("neon-21", 10, 21), o("neon-22", 10, 22)] },
  { title: "Bigger nuclei", goal: "Build sodium-23, then any stable magnesium (12 protons).", orders: [o("sodium-23", 11, 23), o("a stable magnesium", 12)] },
  { title: "Grand puzzle", goal: "Four orders: carbon-13, nitrogen-14, oxygen-18 and magnesium-26.", orders: [o("carbon-13", 6, 13), o("nitrogen-14", 7, 14), o("oxygen-18", 8, 18), o("magnesium-26", 12, 26)] },
]);

export const matches = (order: Order, protons: number, neutrons: number) =>
  (order.protons === undefined || order.protons === protons) && (order.massNumber === undefined || order.massNumber === protons + neutrons);

export const MOST_PROTONS = 12;
export const MOST_NEUTRONS = 14;
export const NUCLEUS = Object.freeze({ x: 480, y: 270, ball: 19 });
export const BINS = Object.freeze({ proton: { x: 180, y: 290 }, neutron: { x: 780, y: 290 }, radius: 62 });
export const DECAY_TILES: readonly { readonly decay: Decay; readonly action: string; readonly label: string; readonly x: number; readonly y: number }[] = Object.freeze([
  { decay: "alpha", action: "removeP", label: "α  alpha", x: 250, y: 390 },
  { decay: "beta-minus", action: "addP", label: "β⁻  beta minus", x: 450, y: 390 },
  { decay: "beta-plus", action: "removeN", label: "β⁺  beta plus", x: 650, y: 390 },
]);
export const UNDO = Object.freeze({ x: 830, y: 390 });
const MOST_STEPS = 24;

/** Which particles are protons, mixed evenly, and where each sits: a spiral, so the nucleus grows as a round cluster. */
export function cluster(protons: number, neutrons: number): { readonly x: number; readonly y: number; readonly proton: boolean }[] {
  const spots: { x: number; y: number; proton: boolean }[] = [];
  for (let p = 0, n = 0; p + n < protons + neutrons; ) {
    const proton = n >= neutrons || (p < protons && p * neutrons <= n * protons);
    const i = p + n;
    const radius = NUCLEUS.ball * 0.95 * Math.sqrt(i);
    spots.push({ x: NUCLEUS.x + Math.cos(i * 2.4) * radius, y: NUCLEUS.y + Math.sin(i * 2.4) * radius, proton });
    if (proton) p += 1;
    else n += 1;
  }
  return spots;
}

export interface WalkState {
  readonly steps: readonly Decay[];
  readonly tries: number;
  readonly right: boolean;
  readonly message: string | null;
  readonly testing: boolean;
}

export interface IsotopeState {
  readonly protons: number;
  readonly neutrons: number;
  readonly done: number;
  readonly pops: number;
  readonly last: NucleusVerdict | null;
  readonly matched: boolean;
  readonly testing: boolean;
  readonly walk: WalkState | null;
  readonly lab: CaseState | null;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const puzzleOf = (level: number): Puzzle => PUZZLES[Math.min(PUZZLES.length - 1, Math.max(0, level))] as Puzzle;
export const chartOf = (level: number): ChartLevel | null => CHART_LEVELS[level - PUZZLES.length] ?? null;
export const whereNow = (from: Numbers, steps: readonly Decay[]): Numbers => steps.reduce(afterDecay, from);

const DECAY_WORDS: Readonly<Record<NucleusVerdict, string>> = Object.freeze({
  stable: "is stable",
  "beta-minus": "has too many neutrons: one turns into a proton (β⁻ decay)",
  "beta-plus": "has too many protons: one turns into a neutron (β⁺ decay)",
  "falls-apart": "falls apart at once: no nucleus with that many particles holds together",
});

const tapped = (input: ArcadeInput, spot: { readonly x: number; readonly y: number }, w: number, h: number) =>
  input.pressed.has(POINTER_DOWN) && !!input.pointer && Math.abs(input.pointer.x - spot.x) <= w && Math.abs(input.pointer.y - spot.y) <= h;

function stepWalk(state: IsotopeState, input: ArcadeInput, level: number): IsotopeState {
  const found = chartOf(level);
  if (found?.kind !== "walk") return state;
  const { walk } = found;
  const before = state.walk!;
  const testing = input.pressed.has("test") || input.held.has("test");
  if (before.right || before.tries >= CASE_TRIES) return state;
  let { steps, tries, message } = before;
  let right = false;
  let { events } = state;
  const tile = DECAY_TILES.find((entry) => input.pressed.has(entry.action) || tapped(input, entry, 90, 30));
  if (tile && steps.length < MOST_STEPS) {
    steps = [...steps, tile.decay];
    message = null;
    events = addSound(events, "pop");
  }
  if (steps.length && (input.pressed.has("undo") || tapped(input, UNDO, 60, 30))) {
    steps = steps.slice(0, -1);
    message = null;
    events = addSound(events, "tap");
  }
  if (testing && !before.testing) {
    const at = whereNow(walk.from, steps);
    tries += 1;
    right = at.protons === walk.to.protons && at.mass === walk.to.mass;
    message = right
      ? `${chartName(walk.to.protons, walk.to.mass)} reached with ${steps.filter((s) => s === "alpha").length} alpha and ${steps.filter((s) => s === "beta-minus").length} beta-minus decays.`
      : at.mass !== walk.to.mass
        ? `You are at ${chartName(at.protons, at.mass)}. Only alpha decays change the mass number, by 4 each.`
        : `You are at ${chartName(at.protons, at.mass)}, ${at.protons < walk.to.protons ? "short of" : "past"} ${walk.to.protons} protons. A beta-minus adds one.`;
    events = addSound(events, right ? "win" : "lose");
  }
  return { ...state, walk: { steps, tries, right, message, testing }, events };
}

function stepBuild(state: IsotopeState, input: ArcadeInput, dt: number, level: number): IsotopeState {
  const puzzle = puzzleOf(level);
  const testing = input.pressed.has("test") || input.held.has("test");
  let { protons, neutrons, done, pops, last, matched, events, fx } = state;
  if (done >= puzzle.orders.length || pops >= POPS_ALLOWED) return { ...state, testing, fx: stepParticles(fx, dt, 0, 1) };
  const had = [protons, neutrons];
  if (input.pressed.has("addP") || tapped(input, BINS.proton, BINS.radius, BINS.radius)) protons = Math.min(MOST_PROTONS, protons + 1);
  if (input.pressed.has("addN") || tapped(input, BINS.neutron, BINS.radius, BINS.radius)) neutrons = Math.min(MOST_NEUTRONS, neutrons + 1);
  if (input.pressed.has("removeP")) protons = Math.max(1, protons - 1);
  if (input.pressed.has("removeN")) neutrons = Math.max(0, neutrons - 1);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    // Tapping a particle in the nucleus takes one of its kind out. The last drawn lies on top.
    const hit = cluster(state.protons, state.neutrons).reverse().find((spot) => Math.hypot(pointer.x - spot.x, pointer.y - spot.y) <= NUCLEUS.ball);
    if (hit?.proton) protons = Math.max(1, protons - 1);
    else if (hit) neutrons = Math.max(0, neutrons - 1);
  }
  if (protons !== had[0] || neutrons !== had[1]) {
    last = null;
    matched = false;
    events = addSound(events, "tap");
  }
  if (testing && !state.testing) {
    last = classifyLightNucleus(protons, neutrons);
    matched = last === "stable" && matches(puzzle.orders[done]!, protons, neutrons);
    if (matched) done += 1;
    if (last !== "stable") pops += 1;
    events = addSound(events, matched ? "catch" : last === "stable" ? "tap" : "lose");
    fx = emitParticles(fx, { x: NUCLEUS.x, y: NUCLEUS.y, count: matched || last !== "stable" ? 18 : 4, speed: last === "stable" ? 120 : 240, spread: Math.PI * 2, life: 0.8, size: 6, colours: matched ? ["#2bd98a", "#ffffff"] : ["#ff6b5a", "#ffd23f"], shape: "dot" }, createRandom((done + pops + 1) * 7919 + level));
  }
  return { ...state, protons, neutrons, done, pops, last, matched, testing, fx: stepParticles(fx, dt, 0, 1), events };
}

function verdict(state: IsotopeState, level: number) {
  const chart = chartOf(level);
  if (chart?.kind === "tune") return caseVerdict(chart.case, state.lab!);
  if (chart) {
    const walk = state.walk!;
    if (walk.right) return { status: "won" as const, message: walk.message! };
    if (walk.tries >= CASE_TRIES) return { status: "lost" as const, message: `Out of tries. ${walk.message ?? ""}`.trim() };
    return { status: "playing" as const, message: walk.message ?? chart.walk.goal };
  }
  const puzzle = puzzleOf(level);
  if (state.done >= puzzle.orders.length) return { status: "won" as const, message: `Every nucleus built, with ${state.pops} pop${state.pops === 1 ? "" : "s"}!` };
  if (state.pops >= POPS_ALLOWED) return { status: "lost" as const, message: "Too many pops! Look at the stable nuclei you know: light ones have about as many neutrons as protons." };
  const order = puzzle.orders[state.done]!;
  const name = `${elementSymbol(state.protons)}-${state.protons + state.neutrons}`;
  if (state.last === null) return { status: "playing" as const, message: `Build ${order.label}.` };
  if (state.last === "stable") return { status: "playing" as const, message: state.matched ? `Yes, ${name} is stable! Next: build ${order.label}.` : `${name} is stable, but it is not ${order.label}.` };
  return { status: "playing" as const, message: `Pop! ${name} ${DECAY_WORDS[state.last]}.` };
}

export const isotopePuzzle: ArcadeRules<IsotopeState> = {
  id: "isotope-puzzle",
  title: "Isotope Puzzle",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Tap the red bin for a proton and the grey bin for a neutron; tap a particle in the nucleus to take it out. Then press Test it! Keys: Up and Down protons, Right and Left neutrons, Space or Enter tests. On the chart levels tap a decay (keys: Down alpha, Up beta minus, Left beta plus, Backspace undoes) or drag, then test.",
  levels: [
    ...PUZZLES.map((puzzle, index) => ({ id: `puzzle-${index + 1}`, title: puzzle.title, goal: puzzle.goal })),
    ...CHART_LEVELS.map((entry) => {
      const found = entry.kind === "tune" ? entry.case : entry.walk;
      return { id: found.id, title: found.title, goal: found.goal };
    }),
  ],
  actions: [
    { id: "addP", label: "+ proton", keys: ["ArrowUp"] },
    { id: "removeP", label: "− proton", keys: ["ArrowDown"] },
    { id: "addN", label: "+ neutron", keys: ["ArrowRight"] },
    { id: "removeN", label: "− neutron", keys: ["ArrowLeft"] },
    { id: "undo", label: "Undo", keys: ["Backspace", "Delete"] },
    { id: "test", label: "Test it!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create(level) {
    const chart = chartOf(level);
    return {
      protons: 1, neutrons: 0, done: 0, pops: 0, last: null, matched: false, testing: false,
      walk: chart?.kind === "walk" ? { steps: [], tries: 0, right: false, message: null, testing: false } : null,
      lab: chart?.kind === "tune" ? createCase(chart.case) : null,
      fx: [], events: [],
    };
  },
  step(state, input, dt, level) {
    const chart = chartOf(level);
    if (chart?.kind === "tune") {
      const { next, tested } = stepCase(chart.case, state.lab!, input, dt, "test");
      return { ...state, lab: next, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "lose") : state.events };
    }
    return chart ? stepWalk(state, input, level) : stepBuild(state, input, dt, level);
  },
  verdict,
  stars: (state) => {
    if (state.lab) return caseStars(state.lab);
    if (state.walk) return state.walk.tries <= 1 ? 3 : state.walk.tries <= 2 ? 2 : 1;
    return state.pops === 0 ? 3 : state.pops <= 1 ? 2 : 1;
  },
  hud: (state) => {
    const used = state.lab?.shots ?? state.walk?.tries;
    return used === undefined ? { lives: POPS_ALLOWED - state.pops, maxLives: POPS_ALLOWED } : { lives: CASE_TRIES - used, maxLives: CASE_TRIES };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const chart = chartOf(level);
    if (chart?.kind === "tune") return `${chart.case.goal} Set to ${chart.case.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    if (chart) {
      const at = whereNow(chart.walk.from, state.walk!.steps);
      return `${chart.walk.goal} Now at ${chartName(at.protons, at.mass)}, ${at.protons} protons and ${at.mass} particles, after ${state.walk!.steps.length} decays.`;
    }
    return `A nucleus of ${state.protons} protons and ${state.neutrons} neutrons: ${elementSymbol(state.protons)}-${state.protons + state.neutrons}. Wanted: ${puzzleOf(level).orders[Math.min(state.done, puzzleOf(level).orders.length - 1)]!.label}. ${state.pops} pops so far.`;
  },
  science: {
    idea: "A nucleus is made of protons, which repel each other, and neutrons, which have no charge. The strong force glues them together at very short range, so a nucleus needs the right mix. Too many neutrons and one turns into a proton (β⁻); too many protons and the opposite (β⁺). Very heavy nuclei throw out alpha particles or split.",
    formula: "A = Z + N.  α: (Z, A) → (Z−2, A−4).  β⁻: Z+1.  β⁺: Z−1.  Energy released = gain in binding energy.",
    explain: (state, level) => {
      const chart = chartOf(level);
      if (chart?.kind === "tune") return chart.case.explain(state.lab!.tune.values.value);
      if (chart) {
        const at = whereNow(chart.walk.from, state.walk!.steps);
        const need = decaysFor(chart.walk);
        return [
          { label: "Now at", value: `Z = ${at.protons}, A = ${at.mass}` },
          { label: "Wanted", value: `Z = ${chart.walk.to.protons}, A = ${chart.walk.to.mass}` },
          { label: "Mass number to lose", value: `${chart.walk.from.mass - chart.walk.to.mass} = 4 × ${need.alphas}` },
        ];
      }
      return [
        { label: "Nucleus", value: `${elementSymbol(state.protons)}-${state.protons + state.neutrons}` },
        { label: "Protons / neutrons", value: `${state.protons} / ${state.neutrons}` },
      ];
    },
    assumptions: "Measured data for every stable nucleus up to magnesium, with simple decay labels for the unstable ones (some really emit a proton or neutron). The chart levels use measured nuclides for the decays and the liquid-drop formula for binding energies, which ignores shell effects: real uranium usually splits unevenly.",
  },
};
