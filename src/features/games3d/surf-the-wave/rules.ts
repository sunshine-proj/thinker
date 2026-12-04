import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateRelativeIntensity, calculateWavelength } from "../../../physics/waves";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";

/**
 * Surf the Wave (ROADMAP task 297): shape the wave machine's wave by dragging its next crest, so that the surfer gets
 * big waves while the swimmers' corner stays calm. Two paddles' waves add up or cancel according to how much farther
 * one has travelled (src/physics/waves/interference.ts).
 */
/** The wave pool is 0.25 m deep; shallow-water waves all travel at √(g h). */
export const POOL_DEPTH = 0.25;
export const WAVE_SPEED = Math.sqrt(STANDARD_GRAVITY * POOL_DEPTH);
export const CALM_HEIGHT = 0.3;
export const RIDES = 8;
export const AMPLITUDE = Object.freeze({ minimum: 0.1, maximum: 1.5, step: 0.01 });
export const FREQUENCY = Object.freeze({ minimum: 0.12, maximum: 3, step: 0.01 });

export interface Pool { readonly id: string; readonly title: string; readonly goal: string; readonly paddles: 1 | 2; readonly surferPath: number; readonly swimmerPath: number | null; readonly height: readonly [number, number] }
const pool = (n: number, title: string, goal: string, paddles: 1 | 2, surferPath: number, swimmerPath: number | null, height: readonly [number, number]): Pool => ({ id: `pool-${n}`, title, goal, paddles, surferPath, swimmerPath, height });

export const POOLS: readonly Pool[] = Object.freeze([
  pool(1, "Make a wave", "Make waves 1.5–2 m from trough to crest for the surfer.", 1, 0, null, [1.5, 2]),
  pool(2, "Calm corner", "Two paddles push together. Give the surfer 1.6–2.4 m waves, while the swimmers (3 m farther from one paddle) stay calm.", 2, 0, 3, [1.6, 2.4]),
  pool(3, "Wave wizard", "The surfer is 2 m farther from one paddle than the other, the swimmers 5 m. Big waves for one, calm for the others!", 2, 2, 5, [1.6, 2.4]),
  pool(4, "Gentle ripples", "Little ones are learning to surf: waves only 0.6–0.8 m high.", 1, 0, null, [0.6, 0.8]),
  pool(5, "Near the paddles", "The swimmers are just 1 m farther from one paddle. Big 2–2.6 m waves for the surfer, calm for them.", 2, 0, 1, [2, 2.6]),
  pool(6, "Long waves", "Surfer 3 m farther from one paddle, swimmers 4.5 m. Long waves will do it.", 2, 3, 4.5, [1.6, 2.4]),
  pool(7, "Short waves", "Surfer 1.5 m, swimmers 2.25 m. Short, quick waves this time.", 2, 1.5, 2.25, [1.6, 2.4]),
  pool(8, "Monster wave", "One paddle, and the surfer wants a monster: 2.6–2.9 m.", 1, 0, null, [2.6, 2.9]),
  pool(9, "Far surfer", "Surfer 4 m farther from one paddle, swimmers only 1 m.", 2, 4, 1, [1.6, 2.4]),
  pool(10, "Grand swell", "Surfer 6 m, swimmers 1.5 m. Find the one wave that suits them both.", 2, 6, 1.5, [1.8, 2.2]),
]);

export const poolOf = (level: number): Pool => POOLS[Math.min(POOLS.length - 1, Math.max(0, level))] as Pool;
export const wavelengthOf = (frequency: number) => calculateWavelength(frequency, WAVE_SPEED);

/** Trough-to-crest height (m) where the two paddles' waves have travelled paths differing by Δr. */
export function waveHeightAt(level: number, amplitude: number, frequency: number, pathDifference: number): number {
  if (poolOf(level).paddles === 1) return 2 * amplitude;
  // Two equal waves add to 2A|cos(πΔr/λ)|; the trough-to-crest height is twice that.
  return 4 * amplitude * Math.sqrt(calculateRelativeIntensity(pathDifference, wavelengthOf(frequency)));
}

export type SurfResult = "none" | "surfed" | "too-small" | "wipeout" | "swimmers";

