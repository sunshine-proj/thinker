import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateLiftSpeed, calculatePulleyEffort, calculatePulleyWork } from "../../../physics/mechanics";

/**
 * Pulley Pals (ROADMAP task 179). Help Pip lift crates onto shelves before the battery runs
 * out. Pip can pull at most F_max and works at a steady power P. With n supporting rope
 * segments the effort is m g / (n ηⁿ) and the work is m g h / ηⁿ
 * (src/physics/mechanics/pulleys.ts): more pulleys make a heavy crate liftable, but every
 * extra pulley wastes energy in friction. The battery only lasts if each crate uses the
 * fewest pulleys that work.
 */

export const PIP_MAX_PULL = 200;
export const PIP_POWER = 160;
export const PULLEY_EFFICIENCY = 0.92;
export const MAX_SEGMENTS = 4;

export interface Job {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly crates: readonly { readonly mass: number; readonly height: number }[];
  /** Battery = (energy with the fewest workable pulleys for every crate) × slack. */
  readonly slack: number;
}

export const JOBS: readonly Job[] = Object.freeze([
  { id: "light-boxes", title: "Light boxes", goal: "Lift two light boxes onto the shelf.", crates: [{ mass: 12, height: 2 }, { mass: 15, height: 2 }], slack: 1.15 },
  { id: "heavy-box", title: "Heavy box", goal: "Too heavy to lift straight up. Add pulleys!", crates: [{ mass: 30, height: 2 }], slack: 1.08 },
  { id: "mixed-load", title: "Mixed load", goal: "Light and heavy crates. Use just enough pulleys.", crates: [{ mass: 12, height: 2 }, { mass: 28, height: 2 }, { mass: 18, height: 2 }], slack: 1.06 },
  { id: "top-shelf", title: "Top shelf", goal: "A high shelf takes more work.", crates: [{ mass: 20, height: 3.5 }, { mass: 34, height: 3.5 }], slack: 1.06 },
  { id: "piano", title: "The piano", goal: "Pip's heaviest lift ever!", crates: [{ mass: 55, height: 2.5 }], slack: 1.05 },
  { id: "low-battery", title: "Low battery", goal: "Hardly any battery left. No wasted pulleys!", crates: [{ mass: 25, height: 2 }, { mass: 40, height: 2 }, { mass: 15, height: 2 }], slack: 1.03 },
  { id: "big-order", title: "Big order", goal: "Five crates for the shop.", crates: [{ mass: 10, height: 2 }, { mass: 22, height: 3 }, { mass: 45, height: 2 }, { mass: 18, height: 3 }, { mass: 30, height: 2 }], slack: 1.04 },
  { id: "moving-day", title: "Moving day", goal: "Everything must go up. The final job!", crates: [{ mass: 50, height: 3 }, { mass: 16, height: 3.5 }, { mass: 38, height: 2.5 }, { mass: 26, height: 3.5 }], slack: 1.03 },
  { id: "tall-order", title: "Tall order", goal: "Heavy and light, high and low.", crates: [{ mass: 42, height: 3.5 }, { mass: 14, height: 2 }, { mass: 57, height: 2 }], slack: 1.03 },
  { id: "last-delivery", title: "Last delivery", goal: "Five crates and almost no spare battery.", crates: [{ mass: 21, height: 2.5 }, { mass: 33, height: 3 }, { mass: 13, height: 3.5 }, { mass: 48, height: 2 }, { mass: 27, height: 3 }], slack: 1.025 },
]);

/** The fewest rope segments with which Pip can lift this mass. */
export function fewestSegments(mass: number): number {
  for (let segments = 1; segments <= MAX_SEGMENTS; segments += 1) {
    if (calculatePulleyEffort(mass, segments, PULLEY_EFFICIENCY) <= PIP_MAX_PULL) return segments;
  }
  throw new RangeError(`A ${mass} kg crate is too heavy even with ${MAX_SEGMENTS} segments.`);
}

export function batteryFor(job: Job): number {
  return job.crates.reduce((sum, crate) => sum + calculatePulleyWork(crate.mass, crate.height, fewestSegments(crate.mass), PULLEY_EFFICIENCY), 0) * job.slack;
}

