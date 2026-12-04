import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules, type ArcadeTone } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateEchoDelay, calculateEchoDistance, calculateSpeedOfSound, calculateTemperatureFromSpeed } from "../../../physics/waves";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";

/**
 * Bat Night Hunt (ROADMAP tasks 296 and 297): click, time the echo and pounce where the moth must be. Ten caves, then
 * three echo puzzles from Echo Explorer: a canyon, a frosty morning and a thermometer made of sound
 * (src/physics/waves/echo.ts: v = √(γRT/M), d = v t / 2).
 */
export const CATCH_WITHIN = 0.4;
export const MISSES_ALLOWED = 3;
/** Seconds of game time the echo clock takes to run, however short the real delay. */
export const ECHO_SHOW = 1.4;

export interface Hunt {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** "cave": find moths by distance. "wall": find a wall's distance. "thermometer": find the air's temperature. */
  readonly kind: "cave" | "wall" | "thermometer";
  readonly celsius: number;
  /** Distances to find, m, one after another. */
  readonly moths: readonly number[];
  /** A cave wall that also echoes, m. */
  readonly wall: number | null;
  /** The echo delay of the echo puzzles, s. */
  readonly delay?: number;
  /** The marker's range, step and how close a pounce must be, in metres (°C for the thermometer). */
  readonly scale: { readonly minimum: number; readonly maximum: number; readonly step: number; readonly within: number; readonly start: number };
}

const CAVE_SCALE = Object.freeze({ minimum: 0.5, maximum: 20, step: 0.1, within: CATCH_WITHIN, start: 5 });
const cave = (id: number, title: string, goal: string, celsius: number, moths: readonly number[], wall: number | null): Hunt => ({ id: `cave-${id}`, title, goal, kind: "cave", celsius, moths, wall, scale: CAVE_SCALE });

export const CANYON_DELAY = 1.8;
export const COLD_DELAY = 2.4;
export const THERMOMETER_WALL = 100;
export const THERMOMETER_DELAY = 0.573;

const farWall = (delay: number, celsius: number) => Math.round(calculateEchoDistance(delay, calculateSpeedOfSound(celsius)) * 10) / 10;

export const HUNTS: readonly Hunt[] = Object.freeze([
  cave(1, "First flight", "Click, watch the echo clock, work out how far the moth is, and pounce. Catch 3 moths.", 20, [3.4, 6.9, 10.3], null),
  cave(2, "Echoes everywhere", "The cave wall echoes too. The moth is nearer than the wall, so its echo comes back first.", 20, [5.1, 8.6, 2.6], 15),
  cave(3, "The hot cave", "This cave is 40 °C. Warm air carries sound faster, so the same delay means a farther moth.", 40, [4.4, 12, 7.7], 18),
  cave(4, "Cold cave", "A chilly 0 °C cave. Cold air carries sound a little slower.", 0, [2.2, 9.5, 5.8], 14),
  cave(5, "Close calls", "These moths flutter very close. Their echoes come back in a few thousandths of a second.", 20, [1.2, 0.8, 2.1], 6),
  cave(6, "Long tunnel", "A long tunnel with far-away moths. Long echo delays!", 20, [14.5, 17.2, 11.8], null),
  cave(7, "Freezing cave", "−10 °C! Remember: colder air, slower sound.", -10, [6.3, 3.9, 10.8], 16),
  cave(8, "Five moths", "Five moths in a warm 25 °C cave. Catch them all!", 25, [4.2, 8.8, 13.1, 6.6, 2.9], 19),
  cave(9, "Desert night", "A hot 35 °C desert night, out in the open.", 35, [7.4, 15.6, 3.3], null),
  cave(10, "Grand hunt", "Four moths at 10 °C, near and far, with the cave wall behind them.", 10, [12.2, 5.5, 18.4, 9.1], 19.5),
  { id: "echo-canyon", title: "The canyon wall", goal: "Out over a canyon on a 20 °C evening. The echo takes 1.8 s: how far is the far wall?", kind: "wall", celsius: 20, moths: [farWall(CANYON_DELAY, 20)], wall: null, delay: CANYON_DELAY, scale: { minimum: 50, maximum: 600, step: 1, within: 5, start: 150 } },
  { id: "echo-frost", title: "A frosty morning", goal: "It is −10 °C and the echo takes 2.4 s. Sound is slower in cold air: how far is the cliff?", kind: "wall", celsius: -10, moths: [farWall(COLD_DELAY, -10)], wall: null, delay: COLD_DELAY, scale: { minimum: 100, maximum: 700, step: 1, within: 8, start: 200 } },
  { id: "echo-thermometer", title: "The sound thermometer", goal: `A wall exactly ${THERMOMETER_WALL} m away echoes after ${THERMOMETER_DELAY} s. How warm is the air?`, kind: "thermometer", celsius: calculateTemperatureFromSpeed((2 * THERMOMETER_WALL) / THERMOMETER_DELAY), moths: [THERMOMETER_WALL], wall: null, delay: THERMOMETER_DELAY, scale: { minimum: -20, maximum: 50, step: 0.5, within: 1.5, start: 0 } },
]);