export function judgeWaves(level: number, amplitude: number, frequency: number): SurfResult {
  const spot = poolOf(level);
  const surfer = waveHeightAt(level, amplitude, frequency, spot.surferPath);
  if (surfer < spot.height[0]) return "too-small";
  if (surfer > spot.height[1]) return "wipeout";
  if (spot.swimmerPath !== null && waveHeightAt(level, amplitude, frequency, spot.swimmerPath) > CALM_HEIGHT) return "swimmers";
  return "surfed";
}

// ---------- the stage ----------
/** The paddle's own wave: still water at `y`, from the paddle at `x0`. The knob sits on the second crest, one λ along. */
export const SEA = Object.freeze({ x0: 130, x1: 880, y: 265, pxPerMetreAcross: 55, pxPerMetreUp: 80, grab: 55 });
export const knobSpot = (amplitude: number, frequency: number) => ({ x: SEA.x0 + wavelengthOf(frequency) * SEA.pxPerMetreAcross, y: SEA.y - amplitude * SEA.pxPerMetreUp });

export interface SurfState {
  readonly amplitude: number;
  readonly frequency: number;
  readonly rides: number;
  readonly result: SurfResult;
  readonly dragging: boolean;
  readonly holdAmplitude: number;
  readonly holdFrequency: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const createSurf = (): SurfState => ({ amplitude: 0.2, frequency: 0.5, rides: 0, result: "none", dragging: false, holdAmplitude: 0, holdFrequency: 0, time: 0, fx: [], emissions: 0, events: [] });

function addEvent(events: SurfState["events"], effect: SoundEffect): SurfState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const snap = (value: number, limit: { minimum: number; maximum: number }) => Math.round(Math.min(limit.maximum, Math.max(limit.minimum, value)) * 100) / 100;
export const surfOver = (state: SurfState) => state.result === "surfed" || state.result === "wipeout" || state.rides >= RIDES;

export function stepSurf(state: SurfState, input: ArcadeInput, dt: number, level: number): SurfState {
  let { amplitude, frequency, rides, result, dragging, holdAmplitude, holdFrequency, events, fx, emissions } = state;
  if (!surfOver(state)) {
    const down = (id: string) => input.held.has(id) || input.pressed.has(id);
    const taller = (down("taller") ? 1 : 0) - (down("lower") ? 1 : 0);
    const faster = (down("faster") ? 1 : 0) - (down("slower") ? 1 : 0);
    if (taller === 0) holdAmplitude = 0;
    else {
      amplitude = snap(amplitude + taller * holdSteps(holdAmplitude, dt, 5) * AMPLITUDE.step, AMPLITUDE);
      holdAmplitude += dt;
    }
    if (faster === 0) holdFrequency = 0;
    else {
      frequency = snap(frequency + faster * holdSteps(holdFrequency, dt, 5) * FREQUENCY.step, FREQUENCY);
      holdFrequency += dt;
    }
    const pointer = input.pointer;
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const knob = knobSpot(amplitude, frequency);
      if (Math.hypot(pointer.x - knob.x, pointer.y - knob.y) <= SEA.grab) dragging = true;
    }
    if (dragging && pointer?.down) {
      amplitude = snap((SEA.y - pointer.y) / SEA.pxPerMetreUp, AMPLITUDE);
      const metres = Math.max(1e-3, (pointer.x - SEA.x0) / SEA.pxPerMetreAcross);
      frequency = snap(WAVE_SPEED / metres, FREQUENCY);
    }
    // A reshaped wave is a new try: the last ride's complaint is over.
    if (amplitude !== state.amplitude || frequency !== state.frequency) result = "none";
    if (input.pressed.has("surf")) {
      rides += 1;
      result = judgeWaves(level, amplitude, frequency);
      events = addEvent(events, result === "surfed" ? "catch" : result === "wipeout" || rides >= RIDES ? "lose" : "splash");
      if (result === "surfed") {
        emissions += 1;
        fx = emitParticles(fx, { x: 300, y: 400, count: 28, speed: 260, direction: -Math.PI / 2, spread: 2.4, life: 1.3, size: 9, colours: ["#ffffff", "#74c0fc", "#ffd23f"], shape: "star" }, createRandom(emissions * 7919 + level));
      }
    }
  }
  if (input.pressed.has(POINTER_UP) || !input.pointer?.down) dragging = false;
  return { amplitude, frequency, rides, result, dragging, holdAmplitude, holdFrequency, time: state.time + dt, fx: stepParticles(fx, dt, 400, 0.4), emissions, events };
}