export interface PulleyState {
  readonly crate: number;
  readonly segments: number;
  /** How high the current crate is, m. */
  readonly lift: number;
  readonly battery: number;
  readonly ropePulled: number;
  readonly straining: boolean;
  readonly extraPulleys: number;
  readonly message: string;
  readonly slide: number;
  readonly sparkles: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly time: number;
}

const jobOf = (level: number): Job => JOBS[Math.min(JOBS.length - 1, Math.max(0, level))] as Job;

export function createJob(level: number): PulleyState {
  return {
    crate: 0,
    segments: 1,
    lift: 0,
    battery: batteryFor(jobOf(level)),
    ropePulled: 0,
    straining: false,
    extraPulleys: 0,
    message: "Choose how many rope segments hold the crate, then hold Pull.",
    slide: 0,
    sparkles: [],
    emissions: 0,
    events: [],
    time: 0,
  };
}

function addEvent(state: PulleyState, effect: SoundEffect): PulleyState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

export function stepJob(state: PulleyState, input: ArcadeInput, dt: number, level: number): PulleyState {
  const job = jobOf(level);
  let next: PulleyState = { ...state, time: state.time + dt, sparkles: stepParticles(state.sparkles, dt, 200, 1), slide: Math.max(0, state.slide - dt) };
  const crate = job.crates[next.crate];
  if (!crate || next.slide > 0) {
    return next;
  }

  // Re-thread the rope only while the crate is still on the floor.
  const change = (input.pressed.has("more") ? 1 : 0) - (input.pressed.has("fewer") ? 1 : 0);
  if (change !== 0) {
    if (next.lift > 0) {
      next = { ...next, message: "The rope can only be re-threaded while the crate is on the floor." };
    } else {
      const segments = Math.min(MAX_SEGMENTS, Math.max(1, next.segments + change));
      next = { ...next, segments, straining: false, message: `${segments} rope segment${segments === 1 ? "" : "s"}: Pip needs ${calculatePulleyEffort(crate.mass, segments, PULLEY_EFFICIENCY).toFixed(0)} N.`, events: addEvent(next, "tap") };
    }
  }

  const pulling = input.held.has("pull") || input.pointer?.down === true;
  if (!pulling) {
    return { ...next, straining: false };
  }
  const effort = calculatePulleyEffort(crate.mass, next.segments, PULLEY_EFFICIENCY);
  if (effort > PIP_MAX_PULL) {
    return { ...next, straining: true, message: `Too heavy! It needs ${effort.toFixed(0)} N but Pip can pull only ${PIP_MAX_PULL} N. Add a pulley.` };
  }
  if (next.battery <= 0) {
    return { ...next, straining: false, message: "The battery is flat!" };
  }
  // Pip works at full power: the crate rises at P ηⁿ / (m g), the rope moves n times as far.
  const speed = calculateLiftSpeed(crate.mass, next.segments, PULLEY_EFFICIENCY, PIP_POWER);
  const rise = Math.min(crate.height - next.lift, speed * dt, (next.battery / PIP_POWER) * speed);
  const energy = (PIP_POWER * rise) / speed;
  const lift = next.lift + rise;
  const battery = Math.max(0, next.battery - energy);
  next = { ...next, lift, battery, ropePulled: next.ropePulled + rise * next.segments, straining: false, message: `Lifting with ${effort.toFixed(0)} N…` };
  if (lift >= crate.height - 1e-9) {
    const extra = next.segments - fewestSegments(crate.mass);
    const emissions = next.emissions + 1;
    return {
      ...next,
      crate: next.crate + 1,
      lift: 0,
      slide: 0.6,
      extraPulleys: next.extraPulleys + extra,
      message: extra > 0 ? `On the shelf, but ${extra} extra pulley${extra === 1 ? "" : "s"} wasted some energy.` : "On the shelf, with no energy wasted!",
      sparkles: emitParticles(next.sparkles, { x: 720, y: 300 - crate.height * 60, count: 18, speed: 140, life: 0.8, size: 5, colours: ["#ffd23f", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919)),
      emissions,
      events: addEvent(next, "star"),
    };
  }
  return next;
}

function verdict(state: PulleyState, level: number) {
  const job = jobOf(level);
  if (state.crate >= job.crates.length) {
    return { status: "won" as const, message: `All crates on the shelves with ${Math.round((state.battery / batteryFor(job)) * 100)}% battery left.` };
  }
  if (state.battery <= 1e-6) {
    return { status: "lost" as const, message: "The battery ran out. Extra pulleys make lifting easier but waste energy: use the fewest that work." };
  }
  return { status: "playing" as const, message: state.message };
}

export const pulleyPals: ArcadeRules<PulleyState> = {
  id: "pulley-pals",
  title: "Pulley Pals",
  worldId: "mechanics",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Use More pulleys and Fewer pulleys to thread the rope, then hold Pull (or hold a finger on the stage). Keys: Up adds a pulley, Down removes one, hold Space to pull.",
  levels: JOBS.map((job) => ({ id: job.id, title: job.title, goal: job.goal })),
  actions: [
    { id: "fewer", label: "Fewer pulleys", keys: ["ArrowDown", "s"], touchButton: true },
    { id: "more", label: "More pulleys", keys: ["ArrowUp", "w"], touchButton: true },
    { id: "pull", label: "Pull!", keys: [" ", "Enter"], hold: true, touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60, timeScale: 2 },
  create: createJob,
  step: stepJob,
  verdict,
  stars: (state) => (state.extraPulleys === 0 ? 3 : state.extraPulleys === 1 ? 2 : 1),
  hud: (state, level) => {
    const job = jobOf(level);
    const full = batteryFor(job);
    return {
      goal: { done: state.crate, total: job.crates.length, label: "Crates up" },
      meter: { label: "Battery", value: state.battery / full, text: `${Math.round((state.battery / full) * 100)}%` },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const job = jobOf(level);
    const crate = job.crates[state.crate];
    if (!crate) return "Every crate is on its shelf.";
    return `Crate ${state.crate + 1} of ${job.crates.length}: ${crate.mass} kg, going up to a ${crate.height} m shelf, now ${state.lift.toFixed(1)} m up. The rope has ${state.segments} segments, so Pip needs ${calculatePulleyEffort(crate.mass, state.segments, PULLEY_EFFICIENCY).toFixed(0)} newtons and can pull ${PIP_MAX_PULL}. Battery ${Math.round((state.battery / batteryFor(job)) * 100)} percent.`;
  },
  science: {
    idea: "With more rope segments holding the crate, each one carries part of the weight, so you pull with less force. But you must pull the rope further, so the work is the same. Real pulleys rub a little, so each extra pulley wastes some energy.",
    formula: "Force F = m g / (n ηⁿ).  Rope pulled = n × h.  Work = F × rope = m g h / ηⁿ.  (η = 0.92 per pulley)",
    explain: (state, level) => {
      const job = jobOf(level);
      const crate = job.crates[Math.min(state.crate, job.crates.length - 1)] as Job["crates"][number];
      const n = state.segments;
      return [
        { label: "Crate", value: `${crate.mass} kg to ${crate.height} m` },
        { label: "Weight m g", value: `${(crate.mass * STANDARD_GRAVITY).toFixed(0)} N` },
        { label: `Force with ${n} segment${n === 1 ? "" : "s"}`, value: `${calculatePulleyEffort(crate.mass, n, PULLEY_EFFICIENCY).toFixed(0)} N` },
        { label: "Rope to pull", value: `${(n * crate.height).toFixed(1)} m` },
        { label: "Work for this crate", value: `${calculatePulleyWork(crate.mass, crate.height, n, PULLEY_EFFICIENCY).toFixed(0)} J` },
        { label: "Fewest segments that work", value: `${fewestSegments(crate.mass)}` },
      ];
    },
    assumptions: `Pip pulls with up to ${PIP_MAX_PULL} N and always works at ${PIP_POWER} W while pulling. Each pulley is ${Math.round(PULLEY_EFFICIENCY * 100)} % efficient and the rope weighs nothing and does not stretch. Crates rise at a steady speed. The game runs twice as fast as real life.`,
  },
};
