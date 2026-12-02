import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle as Spark } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { ATOMIC_MASS_UNIT_MEV } from "../../physics/core";
import { calculateQValueMeV, calculateTotalMassU, findReaction, type NuclearReaction, type Particle } from "../../physics/nuclear";

/**
 * Mass Magic Market (ROADMAP task 208). Put nuclei on the "before" pan of a magic scale and zap them: they fuse or
 * split, and the products land on the "after" pan. Weighed with their measured masses
 * (src/physics/nuclear/reactions.ts), the products of fusing light nuclei or splitting uranium are a tiny bit
 * lighter, and that missing mass becomes energy, E = Δm c², which lights the market's lanterns. Splitting light
 * nuclei goes the other way: the products are heavier, and the energy has to come from the lanterns.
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
]);

export const stallOf = (level: number): Stall => STALLS[Math.min(STALLS.length - 1, Math.max(0, level))] as Stall;

export interface MarketState {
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
  return { shelf, pan: [...stall.start], energy: 0, zaps: 0, costly: 0, last: null, message: null, selected: 0, time: 0, fx: [], emissions: 0, events: [] };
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
  return { shelf, pan, energy, zaps, costly, last, message, selected, time: state.time + dt, fx: stepParticles(fx, dt, 0, 1), emissions, events };
}

/** Seconds the scale is shown after a zap before the level can end, so the tip can be seen. */
export const WEIGH_SECONDS = 2.2;

function verdict(state: MarketState, level: number) {
  const stall = stallOf(level);
  const weighing = state.last !== null && state.time - state.last.at < WEIGH_SECONDS;
  if (weighing && (state.energy >= stall.target || state.zaps >= stall.zaps)) return { status: "playing" as const, message: state.message ?? "Weighing…" };
  if (state.energy >= stall.target) return { status: "won" as const, message: `Every lantern is lit with ${state.energy.toFixed(1)} MeV, all from missing mass!` };
  if (state.zaps >= stall.zaps) return { status: "lost" as const, message: `Out of zaps with ${state.energy.toFixed(1)} of ${stall.target} MeV. ${state.message ?? ""}`.trim() };
  if (state.message) return { status: "playing" as const, message: state.message };
  const recipe = state.pan.length ? findReaction(state.pan) : undefined;
  return { status: "playing" as const, message: recipe ? `Recipe ready: ${recipe.name}. Press Zap!` : stall.goal };
}

// ---------- drawing ----------

const COLOURS: Readonly<Record<string, string>> = Object.freeze({ n: "#c9d1e0", "H-1": "#ff6b5a", "H-2": "#ff8fb1", "H-3": "#ff4d6d", "He-3": "#ffd23f", "He-4": "#ffb02e", "Li-6": "#b9a7ff", "Li-7": "#7b5cff", "C-12": "#4a5578", "O-16": "#5ab4ff", "Kr-92": "#3ed6a5", "Ba-141": "#5cc461", "U-235": "#3ed65a" });

