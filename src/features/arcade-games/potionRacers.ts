import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STEEL_DENSITY } from "../../physics/core";
import { calculateSphereReynolds, calculateStokesFallDistance, calculateStokesFallTime, calculateStokesTerminalSpeed, calculateStokesTimeConstant } from "../../physics/fluids";

/**
 * Potion Racers (ROADMAP task 205). Pour potions into the race tubes so the marbles reach the cauldron floor in the
 * right order. Every potion is a real liquid. A marble sinking through a thick liquid soon stops speeding up and
 * falls at its terminal speed, where the liquid's drag (Stokes' law, 6π μ r v) balances its weight minus the
 * buoyancy: v_t = 2 (ρ_marble − ρ_potion) g r² / (9 μ) (src/physics/fluids/stokes.ts). Thicker potion: slower.
 * Bigger or denser marble: faster. A marble lighter than its potion floats.
 */

/** Real liquids at about 20 °C (densities kg/m³, viscosities Pa·s). */
export interface Potion {
  readonly id: string;
  readonly name: string;
  readonly liquid: string;
  readonly density: number;
  readonly viscosity: number;
  readonly colour: string;
}

export const POTIONS: Readonly<Record<string, Potion>> = Object.freeze({
  moon: { id: "moon", name: "Moon Milk", liquid: "castor oil", density: 961, viscosity: 0.99, colour: "#f4e7b0" },
  dragon: { id: "dragon", name: "Dragon Syrup", liquid: "glycerol", density: 1261, viscosity: 1.41, colour: "#ff8fb1" },
  bee: { id: "bee", name: "Bee Gold", liquid: "honey", density: 1420, viscosity: 8, colour: "#ffb02e" },
  troll: { id: "troll", name: "Troll Goo", liquid: "silicone oil, 10 000 cSt", density: 975, viscosity: 9.75, colour: "#7fd67a" },
  slime: { id: "slime", name: "Swamp Slime", liquid: "silicone oil, 5 000 cSt", density: 975, viscosity: 4.875, colour: "#b9a7ff" },
});

export interface Marble {
  readonly name: string;
  readonly material: string;
  readonly density: number;
  /** Radius, m. */
  readonly radius: number;
  readonly colour: string;
}

const steel = (name: string, millimetres: number, colour: string): Marble => ({ name, material: "steel", density: STEEL_DENSITY, radius: millimetres / 1000, colour });
const glass = (name: string, millimetres: number, colour: string): Marble => ({ name, material: "glass", density: 2500, radius: millimetres / 1000, colour });
const nylon = (name: string, millimetres: number, colour: string): Marble => ({ name, material: "nylon", density: 1140, radius: millimetres / 1000, colour });

/** Depth of potion each marble must fall through, m. */
export const TUBE_DEPTH = 0.2;

export type RaceGoal =
  | { readonly kind: "order"; readonly order: readonly number[] }
  | { readonly kind: "window"; readonly tube: number; readonly from: number; readonly to: number }
  | { readonly kind: "together"; readonly within: number }
  | { readonly kind: "all-down" };

export interface Race {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly marbles: readonly Marble[];
  readonly potions: readonly string[];
  readonly start: readonly string[];
  readonly target: RaceGoal;
  /** Simulated seconds per real second of the race. */
  readonly speed: number;
}

