import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  calculatePanHeatCapacity,
  calculatePanSteadyTemperature,
  calculatePopTemperature,
  calculateSteamPressure,
  stepKernel,
  stepPan,
  type KernelSpecification,
  type PanSpecification,
} from "../../../physics/thermodynamics";

/**
 * Popcorn Party (ROADMAP task 184). Heat a pan of corn on a camp stove and pop every kernel for a queue of hungry
 * animals. The flame heats the pan (Q = m c ΔT, so a heavy pan warms slowly and stays hot), the pan heats the
 * kernels touching it, and a kernel pops when the steam inside beats its hull, at about 176 °C. Too hot a pan
 * scorches the hulls before the insides are ready; only shaking brings the kernels on top down to the hot metal
 * (src/physics/thermodynamics/popcorn.ts).
 */

/** The game runs the physics this many times faster than real time, so a pan heats in seconds, not minutes. */
export const TIME_SPEED = 5;
export const FLAME_WATTS = 700;
/** How fast the flame knob turns while a button is held, per second. */
const KNOB_RATE = 0.6;
/** How long a shake lifts the kernels off the pan, real seconds. */
export const SHAKE_SECONDS = 0.4;

export const PANS = Object.freeze({
  aluminium: { name: "Aluminium camp pan", massKilograms: 0.35, specificHeat: 900, areaSquareMeters: 0.06, emissivity: 0.3 },
  steel: { name: "Thin steel pan", massKilograms: 0.4, specificHeat: 500, areaSquareMeters: 0.06, emissivity: 0.6 },
  castIron: { name: "Cast-iron pan", massKilograms: 1.6, specificHeat: 460, areaSquareMeters: 0.07, emissivity: 0.8 },
} satisfies Record<string, PanSpecification>);

export const KERNEL: KernelSpecification = Object.freeze({
  skinCapacity: 0.05,
  coreCapacity: 0.2,
  contactConductance: 0.05,
  airConductance: 0.006,
  innerConductance: 0.008,
  hullStrengthPa: 0.93e6,
  scorchCelsius: 250,
});

export interface Batch {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly pan: keyof typeof PANS;
  readonly kernels: number;
  /** Kernels that fit on the bottom of the pan; the rest lie on top. */
  readonly bottomSlots: number;
  readonly needed: number;
  readonly airCelsius: number;
  /** Convection from pan to air, W/(m²·K): bigger when it is windy. */
  readonly convection: number;
  readonly timeLimit: number;
}

export const BATCHES: readonly Batch[] = Object.freeze([
  { id: "first-pop", title: "First pop", goal: "Pop 6 kernels for the squirrel. Turn the flame up, then down before it's too hot.", pan: "aluminium", kernels: 8, bottomSlots: 10, needed: 6, airCelsius: 20, convection: 12, timeLimit: 60 },
  { id: "shake-it", title: "Shake it!", goal: "Some kernels sit on top. Shake the pan so every kernel gets a turn on the hot metal. Pop 14.", pan: "aluminium", kernels: 16, bottomSlots: 8, needed: 14, airCelsius: 20, convection: 12, timeLimit: 75 },
  { id: "hungry-bears", title: "Hungry bears", goal: "Two bears want 20 pieces. Keep the pan in the golden zone and keep shaking.", pan: "aluminium", kernels: 24, bottomSlots: 8, needed: 20, airCelsius: 20, convection: 12, timeLimit: 90 },
  { id: "cast-iron", title: "Cast-iron pan", goal: "A heavy pan needs lots of heat to warm up, then stays hot for ages. Be patient! Pop 14.", pan: "castIron", kernels: 16, bottomSlots: 8, needed: 14, airCelsius: 20, convection: 12, timeLimit: 100 },
  { id: "windy-camp", title: "Windy camp", goal: "The wind carries heat away from the pan. You'll need a bigger flame. Pop 14.", pan: "aluminium", kernels: 16, bottomSlots: 8, needed: 14, airCelsius: 10, convection: 30, timeLimit: 90 },
  { id: "thin-steel", title: "Thin steel", goal: "A light steel pan heats up very fast. Gentle with the flame! Pop 18.", pan: "steel", kernels: 20, bottomSlots: 10, needed: 18, airCelsius: 20, convection: 12, timeLimit: 80 },
  { id: "snowy-night", title: "Snowy night", goal: "It's freezing and breezy. Pop 18 for the arctic foxes.", pan: "steel", kernels: 20, bottomSlots: 10, needed: 18, airCelsius: -10, convection: 25, timeLimit: 90 },
  { id: "big-feast", title: "Big feast", goal: "Everyone's here! Pop 27 kernels in the heavy pan.", pan: "castIron", kernels: 30, bottomSlots: 10, needed: 27, airCelsius: 20, convection: 15, timeLimit: 120 },
  { id: "mountain-gale", title: "Mountain gale", goal: "A freezing gale on the mountain! The wind steals heat fast. Pop 14.", pan: "aluminium", kernels: 16, bottomSlots: 8, needed: 14, airCelsius: -15, convection: 35, timeLimit: 100 },
  { id: "tiny-bottom", title: "Narrow pan", goal: "Only 6 kernels fit on the metal at a time. Give each handful time to heat before you shake. Pop 18.", pan: "steel", kernels: 24, bottomSlots: 6, needed: 18, airCelsius: 20, convection: 12, timeLimit: 110 },
]);