export const huntOf = (level: number): Hunt => HUNTS[Math.min(HUNTS.length - 1, Math.max(0, level))] as Hunt;
export const soundSpeedAt = (level: number): number => calculateSpeedOfSound(huntOf(level).celsius);
export const mothEcho = (level: number, moth: number): number => huntOf(level).delay ?? calculateEchoDelay(huntOf(level).moths[moth] as number, soundSpeedAt(level));
/** The marker setting that catches target `moth`: its distance, or the temperature on the thermometer level. */
export const answerFor = (level: number, moth: number): number => (huntOf(level).kind === "thermometer" ? huntOf(level).celsius : (huntOf(level).moths[moth] as number));

// ---------- the stage ----------
export const RULER = Object.freeze({ x0: 100, x1: 860, y: 370 });
export const rulerX = (level: number, value: number) => {
  const { minimum, maximum } = huntOf(level).scale;
  const from = huntOf(level).kind === "cave" ? 0 : minimum;
  return RULER.x0 + ((value - from) / (maximum - from)) * (RULER.x1 - RULER.x0);
};
const valueAt = (level: number, x: number) => {
  const { maximum, minimum } = huntOf(level).scale;
  const from = huntOf(level).kind === "cave" ? 0 : minimum;
  return from + ((x - RULER.x0) / (RULER.x1 - RULER.x0)) * (maximum - from);
};

