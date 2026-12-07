import { createRandom, emitParticles, stepParticles, type Particle as Spark } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import { CASE_TRIES, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { ATOMIC_MASS_UNIT_MEV } from "../../../physics/core";
import { calculateQValueMeV, calculateTotalMassU, findReaction, type NuclearReaction, type Particle } from "../../../physics/nuclear";
import { ENERGY_CASES, type EnergyCase } from "./cases";

/**
 * Mass Magic Market (ROADMAP task 208). Put nuclei on the "before" pan of a magic scale and zap them: they fuse or
 * split, and the products land on the "after" pan. Weighed with their measured masses
 * (src/physics/nuclear/reactions.ts), the products of fusing light nuclei or splitting uranium are a tiny bit
 * lighter, and that missing mass becomes energy, E = Δm c², which lights the market's lanterns. Splitting light
 * nuclei goes the other way: the products are heavier, and the energy has to come from the lanterns. The last three
 * levels are energy cases: the Sun, a kilogram of hydrogen and one reaction (./cases.ts).
 */

export interface Stall {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** What is on the shelf at the start. */
  readonly shelf: Readonly<Record<Particle, number>>;
  /** Already on the "before" pan at the start (taken from the shelf). */
  readonly start: readonly Particle[];
  /** Energy needed to light every lantern, MeV. */
  readonly target: number;
  readonly lanterns: number;
  readonly zaps: number;
}

export const STALLS: readonly Stall[] = Object.freeze<Stall[]>([
  { id: "first-glow", title: "First glow", goal: "Deuterium and tritium are on the scale. Zap them and see where the missing mass goes!", shelf: { "H-2": 1, "H-3": 1 }, start: ["H-2", "H-3"], target: 15, lanterns: 3, zaps: 1 },
  { id: "two-recipes", title: "Two recipes", goal: "Light every lantern with two zaps. Tap nuclei on the shelf to put them on the scale.", shelf: { "H-1": 1, "Li-7": 1, "H-2": 1, "H-3": 1 }, start: ["H-1", "Li-7"], target: 30, lanterns: 4, zaps: 2 },
  { id: "which-way", title: "Which way?", goal: "Carbon is on the scale. Will splitting it light the lanterns, or is there a better recipe?", shelf: { "C-12": 1, "He-4": 3 }, start: ["C-12"], target: 5, lanterns: 2, zaps: 1 },
  { id: "big-split", title: "The big split", goal: "A heavy uranium nucleus! One zap must light the whole market.", shelf: { n: 1, "U-235": 1, "H-2": 1, "H-3": 1 }, start: ["H-2", "H-3"], target: 150, lanterns: 5, zaps: 1 },
  { id: "breeding", title: "Breeding fuel", goal: "There's deuterium but no tritium. Can you make some first?", shelf: { "Li-6": 1, n: 1, "H-2": 1 }, start: ["n", "Li-6"], target: 20, lanterns: 4, zaps: 2 },
  { id: "star-kitchen", title: "Star kitchen", goal: "Cook like a star: make helium, then turn three heliums into carbon.", shelf: { "H-1": 1, "Li-7": 1, "He-4": 1, "O-16": 1 }, start: ["O-16"], target: 24, lanterns: 4, zaps: 2 },
  { id: "chain-market", title: "Chain market", goal: "Two uranium nuclei but only one neutron. Each split gives back neutrons…", shelf: { n: 1, "U-235": 2 }, start: ["n", "U-235"], target: 340, lanterns: 6, zaps: 2 },
  { id: "grand-market", title: "Grand market", goal: "The festival! Split, breed and fuse to light every lantern in four zaps.", shelf: { n: 1, "U-235": 1, "Li-6": 1, "H-2": 2, "He-3": 1 }, start: ["H-2", "H-2"], target: 210, lanterns: 7, zaps: 4 },
  { id: "double-breed", title: "Double breeding", goal: "Make your own tritium twice, and use it.", shelf: { n: 2, "Li-6": 2, "H-2": 2 }, start: ["n", "Li-6"], target: 40, lanterns: 5, zaps: 4 },
  { id: "clean-fuel", title: "Clean fuel", goal: "Helium-3 and deuterium: light the market with two zaps.", shelf: { "He-3": 2, "H-2": 2, "C-12": 1 }, start: ["C-12"], target: 30, lanterns: 6, zaps: 2 },
]);

export const stallOf = (level: number): Stall => STALLS[Math.min(STALLS.length - 1, Math.max(0, level))] as Stall;

/** The energy case of a level after the stalls, if it is one. */
export const caseOf = (level: number): EnergyCase | null => ENERGY_CASES[level - STALLS.length] ?? null;

export interface MarketState {
  readonly lab: CaseState | null;
  readonly shelf: Readonly<Record<Particle, number>>;
  readonly pan: readonly Particle[];
  readonly energy: number;
  readonly zaps: number;
  /** Zaps that cost energy (products heavier). */
  readonly costly: number;
  /** The last zap, shown on the scale until the next change. */
  readonly last: { readonly reaction: NuclearReaction; readonly q: number; readonly at: number } | null;
  readonly message: string | null;
  readonly selected: number;
  readonly time: number;
  readonly fx: readonly Spark[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createMarket(level: number): MarketState {
  const stall = stallOf(level);
  const shelf: Record<Particle, number> = { ...stall.shelf };
  for (const particle of stall.start) shelf[particle] = (shelf[particle] ?? 0) - 1;
  const found = caseOf(level);
  return { lab: found ? createCase(found) : null, shelf, pan: [...stall.start], energy: 0, zaps: 0, costly: 0, last: null, message: null, selected: 0, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: MarketState["events"], effect: SoundEffect): MarketState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const ORDER: readonly Particle[] = Object.freeze(["n", "H-1", "H-2", "H-3", "He-3", "He-4", "Li-6", "Li-7", "C-12", "O-16", "Kr-92", "Ba-141", "U-235"]);
/** Shelf cards in a fixed order: everything the stall starts with plus anything made since. */
export function shelfCards(level: number, state: MarketState): Particle[] {
  const stall = stallOf(level);
  return ORDER.filter((p) => p in stall.shelf || (state.shelf[p] ?? 0) > 0);
}

export const SHELF = Object.freeze({ x0: 70, y: 468, step: 92 });
export const PANS = Object.freeze({ before: { x: 290, y: 300 }, after: { x: 560, y: 300 }, pivot: { x: 425, y: 170 } });
export const cardX = (index: number) => SHELF.x0 + index * SHELF.step;

const label = (p: Particle) => (p === "n" ? "neutron" : p === "H-1" ? "proton H-1" : p === "H-2" ? "deuterium H-2" : p === "H-3" ? "tritium H-3" : p);

export function stepMarket(state: MarketState, input: ArcadeInput, dt: number, level: number): MarketState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "zap");
    return { ...state, lab: next, time: state.time + dt, events: tested ? addEvent(state.events, next.judged!.ok ? "win" : "lose") : state.events };
  }
  const stall = stallOf(level);
  if (state.energy >= stall.target || state.zaps >= stall.zaps) return { ...state, time: state.time + dt, fx: stepParticles(state.fx, dt, 0, 1) };
  let { shelf, pan, energy, zaps, costly, last, message, selected, events, fx, emissions } = state;
  const cards = shelfCards(level, state);
  const take = (particle: Particle) => {
    if ((shelf[particle] ?? 0) <= 0) {
      message = `No ${label(particle)} left on the shelf.`;
      return;
    }
    shelf = { ...shelf, [particle]: (shelf[particle] ?? 0) - 1 };
    pan = [...pan, particle];
    last = null;
    message = null;
    events = addEvent(events, "tap");
  };
  const clear = () => {
    if (!pan.length) return;
    const back: Record<Particle, number> = { ...shelf };
    for (const p of pan) back[p] = (back[p] ?? 0) + 1;
    shelf = back;
    pan = [];
    last = null;
    message = null;
    events = addEvent(events, "pop");
  };
  if (input.pressed.has("next")) selected = (selected + 1) % Math.max(1, cards.length);
  if (input.pressed.has("previous")) selected = (selected + cards.length - 1) % Math.max(1, cards.length);
  if (input.pressed.has("add") && cards[selected]) take(cards[selected] as Particle);
  if (input.pressed.has("clear")) clear();
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const card = cards.findIndex((_, i) => Math.abs(pointer.x - cardX(i)) < 42 && Math.abs(pointer.y - SHELF.y) < 40);
    if (card >= 0) {
      selected = card;
      take(cards[card] as Particle);
    } else if (Math.hypot(pointer.x - PANS.before.x, pointer.y - PANS.before.y) < 90) clear();
  }
  if (input.pressed.has("zap")) {
    const reaction = pan.length ? findReaction(pan) : undefined;
    if (!reaction) {
      message = pan.length ? "The magic scale doesn't know that recipe. Try other nuclei." : "Put some nuclei on the scale first.";
      events = addEvent(events, "lose");
    } else {
      const q = calculateQValueMeV(reaction.before, reaction.after);
      const back: Record<Particle, number> = { ...shelf };
      for (const p of reaction.after) back[p] = (back[p] ?? 0) + 1;
      shelf = back;
      pan = [];
      energy += q;
      zaps += 1;
      if (q < 0) costly += 1;
      last = { reaction, q, at: state.time };
      message = q > 0 ? `${reaction.name}: the products are ${(q / ATOMIC_MASS_UNIT_MEV).toFixed(4)} u lighter, so ${q.toFixed(1)} MeV lights the lanterns!` : `${reaction.name}: the products are ${(-q / ATOMIC_MASS_UNIT_MEV).toFixed(4)} u HEAVIER. That took ${(-q).toFixed(1)} MeV from the lanterns!`;
      events = addEvent(events, q > 0 ? "catch" : "lose");
      emissions += 1;
      fx = emitParticles(fx, { x: PANS.after.x, y: PANS.after.y - 30, count: q > 0 ? 24 : 10, speed: q > 0 ? 220 : 90, spread: Math.PI * 2, life: 1, size: q > 0 ? 7 : 4, colours: q > 0 ? ["#ffd23f", "#ff9f43", "#ffffff"] : ["#8fa3c8"], shape: q > 0 ? "star" : "dot" }, createRandom(emissions * 7919 + level));
    }
  }
  return { lab: null, shelf, pan, energy, zaps, costly, last, message, selected, time: state.time + dt, fx: stepParticles(fx, dt, 0, 1), emissions, events };
}