export type KernelStatus = "waiting" | "popped" | "burnt";

export interface KernelState {
  readonly skin: number;
  readonly core: number;
  readonly popAt: number;
  readonly status: KernelStatus;
}

export interface PopcornState {
  readonly pan: number;
  readonly flame: number;
  readonly kernels: readonly KernelState[];
  /** Kernel indexes in pile order: the first `bottomSlots` waiting ones touch the pan. */
  readonly order: readonly number[];
  readonly shaking: number;
  readonly shakes: number;
  readonly popped: number;
  readonly burnt: number;
  readonly hottest: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const batchOf = (level: number): Batch => BATCHES[Math.min(BATCHES.length - 1, Math.max(0, level))] as Batch;
export const panOf = (level: number): PanSpecification => PANS[batchOf(level).pan];

/** Each kernel's hull is a little stronger or weaker, so they pop one after another. */
export function createBatch(level: number): PopcornState {
  const batch = batchOf(level);
  const random = createRandom(level * 7919 + 17);
  const kernels = Array.from({ length: batch.kernels }, () => ({
    skin: batch.airCelsius,
    core: batch.airCelsius,
    popAt: calculatePopTemperature(KERNEL.hullStrengthPa * (0.92 + 0.16 * random())),
    status: "waiting" as const,
  }));
  return {
    pan: batch.airCelsius,
    flame: 0,
    kernels,
    order: kernels.map((_, index) => index),
    shaking: 0,
    shakes: 0,
    popped: 0,
    burnt: 0,
    hottest: batch.airCelsius,
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

/**
 * Indexes of the waiting kernels that touch the pan: those in the first `bottomSlots` places of the pile. A kernel
 * keeps its place until the pan is shaken, so a gap left by a popped kernel stays empty until then.
 */
export function touchingKernels(state: Pick<PopcornState, "order" | "kernels" | "shaking">, level: number): Set<number> {
  if (state.shaking > 0) return new Set();
  return new Set(state.order.slice(0, batchOf(level).bottomSlots).filter((index) => state.kernels[index]?.status === "waiting"));
}

function addEvent(events: PopcornState["events"], effect: SoundEffect): PopcornState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry. */
export const PAN = Object.freeze({ x: 430, y: 330, width: 300 });
export const KNOB = Object.freeze({ x: 120, y: 470, width: 220 });

export function stepBatch(state: PopcornState, input: ArcadeInput, dt: number, level: number): PopcornState {
  const batch = batchOf(level);
  const pan = panOf(level);
  let flame = state.flame;
  if (input.held.has("hotter")) flame += KNOB_RATE * dt;
  if (input.held.has("cooler")) flame -= KNOB_RATE * dt;
  const pointer = input.pointer;
  if (pointer?.down && pointer.y > KNOB.y - 30 && pointer.y < KNOB.y + 30 && pointer.x > KNOB.x - 20 && pointer.x < KNOB.x + KNOB.width + 20) {
    flame = (pointer.x - KNOB.x) / KNOB.width;
  }
  flame = Math.min(1, Math.max(0, flame));

  let order = state.order;
  let shaking = Math.max(0, state.shaking - dt);
  let shakes = state.shakes;
  let events = state.events;
  const tappedPan = input.pressed.has(POINTER_DOWN) && pointer !== null && Math.abs(pointer.x - PAN.x) < PAN.width / 2 + 20 && Math.abs(pointer.y - PAN.y) < 70;
  if ((input.pressed.has("shake") || tappedPan) && shaking === 0) {
    // Popped corn is light and rises; the kernels on top tumble down onto the metal and the bottom ones end up on top.
    const bottom = order.slice(0, batch.bottomSlots).filter((index) => state.kernels[index]?.status === "waiting");
    const top = order.slice(batch.bottomSlots).filter((index) => state.kernels[index]?.status === "waiting");
    order = [...top, ...bottom];
    shaking = SHAKE_SECONDS;
    shakes += 1;
    events = addEvent(events, "whoosh");
  }

  const physicsDt = dt * TIME_SPEED;
  const touching = touchingKernels({ order, kernels: state.kernels, shaking }, level);
  let heatToKernels = 0;
  let popped = state.popped;
  let burnt = state.burnt;
  let fx = stepParticles(state.fx, dt, 260, 0.4);
  let emissions = state.emissions;
  const kernels = state.kernels.map((kernel, index) => {
    if (kernel.status !== "waiting") return kernel;
    const next = stepKernel(KERNEL, kernel, { panCelsius: state.pan, airCelsius: batch.airCelsius, touching: touching.has(index) }, physicsDt);
    heatToKernels += next.heatFromPanJoules;
    const spot = kernelSpot(order.indexOf(index), batch.bottomSlots);
    if (next.skin > KERNEL.scorchCelsius) {
      burnt += 1;
      events = addEvent(events, "lose");
      emissions += 1;
      fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 5, speed: 40, direction: -Math.PI / 2, spread: 0.8, life: 1.4, size: 10, colours: ["rgb(60 60 60 / 60%)"] }, createRandom(emissions * 104729));
      return { ...kernel, skin: next.skin, core: next.core, status: "burnt" as const };
    }
    if (next.core >= kernel.popAt) {
      popped += 1;
      events = addEvent(events, "pop");
      emissions += 1;
      fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 1, speed: 420, direction: -Math.PI / 2 + 0.35, spread: 0.3, life: 1.2, size: 13, colours: ["#fff6d8"], shape: "star" }, createRandom(emissions * 7919));
      return { ...kernel, skin: next.skin, core: next.core, status: "popped" as const };
    }
    return { ...kernel, skin: next.skin, core: next.core };
  });
  const panTemperature = stepPan(pan, state.pan, flame * FLAME_WATTS, batch.airCelsius, batch.convection, heatToKernels, physicsDt);
  return {
    ...state,
    pan: panTemperature,
    flame,
    kernels,
    order,
    shaking,
    shakes,
    popped,
    burnt,
    hottest: Math.max(state.hottest, panTemperature),
    time: state.time + dt,
    fx,
    emissions,
    events,
  };
}