const COMPLAINTS: Readonly<Record<Exclude<SurfResult, "surfed" | "wipeout">, string>> = {
  none: "Drag the knob to shape the wave, then shout Surf's up!",
  "too-small": "Those waves are too small to surf. Push harder, or make the waves meet crest to crest.",
  swimmers: "Splash! The swimmers got big waves too. Change the wavelength so the waves cancel there.",
};

function verdict(state: SurfState) {
  if (state.result === "surfed") return { status: "won" as const, message: "Cowabunga! The surfer rides all the way to the beach." };
  if (state.result === "wipeout") return { status: "lost" as const, message: "Wipeout! The waves were too big for the surfer." };
  if (state.rides >= RIDES) return { status: "lost" as const, message: `The beach is closing. ${COMPLAINTS[state.result]}` };
  return { status: "playing" as const, message: COMPLAINTS[state.result] };
}

export const surfTheWave: ArcadeRules<SurfState> = {
  id: "surf-the-wave",
  title: "Surf the Wave",
  worldId: "waves",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the knob on the wave's crest: up and down for a taller wave, sideways for a longer one (↑ ↓ height, ← → slower and faster). Then Surf's up (Space). Eight tries a pool.",
  levels: POOLS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "slower", label: "Slower", keys: ["ArrowLeft"], hold: true },
    { id: "faster", label: "Faster", keys: ["ArrowRight"], hold: true },
    { id: "taller", label: "Taller", keys: ["ArrowUp"], hold: true },
    { id: "lower", label: "Lower", keys: ["ArrowDown"], hold: true },
    { id: "surf", label: "Surf's up!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createSurf,
  step: stepSurf,
  verdict,
  stars: (state) => (state.rides <= 1 ? 3 : state.rides <= 3 ? 2 : 1),
  hud: (state) => ({ lives: RIDES - state.rides, maxLives: RIDES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const spot = poolOf(level);
    return `Paddle push ${state.amplitude.toFixed(2)} metres at ${state.frequency.toFixed(2)} pushes a second, waves ${wavelengthOf(state.frequency).toFixed(2)} metres long. The surfer gets ${waveHeightAt(level, state.amplitude, state.frequency, spot.surferPath).toFixed(2)} metre waves${spot.swimmerPath !== null ? ` and the swimmers ${waveHeightAt(level, state.amplitude, state.frequency, spot.swimmerPath).toFixed(2)} metres` : ""}.`;
  },
  science: {
    idea: "A bigger push makes a taller wave. Pushing less often makes longer waves. Where two waves meet crest to crest the water rises twice as high; crest to trough they cancel and it stays calm. Which happens depends on how many wavelengths farther one wave has travelled.",
    formula: "λ = v / f.  Two paddles: height = 4A |cos(π Δr / λ)|.",
    explain: (state, level) => {
      const spot = poolOf(level);
      const length = wavelengthOf(state.frequency);
      const items = [
        { label: "Wave", value: `${length.toFixed(2)} m long at ${state.frequency.toFixed(2)} Hz` },
        { label: "Paddle push", value: `${state.amplitude.toFixed(2)} m` },
        { label: "Surfer's waves", value: `${waveHeightAt(level, state.amplitude, state.frequency, spot.surferPath).toFixed(2)} m (needs ${spot.height[0]}–${spot.height[1]} m)` },
      ];
      if (spot.paddles === 2) items.push({ label: "Surfer's extra path", value: `${spot.surferPath} m = ${(spot.surferPath / length).toFixed(2)} λ` });
      if (spot.swimmerPath !== null) items.push({ label: "Swimmers' waves", value: `${waveHeightAt(level, state.amplitude, state.frequency, spot.swimmerPath).toFixed(2)} m, extra path ${(spot.swimmerPath / length).toFixed(2)} λ (calm below ${CALM_HEIGHT} m)` });
      return items;
    },
    assumptions: `Shallow-water waves in a pool ${POOL_DEPTH * 100} cm deep, all travelling at √(gh) ≈ ${WAVE_SPEED.toFixed(2)} m/s, two identical paddles moving in step, simple sine waves that do not shrink as they spread. Wave heights are drawn larger than the distances along the pool.`,
  },
};