export interface BatState {
  readonly kind: Hunt["kind"];
  readonly marker: number;
  readonly caught: number;
  readonly misses: number;
  /** When the last click went out; null before the first click for this moth. */
  readonly clickedAt: number | null;
  readonly lastMiss: number | null;
  readonly dragging: boolean;
  readonly holdFor: number;
  readonly clicks: number;
  readonly tones: readonly ArcadeTone[];
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createBat(level: number): BatState {
  return { kind: huntOf(level).kind, marker: huntOf(level).scale.start, caught: 0, misses: 0, clickedAt: null, lastMiss: null, dragging: false, holdFor: 0, clicks: 0, tones: [], time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: BatState["events"], effect: SoundEffect): BatState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export const huntDone = (state: BatState, level: number) => state.caught >= huntOf(level).moths.length;

export function stepBat(state: BatState, input: ArcadeInput, dt: number, level: number): BatState {
  const hunt = huntOf(level);
  const { minimum, maximum, step, within } = hunt.scale;
  const snap = (value: number) => +(Math.round(Math.min(maximum, Math.max(minimum, value)) / step) * step).toFixed(1);
  let { marker, caught, misses, clickedAt, lastMiss, dragging, holdFor, clicks, tones, events, fx, emissions } = state;
  const over = huntDone(state, level) || misses >= MISSES_ALLOWED;
  if (!over) {
    const down = (id: string) => input.held.has(id) || input.pressed.has(id);
    const way = (down("farther") ? 1 : 0) - (down("nearer") ? 1 : 0);
    if (way === 0) holdFor = 0;
    else {
      marker = snap(marker + way * holdSteps(holdFor, dt, 5) * step);
      holdFor += dt;
    }
    const pointer = input.pointer;
    if (input.pressed.has(POINTER_DOWN) && pointer && pointer.y > 130 && pointer.y < RULER.y + 40) dragging = true;
    if (dragging && pointer?.down) marker = snap(valueAt(level, pointer.x));
    if (input.pressed.has("click")) {
      clickedAt = state.time;
      clicks += 1;
      tones = [...tones, { id: clicks, frequency: 1800, seconds: 0.05, type: "square" as const }].slice(-4);
    }
    if (input.pressed.has("pounce")) {
      const off = marker - answerFor(level, caught);
      if (Math.abs(off) <= within) {
        caught += 1;
        clickedAt = null;
        lastMiss = null;
        events = addEvent(events, "catch");
        emissions += 1;
        const x = hunt.kind === "thermometer" ? RULER.x1 : rulerX(level, marker);
        fx = emitParticles(fx, { x, y: 270, count: 22, speed: 220, direction: 0, spread: Math.PI * 2, life: 1.2, size: 8, colours: ["#ffd23f", "#b197fc", "#ffffff"], shape: "star" }, createRandom(emissions * 7919 + level));
      } else {
        misses += 1;
        lastMiss = off;
        events = addEvent(events, misses >= MISSES_ALLOWED ? "lose" : "bounce");
      }
    }
  }
  if (input.pressed.has(POINTER_UP) || !input.pointer?.down) dragging = false;
  // The echo comes back: a soft second chirp once the clock has run.
  if (clickedAt !== null && state.time - clickedAt < ECHO_SHOW && state.time + dt - clickedAt >= ECHO_SHOW) {
    clicks += 1;
    tones = [...tones, { id: clicks, frequency: 1500, seconds: 0.08, type: "sine" as const }].slice(-4);
  }
  return { kind: hunt.kind, marker, caught, misses, clickedAt, lastMiss, dragging, holdFor, clicks, tones, time: state.time + dt, fx: stepParticles(fx, dt, 120, 0.8), emissions, events };
}

const unit = (level: number) => (huntOf(level).kind === "thermometer" ? "°C" : "m");

function verdict(state: BatState, level: number) {
  const hunt = huntOf(level);
  if (huntDone(state, level)) {
    const message = hunt.kind === "cave" ? `Crunch! All ${hunt.moths.length} moths caught with ${state.misses} miss${state.misses === 1 ? "" : "es"}.` : hunt.kind === "wall" ? `Spot on: the wall is ${hunt.moths[0]!.toFixed(0)} m away.` : `Right: the air is about ${hunt.celsius.toFixed(0)} °C.`;
    return { status: "won" as const, message };
  }
  if (state.misses >= MISSES_ALLOWED) return { status: "lost" as const, message: hunt.kind === "cave" ? "The moths flew away. Remember: the echo travels there and back." : "Not this time. The echo travels there and back, and warm air carries sound faster." };
  if (state.lastMiss !== null) {
    if (hunt.kind === "thermometer") return { status: "playing" as const, message: state.lastMiss > 0 ? "Too warm: sound isn't that fast today." : "Too cold: sound is faster than that today." };
    return { status: "playing" as const, message: state.lastMiss > 0 ? "Whoosh! You flew past it: it is nearer." : "Too short! It is farther away." };
  }
  return { status: "playing" as const, message: state.clickedAt === null ? "Click to send a sound and start the echo clock." : "Read the clock, set the marker and pounce." };
}

export const batNightHunt: ArcadeRules<BatState> = {
  id: "bat-night-hunt",
  title: "Bat Night Hunt",
  worldId: "waves",
  host: "bubbles",
  theme: "night",
  music: "night",
  howToPlay: "Press Click (↑ or K) and watch the echo clock. Drag the marker (← →) to where the moth must be, then Pounce (Space). Three misses and the hunt is over.",
  levels: HUNTS.map((hunt) => ({ id: hunt.id, title: hunt.title, goal: hunt.goal })),
  actions: [
    { id: "nearer", label: "Nearer", keys: ["ArrowLeft"], hold: true, touchButton: true },
    { id: "click", label: "Click!", keys: ["ArrowUp", "k", "K"], touchButton: true },
    { id: "farther", label: "Farther", keys: ["ArrowRight"], hold: true, touchButton: true },
    { id: "pounce", label: "Pounce", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBat,
  step: stepBat,
  verdict,
  stars: (state) => (state.misses === 0 ? 3 : state.misses === 1 ? 2 : 1),
  hud: (state, level) => ({ lives: MISSES_ALLOWED - state.misses, maxLives: MISSES_ALLOWED, goal: { done: state.caught, total: huntOf(level).moths.length, label: huntOf(level).kind === "cave" ? "Moths" : "Echoes" } }),
  sounds: (state) => state.events,
  tones: (state) => state.tones,
  describe: (state, _input, level) => {
    const hunt = huntOf(level);
    const air = hunt.kind === "thermometer" ? `A wall ${THERMOMETER_WALL} metres away.` : `Air at ${hunt.celsius} degrees Celsius.`;
    const echo = state.clickedAt !== null && !huntDone(state, level) ? `The echo returned after ${(mothEcho(level, state.caught) * 1000).toFixed(1)} milliseconds.` : "No echo yet.";
    return `${air} ${state.caught} of ${hunt.moths.length} found. ${echo} The marker is at ${state.marker} ${unit(level) === "m" ? "metres" : "degrees"}.`;
  },
  science: {
    idea: "Your click flies out, bounces off and flies back, so it covers the distance twice. Warmer air passes sound along faster (about 0.6 m/s for every °C), so an echo can also measure how warm the air is.",
    formula: "distance = speed × echo time ÷ 2.  v = √(γRT/M): 331 m/s at 0 °C, 343 m/s at 20 °C.",
    explain: (state, level) => {
      const hunt = huntOf(level);
      const items = [];
      if (hunt.kind !== "thermometer") items.push({ label: "Speed of sound", value: `${soundSpeedAt(level).toFixed(1)} m/s at ${hunt.celsius} °C` });
      else items.push({ label: "Wall", value: `${THERMOMETER_WALL} m away` });
      items.push({ label: "Echo", value: state.clickedAt !== null && !huntDone(state, level) ? `${(mothEcho(level, state.caught) * 1000).toFixed(1)} ms` : "click to listen" });
      if (hunt.wall !== null) items.push({ label: "Wall echo", value: state.clickedAt !== null ? `${(calculateEchoDelay(hunt.wall, soundSpeedAt(level)) * 1000).toFixed(1)} ms` : "—" });
      items.push({ label: "Your marker", value: `${state.marker} ${unit(level)}` });
      return items;
    },
    assumptions: `Dry air as an ideal gas, still targets and echoes straight back along the same path. A pounce catches a moth within ${CATCH_WITHIN} m; the echo puzzles allow a little more. The echo clock runs slowed down: its numbers are the real delay.`,
  },
};