/** Where a kernel sits in the pan, from its place in the pile. */
export function kernelSpot(place: number, bottomSlots: number): { x: number; y: number } {
  const row = place < bottomSlots ? 0 : 1 + Math.floor((place - bottomSlots) / (bottomSlots - 1));
  const column = place < bottomSlots ? place : (place - bottomSlots) % (bottomSlots - 1);
  const across = (PAN.width - 60) / Math.max(1, bottomSlots - 1);
  return { x: PAN.x - (PAN.width - 60) / 2 + column * across + (row % 2) * across * 0.5, y: PAN.y - 8 - row * 14 };
}

export const GOLDEN_LOW = 190;
export const GOLDEN_HIGH = 245;

function verdict(state: PopcornState, level: number) {
  const batch = batchOf(level);
  if (state.popped >= batch.needed) {
    return { status: "won" as const, message: `Yum! ${state.popped} popped${state.burnt === 0 ? " and not one burnt" : `, ${state.burnt} burnt`}.` };
  }
  if (batch.kernels - state.burnt < batch.needed) {
    return { status: "lost" as const, message: "Too many burnt kernels. A pan that's too hot scorches the outside before the inside is ready." };
  }
  if (state.time >= batch.timeLimit) {
    return { status: "lost" as const, message: "The animals got tired of waiting. Kernels pop only above about 176 °C, and only when they touch the hot pan." };
  }
  const message =
    state.pan > GOLDEN_HIGH
      ? "Too hot! Turn the flame down before the kernels scorch."
      : state.pan < GOLDEN_LOW
        ? state.flame < 0.2
          ? "Turn up the flame to heat the pan."
          : "Heating up… kernels pop at about 176 °C inside."
        : touchingKernels(state, level).size === 0 && state.shaking === 0
          ? "Shake the pan to bring the top kernels down!"
          : "Golden zone! When the bottom kernels have popped, shake to bring the next ones down.";
  return { status: "playing" as const, message };
}