/** Seconds the scale is shown after a zap before the level can end, so the tip can be seen. */
export const WEIGH_SECONDS = 2.2;

function verdict(state: MarketState, level: number) {
  const found = caseOf(level);
  if (found) return caseVerdict(found, state.lab!);
  const stall = stallOf(level);
  const weighing = state.last !== null && state.time - state.last.at < WEIGH_SECONDS;
  if (weighing && (state.energy >= stall.target || state.zaps >= stall.zaps)) return { status: "playing" as const, message: state.message ?? "Weighing…" };
  if (state.energy >= stall.target) return { status: "won" as const, message: `Every lantern is lit with ${state.energy.toFixed(1)} MeV, all from missing mass!` };
  if (state.zaps >= stall.zaps) return { status: "lost" as const, message: `Out of zaps with ${state.energy.toFixed(1)} of ${stall.target} MeV. ${state.message ?? ""}`.trim() };
  if (state.message) return { status: "playing" as const, message: state.message };
  const recipe = state.pan.length ? findReaction(state.pan) : undefined;
  return { status: "playing" as const, message: recipe ? `Recipe ready: ${recipe.name}. Press Zap!` : stall.goal };
}

/** For the guess: is the "after" pan of the starting recipe heavier? */
export function afterIsHeavier(level: number): boolean {
  const reaction = findReaction(stallOf(level).start);
  return reaction ? calculateQValueMeV(reaction.before, reaction.after) < 0 : false;
}