export const RACES: readonly Race[] = Object.freeze([
  {
    id: "first-race",
    title: "First race",
    goal: "Make Ruby win the race to the bottom! Tap a tube to change its potion.",
    marbles: [steel("Ruby", 2, "#ff4d6d"), steel("Jade", 2, "#3ed6a5")],
    potions: ["moon", "bee"],
    start: ["bee", "moon"],
    target: { kind: "order", order: [0, 1] },
    speed: 4,
  },
  {
    id: "thick-and-thin",
    title: "Thick and thin",
    goal: "Three twin marbles. Make them land Ruby, then Jade, then Sky.",
    marbles: [steel("Ruby", 2, "#ff4d6d"), steel("Jade", 2, "#3ed6a5"), steel("Sky", 2, "#5ab4ff")],
    potions: ["moon", "dragon", "bee"],
    start: ["bee", "dragon", "moon"],
    target: { kind: "order", order: [0, 1, 2] },
    speed: 4,
  },
  {
    id: "big-and-small",
    title: "Big and small",
    goal: "Tiny Pip must beat big Bolt! Pick their potions well.",
    marbles: [steel("Pip", 1, "#ffd23f"), steel("Bolt", 2, "#8fa3c8")],
    potions: ["moon", "dragon", "bee"],
    start: ["dragon", "moon"],
    target: { kind: "order", order: [0, 1] },
    speed: 6,
  },
  {
    id: "floaters",
    title: "Floaters",
    goal: "Get BOTH marbles to the bottom. Careful: a marble lighter than its potion floats!",
    marbles: [nylon("Puff", 2, "#ff8fb1"), glass("Clink", 2, "#bfe9ff")],
    potions: ["moon", "dragon", "bee"],
    start: ["bee", "dragon"],
    target: { kind: "all-down" },
    speed: 6,
  },
  {
    id: "hourglass",
    title: "Hourglass",
    goal: "Bolt must land just as the hourglass runs out: between 20 and 30 seconds.",
    marbles: [steel("Bolt", 1.5, "#8fa3c8")],
    potions: ["moon", "dragon", "slime", "bee", "troll"],
    start: ["moon"],
    target: { kind: "window", tube: 0, from: 20, to: 30 },
    speed: 8,
  },
  {
    id: "heavy-and-light",
    title: "Heavy and light",
    goal: "Glassy Clink must beat Steely, though they're the same size.",
    marbles: [glass("Clink", 2, "#bfe9ff"), steel("Steely", 2, "#8fa3c8")],
    potions: ["moon", "dragon", "bee", "troll"],
    start: ["bee", "moon"],
    target: { kind: "order", order: [0, 1] },
    speed: 6,
  },
  {
    id: "photo-finish",
    title: "Photo finish",
    goal: "Make Pip and Bolt land together, within a tenth of each other's time.",
    marbles: [steel("Pip", 1, "#ffd23f"), steel("Bolt", 3, "#8fa3c8")],
    potions: ["moon", "dragon", "bee", "troll"],
    start: ["moon", "moon"],
    target: { kind: "together", within: 0.1 },
    speed: 4,
  },
  {
    id: "grand-prix",
    title: "Grand prix",
    goal: "Four racers! Finish order: Sky, Ruby, Puff, then Bolt.",
    marbles: [steel("Ruby", 2, "#ff4d6d"), glass("Sky", 2, "#5ab4ff"), nylon("Puff", 3, "#ff8fb1"), steel("Bolt", 1, "#8fa3c8")],
    potions: ["moon", "dragon", "slime", "bee", "troll"],
    start: ["moon", "moon", "moon", "moon"],
    target: { kind: "order", order: [1, 0, 2, 3] },
    speed: 10,
  },
]);

export const raceOf = (level: number): Race => RACES[Math.min(RACES.length - 1, Math.max(0, level))] as Race;
export const potionOf = (id: string): Potion => POTIONS[id] as Potion;

export interface FallPlan {
  readonly terminalSpeed: number;
  readonly timeConstant: number;
  /** Seconds to reach the floor, or Infinity for a floater. */
  readonly arrival: number;
  readonly reynolds: number;
}

/** How one marble falls through one potion. */
export function fallOf(marble: Marble, potion: Potion): FallPlan {
  const terminalSpeed = calculateStokesTerminalSpeed(marble.density, potion.density, marble.radius, potion.viscosity);
  const timeConstant = calculateStokesTimeConstant(marble.density, potion.density, marble.radius, potion.viscosity);
  return {
    terminalSpeed,
    timeConstant,
    arrival: calculateStokesFallTime(terminalSpeed, timeConstant, TUBE_DEPTH),
    reynolds: calculateSphereReynolds(potion.density, terminalSpeed, marble.radius, potion.viscosity),
  };
}

export interface RaceJudgement {
  readonly ok: boolean;
  readonly arrivals: readonly number[];
  readonly message: string;
}

const seconds = (t: number) => (Number.isFinite(t) ? `${t < 10 ? t.toFixed(1) : t.toFixed(0)} s` : "never (it floats)");
/** Arrivals closer than this fraction are a photo finish too close to call. */
const PHOTO_FINISH = 0.03;