export const popcornParty: ArcadeRules<PopcornState> = {
  id: "popcorn-party",
  title: "Popcorn Party",
  worldId: "thermodynamics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Hold Hotter or Cooler (↑ ↓), or drag the flame slider. Tap the pan or press Space to shake it. Keep the pan in the golden zone.",
  levels: BATCHES.map((batch) => ({ id: batch.id, title: batch.title, goal: batch.goal })),
  actions: [
    { id: "hotter", label: "Hotter", keys: ["ArrowUp", "ArrowRight", "+"], hold: true, touchButton: true },
    { id: "cooler", label: "Cooler", keys: ["ArrowDown", "ArrowLeft", "-"], hold: true, touchButton: true },
    { id: "shake", label: "Shake!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBatch,
  step: stepBatch,
  verdict,
  stars: (state) => (state.burnt === 0 ? 3 : state.burnt <= 2 ? 2 : 1),
  hud: (state, level) => {
    const batch = batchOf(level);
    return {
      goal: { done: state.popped, total: batch.needed, label: "Popped" },
      meter: {
        label: "Pan",
        value: Math.min(1, Math.max(0, state.pan / 320)),
        text: `${Math.round(state.pan)} °C${state.pan > GOLDEN_HIGH ? " too hot" : state.pan >= GOLDEN_LOW ? " golden" : ""}`,
      },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const batch = batchOf(level);
    const waiting = state.kernels.filter((kernel) => kernel.status === "waiting").length;
    return `The pan is at ${Math.round(state.pan)} degrees Celsius with the flame at ${Math.round(state.flame * 100)} percent. ${state.popped} of ${batch.needed} kernels popped, ${state.burnt} burnt, ${waiting} still waiting, ${touchingKernels(state, level).size} touching the pan.`;
  },
  science: {
    idea: "Heat flows from the flame into the pan, from the pan into the kernels, and from each kernel's skin to its middle. Inside every kernel is a drop of water. When it gets hot enough the water turns to steam, the pressure bursts the shell, and pop!",
    formula: "Heat to warm something: Q = m c ΔT.  Steam pressure rises steeply with temperature, reaching about 9 atmospheres at 176 °C, enough to burst the hull.",
    explain: (state, level) => {
      const batch = batchOf(level);
      const pan = panOf(level);
      const hottestCore = state.kernels.reduce((best, kernel) => (kernel.status === "waiting" ? Math.max(best, kernel.core) : best), batch.airCelsius);
      return [
        { label: "Pan", value: `${pan.name}, ${pan.massKilograms} kg` },
        { label: "Heat to warm the pan 1 °C", value: `${Math.round(calculatePanHeatCapacity(pan))} J` },
        { label: "Pan now", value: `${Math.round(state.pan)} °C (hottest ${Math.round(state.hottest)} °C)` },
        { label: "Pan would settle at", value: `${Math.round(calculatePanSteadyTemperature(pan, state.flame * FLAME_WATTS, batch.airCelsius, batch.convection))} °C at this flame` },
        { label: "Hottest kernel inside", value: `${Math.round(hottestCore)} °C, steam ${(calculateSteamPressure(Math.max(20, hottestCore)) / 101325).toFixed(1)} atm` },
        { label: "Shakes", value: `${state.shakes}` },
      ];
    },
    assumptions: `Time runs ${TIME_SPEED}× faster than real life. The pan has one temperature and loses heat to the air by convection and radiation; the flame gives it up to ${FLAME_WATTS} W. Each kernel is a skin and a middle: the skin warms from the pan (or, on top of the pile, from the hot air), the middle warms from the skin. Hulls burst at about 0.93 MPa, a little more or less for each kernel, and a skin above ${KERNEL.scorchCelsius} °C scorches.`,
  },
};