function drawNucleus(context: CanvasRenderingContext2D, particle: Particle, x: number, y: number, size: number): void {
  context.fillStyle = COLOURS[particle] ?? "#e9f3ff";
  context.beginPath();
  context.arc(x, y, size, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = particle === "C-12" ? "#ffffff" : "#1d2440";
  context.font = `800 ${Math.max(9, Math.round(size * 0.55))}px 'DM Sans', 'Segoe UI', sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(particle, x, y + 1);
}

function drawPanContents(context: CanvasRenderingContext2D, particles: readonly Particle[], x: number, y: number): void {
  const size = particles.length > 4 ? 15 : 20;
  particles.forEach((p, i) => {
    const columns = Math.min(particles.length, 3);
    const row = Math.floor(i / 3);
    const col = i % 3;
    drawNucleus(context, p, x - ((columns - 1) * size * 2.1) / 2 + col * size * 2.1, y - size - row * size * 2, size);
  });
}

function drawMarket(context: CanvasRenderingContext2D, state: MarketState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const stall = stallOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 420, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  context.fillStyle = "#3a2a4a";
  context.fillRect(0, 420, STAGE_WIDTH, STAGE_HEIGHT - 420);
  // Lanterns on a string.
  const lit = Math.max(0, Math.floor((state.energy / stall.target) * stall.lanterns + 1e-9));
  context.strokeStyle = "#8b6a3a";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(40, 30);
  context.quadraticCurveTo(480, 90, 920, 30);
  context.stroke();
  for (let i = 0; i < stall.lanterns; i += 1) {
    const t = (i + 0.5) / stall.lanterns;
    const x = 40 + t * 880;
    const y = 30 + 4 * t * (1 - t) * 30 + 22;
    const on = i < lit;
    if (on) {
      context.fillStyle = "rgb(255 210 63 / 30%)";
      context.beginPath();
      context.arc(x, y, 26, 0, 2 * Math.PI);
      context.fill();
    }
    context.fillStyle = on ? "#ffd23f" : "#4a5578";
    context.beginPath();
    context.roundRect(x - 12, y - 16, 24, 32, 10);
    context.fill();
  }
  drawLabel(context, `${state.energy.toFixed(1)} of ${stall.target} MeV`, 480, 108, "night");

  // The scale: tips towards the heavier pan (tilt exaggerated about a thousand times).
  const after = state.last ? state.last.reaction.after : null;
  const beforeMass = state.last ? calculateTotalMassU(state.last.reaction.before) : state.pan.length ? calculateTotalMassU(state.pan) : 0;
  const afterMass = after ? calculateTotalMassU(after) : null;
  const tilt = afterMass === null ? 0 : Math.max(-0.22, Math.min(0.22, (beforeMass - afterMass) * 8));
  const swing = state.last && !frame.reducedMotion ? Math.exp(-(state.time - state.last.at) * 3) * Math.sin((state.time - state.last.at) * 14) * 0.08 : 0;
  const angle = tilt + swing;
  const { pivot } = PANS;
  const arm = PANS.after.x - pivot.x;
  const leftEnd = { x: pivot.x - arm * Math.cos(angle), y: pivot.y + arm * Math.sin(angle) };
  const rightEnd = { x: pivot.x + arm * Math.cos(angle), y: pivot.y - arm * Math.sin(angle) };
  context.fillStyle = "#c98a3c";
  context.fillRect(pivot.x - 8, pivot.y, 16, 250);
  context.strokeStyle = "#ffd23f";
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(leftEnd.x, leftEnd.y);
  context.lineTo(rightEnd.x, rightEnd.y);
  context.stroke();
  for (const [end, contents, name] of [[leftEnd, state.last ? state.last.reaction.before : state.pan, "Before"], [rightEnd, after ?? [], "After"]] as const) {
    const panY = end.y + 110;
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(end.x, end.y);
    context.lineTo(end.x - 70, panY);
    context.moveTo(end.x, end.y);
    context.lineTo(end.x + 70, panY);
    context.stroke();
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.ellipse(end.x, panY, 80, 12, 0, 0, Math.PI);
    context.fill();
    drawPanContents(context, contents, end.x, panY - 4);
    const mass = contents.length ? calculateTotalMassU(contents) : null;
    drawLabel(context, `${name}: ${mass === null ? (name === "After" ? "?" : "empty") : `${mass.toFixed(4)} u`}`, end.x, panY + 34, "night");
  }
  if (state.last) {
    const dm = (state.last.q / ATOMIC_MASS_UNIT_MEV).toFixed(4);
    drawLabel(context, state.last.q > 0 ? `Missing ${dm} u → +${state.last.q.toFixed(1)} MeV` : `Extra ${dm.replace("-", "")} u ← ${state.last.q.toFixed(1)} MeV`, pivot.x, pivot.y - 30, "night");
  }
  drawParticles(context, state.fx);

  // Shelf.
  shelfCards(level, state).forEach((particle, i) => {
    const x = cardX(i);
    const count = state.shelf[particle] ?? 0;
    context.fillStyle = i === state.selected ? "#ffd23f" : "rgb(255 255 255 / 85%)";
    context.globalAlpha = count > 0 ? 1 : 0.45;
    context.beginPath();
    context.roundRect(x - 40, SHELF.y - 36, 80, 72, 12);
    context.fill();
    drawNucleus(context, particle, x, SHELF.y - 6, 20);
    context.fillStyle = "#1d2440";
    context.font = "700 13px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`× ${count}`, x, SHELF.y + 25);
    context.globalAlpha = 1;
  });
  drawLabel(context, `Zaps left: ${Math.max(0, stall.zaps - state.zaps)}`, 800, 160, "night");
  drawWrappedLabel(context, verdict(state, level).message, 450, 400, "night", 72);
  drawArt(context, characterPicture("nova", state.energy >= stall.target ? "happy" : state.last && state.last.q < 0 ? "oops" : state.last ? "surprised" : "idle"), 860, 250, 80);
}

/** For the guess: is the "after" pan of the starting recipe heavier? */
export function afterIsHeavier(level: number): boolean {
  const reaction = findReaction(stallOf(level).start);
  return reaction ? calculateQValueMeV(reaction.before, reaction.after) < 0 : false;
}

export const massMagicMarket: ArcadeGameDefinition<MarketState> = {
  id: "mass-magic-market",
  title: "Mass Magic Market",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Tap nuclei on the shelf to put them on the 'before' pan (tap the pan to empty it), then press Zap! to fuse or split them. Keys: Left and Right pick a nucleus, Up adds it, Backspace empties the pan, Space zaps.",
  levels: STALLS.map((stall) => ({ id: stall.id, title: stall.title, goal: stall.goal })),
  actions: [
    { id: "previous", label: "Previous nucleus", keys: ["ArrowLeft", "a", "A"] },
    { id: "next", label: "Next nucleus", keys: ["ArrowRight", "d", "D"] },
    { id: "add", label: "Add to scale", keys: ["ArrowUp", "w", "W"] },
    { id: "clear", label: "Empty the pan", keys: ["Backspace", "Delete"] },
    { id: "zap", label: "Zap!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Look at the recipe on the scale. After the zap, which pan will be heavier? Tap it.",
    start: { x: PANS.pivot.x, y: PANS.before.y },
    goodWithin: 90,
    answer: (_state, level) => (afterIsHeavier(level) ? PANS.after : PANS.before),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createMarket,
  step: stepMarket,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.costly === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const stall = stallOf(level);
    return { lives: Math.max(0, stall.zaps - state.zaps), maxLives: stall.zaps, meter: { label: "Lantern energy", value: Math.max(0, Math.min(1, state.energy / stall.target)), text: `${state.energy.toFixed(1)} MeV` } };
  },
  draw: drawMarket,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const stall = stallOf(level);
    const shelf = shelfCards(level, state).map((p) => `${state.shelf[p] ?? 0} ${label(p)}`).join(", ");
    return `On the scale: ${state.pan.length ? state.pan.map(label).join(", ") : "nothing"}. On the shelf: ${shelf}. Energy ${state.energy.toFixed(1)} of ${stall.target} mega-electronvolts. ${stall.zaps - state.zaps} zaps left.`;
  },
  science: {
    idea: "Weigh the nuclei before and after they fuse or split. When light nuclei fuse, or a heavy one splits, the pieces afterwards weigh a tiny bit less. That missing mass hasn't vanished: it has become energy, E = mc². Split a light nucleus instead and the pieces weigh more, so you must put energy in.",
    formula: "E = Δm c².  1 u of missing mass = 931.5 MeV.  Q = (mass before − mass after) × 931.5 MeV/u.",
    explain: (state) => {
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
    assumptions: "Masses are measured atomic masses (the electrons cancel because the number of protons stays the same). Uranium fission is shown with one typical pair of fragments, barium-141 and krypton-92; real fission makes many different pairs and about 200 MeV once the fragments have decayed. The scale's tilt is exaggerated about a thousand times: the real difference is less than a tenth of a percent.",
  },
};