export function judgeRace(level: number, pours: readonly string[]): RaceJudgement {
  const race = raceOf(level);
  const arrivals = race.marbles.map((marble, index) => fallOf(marble, potionOf(pours[index] ?? race.potions[0] ?? "moon")).arrival);
  const floater = arrivals.findIndex((t) => !Number.isFinite(t));
  const target = race.target;
  if (floater >= 0 && target.kind !== "window") {
    const marble = race.marbles[floater] as Marble;
    const potion = potionOf(pours[floater] as string);
    return { ok: false, arrivals, message: `${marble.name} floated! ${marble.material} (${marble.density} kg/m³) is lighter than ${potion.name} (${potion.density} kg/m³).` };
  }
  if (target.kind === "all-down") return { ok: true, arrivals, message: `Both landed: ${race.marbles.map((m, i) => `${m.name} ${seconds(arrivals[i] as number)}`).join(", ")}.` };
  if (target.kind === "window") {
    const t = arrivals[target.tube] as number;
    const name = (race.marbles[target.tube] as Marble).name;
    if (t >= target.from && t <= target.to) return { ok: true, arrivals, message: `${name} landed at ${seconds(t)}, right on time!` };
    return { ok: false, arrivals, message: !Number.isFinite(t) ? `${name} floated: that potion is denser than the marble.` : t < target.from ? `${name} landed too soon, at ${seconds(t)}. Try a thicker potion.` : `${name} took ${seconds(t)}: too slow. Try a thinner potion.` };
  }
  if (target.kind === "together") {
    const fastest = Math.min(...arrivals);
    const slowest = Math.max(...arrivals);
    const ok = slowest <= fastest * (1 + target.within);
    return { ok, arrivals, message: ok ? `Photo finish! ${race.marbles.map((m, i) => `${m.name} ${seconds(arrivals[i] as number)}`).join(", ")}.` : `Not together: ${race.marbles.map((m, i) => `${m.name} ${seconds(arrivals[i] as number)}`).join(", ")}.` };
  }
  const order = target.order;
  for (let k = 1; k < order.length; k += 1) {
    const before = arrivals[order[k - 1] as number] as number;
    const after = arrivals[order[k] as number] as number;
    if (after <= before * (1 + PHOTO_FINISH)) {
      const a = race.marbles[order[k - 1] as number] as Marble;
      const b = race.marbles[order[k] as number] as Marble;
      return { ok: false, arrivals, message: after < before ? `${b.name} (${seconds(after)}) beat ${a.name} (${seconds(before)}). Swap things round!` : `${a.name} and ${b.name} tied at ${seconds(before)}. Too close to call!` };
    }
  }
  return { ok: true, arrivals, message: `Perfect order: ${order.map((i) => `${(race.marbles[i] as Marble).name} ${seconds(arrivals[i] as number)}`).join(", ")}.` };
}