export const massMagicMarket: ArcadeRules<MarketState> = {
  id: "mass-magic-market",
  title: "Mass Magic Market",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Tap nuclei on the shelf to put them on the 'before' pan (tap the pan to empty it), then press Zap! to fuse or split them. Keys: Left and Right pick a nucleus, Up adds it, Backspace empties the pan, Space zaps. In the energy cases drag the marker (Left and Right fine, Up and Down coarse) and press Zap! to check.",
  levels: [...STALLS, ...ENERGY_CASES].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Previous nucleus", keys: ["ArrowLeft", "a", "A"] },
    { id: "down", label: "Much less", keys: ["ArrowDown", "s", "S"] },
    { id: "next", label: "Next nucleus", keys: ["ArrowRight", "d", "D"] },
    { id: "add", label: "Add to scale", keys: ["ArrowUp", "w", "W"] },
    { id: "clear", label: "Empty the pan", keys: ["Backspace", "Delete"] },
    { id: "zap", label: "Zap!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Look at the recipe on the scale. After the zap, which pan will be heavier? Tap it.",
    applies: (level) => caseOf(level) === null,
    start: { x: PANS.pivot.x, y: PANS.before.y },
    goodWithin: 90,
    answer: (_state, level) => (afterIsHeavier(level) ? PANS.after : PANS.before),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createMarket,
  step: stepMarket,
  verdict,
  stars: (state, _level, goodGuess) => state.lab ? caseStars(state.lab) : Math.min(3, (state.costly === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    if (state.lab) return { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES };
    const stall = stallOf(level);
    return { lives: Math.max(0, stall.zaps - state.zaps), maxLives: stall.zaps, meter: { label: "Lantern energy", value: Math.max(0, Math.min(1, state.energy / stall.target)), text: `${state.energy.toFixed(1)} MeV` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} ${found.clues.join(". ")}. Marker at ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const stall = stallOf(level);
    const shelf = shelfCards(level, state).map((p) => `${state.shelf[p] ?? 0} ${label(p)}`).join(", ");
    return `On the scale: ${state.pan.length ? state.pan.map(label).join(", ") : "nothing"}. On the shelf: ${shelf}. Energy ${state.energy.toFixed(1)} of ${stall.target} mega-electronvolts. ${stall.zaps - state.zaps} zaps left.`;
  },
  science: {
    idea: "Weigh the nuclei before and after they fuse or split. When light nuclei fuse, or a heavy one splits, the pieces afterwards weigh a tiny bit less. That missing mass hasn't vanished: it has become energy, E = mc². Split a light nucleus instead and the pieces weigh more, so you must put energy in.",
    formula: "E = Δm c².  1 u of missing mass = 931.5 MeV.  Q = (mass before − mass after) × 931.5 MeV/u.",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.tune.values.value);
      if (!state.last) return [{ label: "Energy so far", value: `${state.energy.toFixed(2)} MeV` }];
      const before = calculateTotalMassU(state.last.reaction.before);
      const after = calculateTotalMassU(state.last.reaction.after);
      return [
        { label: "Last recipe", value: `${state.last.reaction.before.join(" + ")} → ${state.last.reaction.after.join(" + ")}` },
        { label: "Mass before", value: `${before.toFixed(6)} u` },
        { label: "Mass after", value: `${after.toFixed(6)} u` },
        { label: "Difference", value: `${(before - after).toFixed(6)} u (${(((before - after) / before) * 100).toFixed(3)} % of the mass)` },
        { label: "Energy", value: `${state.last.q.toFixed(2)} MeV` },
        { label: "Energy so far", value: `${state.energy.toFixed(2)} MeV` },
      ];
    },
    assumptions: "Masses are measured atomic masses (the electrons cancel because the number of protons stays the same). Uranium fission is shown with one typical pair of fragments, barium-141 and krypton-92; real fission makes many different pairs and about 200 MeV once the fragments have decayed. The scale's tilt is exaggerated about a thousand times: the real difference is less than a tenth of a percent. The Sun's output is treated as constant and the neutrinos it loses are ignored.",
  },
};