export interface PotionState {
  readonly pours: readonly string[];
  readonly selected: number;
  readonly phase: "pouring" | "racing" | "done";
  /** Simulated seconds since the drop. */
  readonly raceTime: number;
  /** Real seconds since the drop. */
  readonly realTime: number;
  readonly tries: number;
  readonly judgement: RaceJudgement | null;
  readonly landed: readonly boolean[];
  readonly won: boolean;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const RACE_TRIES = 3;
/** After this many real seconds the race fast-forwards, ×5. */
const FAST_FORWARD_AFTER = 8;
/** A race shows for at most this long; the result is already known exactly. */
const LONGEST_SHOW = 14;
const RESULT_SECONDS = 1.8;

export function createPotions(level: number): PotionState {
  const race = raceOf(level);
  return { pours: [...race.start], selected: 0, phase: "pouring", raceTime: 0, realTime: 0, tries: 0, judgement: null, landed: race.marbles.map(() => false), won: false, fx: [], emissions: 0, events: [] };
}

function addEvent(events: PotionState["events"], effect: SoundEffect): PotionState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

// Stage geometry.
const TUBE_TOP = 120;
const TUBE_BOTTOM = 420;
const TUBE_WIDTH = 92;
export const tubeX = (level: number, index: number) => {
  const count = raceOf(level).marbles.length;
  const spacing = Math.min(190, 640 / count);
  return 430 - ((count - 1) * spacing) / 2 + index * spacing;
};
export const nextPotion = (level: number, current: string) => {
  const list = raceOf(level).potions;
  return list[(list.indexOf(current) + 1) % list.length] as string;
};
/** Simulated seconds the race is shown for. */
export function showLength(judgement: RaceJudgement): number {
  const finite = judgement.arrivals.filter((t) => Number.isFinite(t));
  return finite.length ? Math.max(...finite) * 1.02 : 2;
}

export function stepPotions(state: PotionState, input: ArcadeInput, dt: number, level: number): PotionState {
  const race = raceOf(level);
  let { pours, selected, phase, raceTime, realTime, tries, judgement, landed, won, fx, emissions, events } = state;
  const pointer = input.pointer;
  if (phase === "pouring") {
    if (input.pressed.has("next")) selected = (selected + 1) % race.marbles.length;
    if (input.pressed.has("cycle")) pours = pours.map((p, i) => (i === selected ? nextPotion(level, p) : p));
    if (input.pressed.has(POINTER_DOWN) && pointer && pointer.y > TUBE_TOP - 70 && pointer.y < TUBE_BOTTOM + 30) {
      const hit = race.marbles.findIndex((_, i) => Math.abs(pointer.x - tubeX(level, i)) < TUBE_WIDTH / 2 + 12);
      if (hit >= 0) {
        selected = hit;
        pours = pours.map((p, i) => (i === hit ? nextPotion(level, p) : p));
      }
    }
    if (pours !== state.pours) {
      events = addEvent(events, "splash");
      judgement = null;
    }
    if (input.pressed.has("drop") && tries < RACE_TRIES) {
      phase = "racing";
      tries += 1;
      raceTime = 0;
      realTime = 0;
      judgement = judgeRace(level, pours);
      landed = race.marbles.map(() => false);
      events = addEvent(events, "whoosh");
    }
  } else if (phase === "racing" && judgement) {
    realTime += dt;
    const rate = race.speed * (realTime > FAST_FORWARD_AFTER ? 5 : 1);
    raceTime += dt * rate;
    const end = showLength(judgement);
    landed = judgement.arrivals.map((t, i) => {
      const now = t <= raceTime;
      if (now && !landed[i]) {
        events = addEvent(events, "pop");
        emissions += 1;
        fx = emitParticles(fx, { x: tubeX(level, i), y: TUBE_BOTTOM - 10, count: 10, speed: 90, direction: -Math.PI / 2, spread: 2.4, life: 0.7, size: 5, colours: [potionOf(pours[i] as string).colour, "#ffffff"], shape: "bubble" }, createRandom(emissions * 7919 + i));
      }
      return now;
    });
    if (raceTime >= end || realTime >= LONGEST_SHOW) {
      raceTime = Math.max(raceTime, end);
      landed = judgement.arrivals.map((t) => Number.isFinite(t));
      phase = "done";
      realTime = 0;
      won = judgement.ok;
      events = addEvent(events, won ? "win" : "lose");
      if (won) {
        emissions += 1;
        fx = emitParticles(fx, { x: 430, y: 260, count: 26, speed: 240, spread: Math.PI * 2, life: 1.4, size: 8, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 104729 + level));
      }
    }
  } else if (phase === "done" && !won) {
    realTime += dt;
    if (realTime >= RESULT_SECONDS) {
      phase = "pouring";
      realTime = 0;
      raceTime = 0;
      landed = race.marbles.map(() => false);
    }
  }
  return { pours, selected, phase, raceTime, realTime, tries, judgement, landed, won, fx: stepParticles(fx, dt, 60, 1), emissions, events };
}

function verdict(state: PotionState, level: number) {
  const race = raceOf(level);
  if (state.won) return { status: "won" as const, message: state.judgement?.message ?? "You did it!" };
  if (state.tries >= RACE_TRIES && state.phase === "pouring") return { status: "lost" as const, message: `Out of races. ${state.judgement?.message ?? ""}`.trim() };
  if (state.phase === "racing") return { status: "playing" as const, message: "And they're off!" };
  if (state.judgement) return { status: "playing" as const, message: state.judgement.message };
  return { status: "playing" as const, message: race.goal };
}

// ---------- drawing ----------

/** Depth (m) of a marble now: Stokes fall from rest, or floating at the top. */
function depthNow(marble: Marble, potion: Potion, t: number): number {
  const plan = fallOf(marble, potion);
  if (plan.terminalSpeed <= 0) return 0;
  return Math.min(TUBE_DEPTH, calculateStokesFallDistance(plan.terminalSpeed, plan.timeConstant, t));
}

function drawPotionRace(context: CanvasRenderingContext2D, state: PotionState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const race = raceOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 470, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  context.fillStyle = "#3a2a4a";
  context.fillRect(0, 450, STAGE_WIDTH, STAGE_HEIGHT - 450);
  // Cauldron floor under the tubes.
  context.fillStyle = "#2b2f45";
  context.beginPath();
  context.ellipse(430, TUBE_BOTTOM + 34, 340, 36, 0, 0, 2 * Math.PI);
  context.fill();
  const bubble = frame.reducedMotion ? 0 : frame.time;
  race.marbles.forEach((marble, index) => {
    const x = tubeX(level, index);
    const potion = potionOf(state.pours[index] as string);
    // Tube glass and potion.
    context.fillStyle = potion.colour;
    context.globalAlpha = 0.85;
    context.beginPath();
    context.roundRect(x - TUBE_WIDTH / 2, TUBE_TOP, TUBE_WIDTH, TUBE_BOTTOM - TUBE_TOP, [4, 4, 30, 30]);
    context.fill();
    context.globalAlpha = 1;
    context.strokeStyle = index === state.selected && state.phase === "pouring" ? "#ffd23f" : "#e9f3ff";
    context.lineWidth = index === state.selected && state.phase === "pouring" ? 5 : 3;
    context.beginPath();
    context.roundRect(x - TUBE_WIDTH / 2 - 4, TUBE_TOP - 20, TUBE_WIDTH + 8, TUBE_BOTTOM - TUBE_TOP + 24, [4, 4, 34, 34]);
    context.stroke();
    // Lazy bubbles; fewer in thicker potions.
    context.strokeStyle = "rgb(255 255 255 / 55%)";
    context.lineWidth = 1.5;
    for (let b = 0; b < 3; b += 1) {
      const rise = ((bubble * (20 / Math.sqrt(potion.viscosity)) + b * 90 + index * 37) % (TUBE_BOTTOM - TUBE_TOP)) | 0;
      context.beginPath();
      context.arc(x - 26 + b * 26, TUBE_BOTTOM - rise, 3 + b, 0, 2 * Math.PI);
      context.stroke();
    }
    // The marble (drawn bigger than life so you can see it).
    const t = state.phase === "pouring" ? 0 : state.raceTime;
    const depth = state.phase === "pouring" ? 0 : depthNow(marble, potion, t);
    const y = TUBE_TOP + 14 + (depth / TUBE_DEPTH) * (TUBE_BOTTOM - TUBE_TOP - 30);
    const radius = 6 + marble.radius * 1000 * 4;
    context.fillStyle = marble.colour;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = "#1d2440";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "rgb(255 255 255 / 60%)";
    context.beginPath();
    context.arc(x - radius * 0.35, y - radius * 0.35, radius * 0.3, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, `${marble.name}: ${marble.material} ${marble.radius * 1000} mm`, x, TUBE_TOP - 44, "night");
    drawLabel(context, potion.name, x, TUBE_BOTTOM + 50, "night");
    if (state.phase !== "pouring" && state.judgement) {
      const arrival = state.judgement.arrivals[index] as number;
      drawLabel(context, state.landed[index] ? `✓ ${seconds(arrival)}` : !Number.isFinite(arrival) ? "floats!" : "…", x, TUBE_BOTTOM + 80, "night");
    }
  });
  drawParticles(context, state.fx);

  // Shelf of potions on the right: thickness and density.
  const shelf = { x: 830, y: 120 };
  drawLabel(context, "Potions", shelf.x, shelf.y - 34, "night");
  race.potions.forEach((id, i) => {
    const potion = potionOf(id);
    const y = shelf.y + i * 62;
    context.fillStyle = potion.colour;
    context.beginPath();
    context.roundRect(shelf.x - 98, y - 16, 30, 34, 8);
    context.fill();
    context.fillStyle = "#e9f3ff";
    context.font = "700 13px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(potion.name, shelf.x - 60, y - 6);
    context.font = "500 11px 'DM Sans', 'Segoe UI', sans-serif";
    context.fillText(`thick ${potion.viscosity} Pa·s · ${potion.density} kg/m³`, shelf.x - 60, y + 10);
  });

  // Clock and the hourglass window.
  const clock = state.phase === "pouring" ? 0 : state.raceTime;
  const fast = state.phase === "racing" && state.realTime > FAST_FORWARD_AFTER;
  drawLabel(context, `Race clock ${clock.toFixed(1)} s · fast-forward ×${race.speed * (fast ? 5 : 1)}`, 430, 40, "night");
  if (race.target.kind === "window") drawLabel(context, `Hourglass: ${race.target.from}–${race.target.to} s`, 430, 72, "night");
  if (state.phase !== "racing") drawWrappedLabel(context, verdict(state, level).message, 430, 500, "night", 70);
  drawArt(context, characterPicture("bubbles", state.won ? "happy" : state.judgement && state.phase !== "racing" ? "oops" : "idle"), 70, 240, 90);
}

export const potionRacers: ArcadeGameDefinition<PotionState> = {
  id: "potion-racers",
  title: "Potion Racers",
  worldId: "fluids",
  host: "bubbles",
  theme: "night",
  music: "night",
  howToPlay: "Tap a tube to pour in the next potion, then press Drop! to start the race. Keys: N picks a tube, C changes its potion, Space drops the marbles.",
  levels: RACES.map((race) => ({ id: race.id, title: race.title, goal: race.goal })),
  actions: [
    { id: "next", label: "Next tube", keys: ["n", "N", "ArrowRight"] },
    { id: "cycle", label: "Change potion", keys: ["c", "C", "ArrowUp"] },
    { id: "drop", label: "Drop!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "With the potions as they are now, which marble will reach the bottom first? Tap its tube.",
    start: { x: 430, y: 270 },
    goodWithin: 60,
    answer: (_state, level) => {
      const race = raceOf(level);
      const arrivals = judgeRace(level, race.start).arrivals;
      const first = arrivals.indexOf(Math.min(...arrivals));
      return { x: tubeX(level, Math.max(0, first)), y: 270 };
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPotions,
  step: stepPotions,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.tries === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ lives: RACE_TRIES - state.tries, maxLives: RACE_TRIES }),
  draw: drawPotionRace,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const race = raceOf(level);
    const tubes = race.marbles.map((marble, i) => `${marble.name}, a ${marble.radius * 1000} millimetre ${marble.material} marble, in ${potionOf(state.pours[i] as string).name}`).join("; ");
    return `${tubes}. Tube ${state.selected + 1} is picked. ${RACE_TRIES - state.tries} races left.`;
  },
  science: {
    idea: "In a thick liquid a marble quickly stops speeding up and sinks at a steady 'terminal' speed, where the liquid's drag balances its weight (minus the liquid's upward push). Thicker potion, slower fall. A bigger or heavier marble falls faster. If the marble is lighter than the potion, it floats.",
    formula: "Stokes' drag F = 6π μ r v.  Terminal speed v_t = 2 (ρ_marble − ρ_potion) g r² / (9 μ).  Time ≈ depth / v_t.",
    explain: (state, level) => {
      const race = raceOf(level);
      return race.marbles.map((marble, i) => {
        const potion = potionOf(state.pours[i] as string);
        const plan = fallOf(marble, potion);
        return {
          label: `${marble.name} in ${potion.name} (${potion.liquid})`,
          value: plan.terminalSpeed > 0 ? `v_t = ${(plan.terminalSpeed * 1000).toFixed(1)} mm/s, ${seconds(plan.arrival)} for ${TUBE_DEPTH * 100} cm (Re ${plan.reynolds.toFixed(2)})` : `floats: ${marble.density} kg/m³ is less than ${potion.density} kg/m³`,
        };
      });
    },
    assumptions: "Each potion is a real liquid at about 20 °C (honey and silicone oils vary from jar to jar). Stokes' law holds when the Reynolds number is below about 1; every marble and potion in the game stays below it. The wide tubes' walls, the liquid warming and the marbles spinning are left out. The marble starts from rest; the 'added mass' of liquid it pushes is included, but it reaches full speed within milliseconds. Marbles are drawn larger than life and the race is shown fast-forwarded; the clock shows real seconds.",
  },
};
