import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { MEAN_PROMPT_NEUTRONS, createSourceNeutrons, lostIn, stepCore, type Box, type CoreLayout, type Neutron } from "../../physics/nuclear";

/**
 * Chain Reaction Pinball (ROADMAP task 206). Neutrons are the pinballs. When one hits a uranium bumper it may split
 * the nucleus, and the fission throws out two or three new neutrons (src/physics/nuclear/chainReaction.ts). If each
 * neutron makes more than one new neutron on average (k > 1) the glow grows; below one it fades. Slide the
 * control rods in and out to keep the glow steady and power the town, without a meltdown or letting the reactor go
 * out.
 */

export const CORE: Box = Object.freeze({ x0: 60, y0: 60, x1: 580, y1: 450 });
const SPEED = 170;
const BUMPER_R = 24;
/** Neutrons at the start, from a source in the middle. */
const SOURCE_NEUTRONS = 8;
/** More neutrons than this and the core overheats. */
export const MELTDOWN = 120;
const ROD_WIDTH = 16;
/** Rods slide in this fraction of their travel per second while held, and spring back out more slowly. */
const ROD_IN_SPEED = 1.6;
const ROD_OUT_SPEED = 0.7;
/** Fully inserted rods reach this fraction of the way down the core. */
const ROD_REACH = 0.7;
/** Fission rate is counted over this window, s. */
const POWER_WINDOW = 1;
export const ROD_BANKS = Object.freeze({ left: [175, 265], right: [375, 465] });

export interface ReactorLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Fuel bumper centres. */
  readonly fuel: readonly (readonly [number, number])[];
  readonly fissionChance: number;
  readonly gaps: CoreLayout["gaps"];
  /** Fissions per second the town needs: the green band. */
  readonly band: readonly [number, number];
  /** Seconds of power in the band to light the whole town. */
  readonly needed: number;
  readonly seconds: number;
}

const grid = (columns: readonly number[], rows: readonly number[]) => rows.flatMap((y, row) => columns.map((x) => [x + (row % 2 ? 22 : -22), y] as const));
const DRAIN = Object.freeze({ side: "bottom" as const, from: 280, to: 360 });

export const REACTOR_LEVELS: readonly ReactorLevel[] = Object.freeze([
  { id: "first-chain", title: "First chain", goal: "The glow grows by itself! Hold the rods in to keep the power in the green band.", fuel: grid([150, 320, 490], [140, 255, 370]), fissionChance: 0.4, gaps: [DRAIN], band: [5, 12], needed: 12, seconds: 60 },
  { id: "steady-hands", title: "Steady hands", goal: "A narrower band this time. Little taps on the rods!", fuel: grid([150, 320, 490], [140, 255, 370]), fissionChance: 0.45, gaps: [DRAIN], band: [6, 10], needed: 15, seconds: 60 },
  { id: "leaky-core", title: "Leaky core", goal: "Neutrons leak out of the sides here, so the glow grows more slowly.", fuel: grid([150, 320, 490], [140, 255, 370]), fissionChance: 0.5, gaps: [DRAIN, { side: "left", from: 200, to: 300 }, { side: "right", from: 200, to: 300 }], band: [5, 12], needed: 15, seconds: 70 },
  { id: "rich-fuel", title: "Rich fuel", goal: "Lots of uranium: this core grows fast. Stay alert!", fuel: grid([110, 230, 350, 470], [130, 230, 330, 420]), fissionChance: 0.3, gaps: [DRAIN], band: [8, 18], needed: 15, seconds: 60 },
  { id: "thin-fuel", title: "Thin fuel", goal: "Only a little uranium. Every neutron counts: use the rods gently.", fuel: grid([200, 440], [180, 330]), fissionChance: 0.6, gaps: [DRAIN], band: [3, 6], needed: 15, seconds: 60 },
  { id: "night-shift", title: "Night shift", goal: "The town needs a low, steady glow tonight.", fuel: grid([150, 320, 490], [140, 255, 370]), fissionChance: 0.45, gaps: [DRAIN], band: [3, 7], needed: 20, seconds: 70 },
  { id: "rush-hour", title: "Rush hour", goal: "Everyone's cooking dinner! Hold a high power without a meltdown.", fuel: grid([110, 230, 350, 470], [130, 230, 330, 420]), fissionChance: 0.3, gaps: [DRAIN], band: [14, 24], needed: 15, seconds: 60 },
  { id: "power-the-town", title: "Power the town", goal: "A whole evening of steady power. Show what you've learned!", fuel: grid([110, 230, 350, 470], [130, 230, 330, 420]), fissionChance: 0.3, gaps: [DRAIN, { side: "left", from: 180, to: 260 }], band: [8, 16], needed: 30, seconds: 90 },
]);

export const reactorLevelOf = (level: number): ReactorLevel => REACTOR_LEVELS[Math.min(REACTOR_LEVELS.length - 1, Math.max(0, level))] as ReactorLevel;

export function layoutOf(level: number): CoreLayout {
  const data = reactorLevelOf(level);
  return { bounds: CORE, fuel: data.fuel.map(([x, y]) => ({ x, y, r: BUMPER_R })), fissionChance: data.fissionChance, speed: SPEED, gaps: data.gaps };
}

/** The boxes filled by the rods of a bank inserted to `depth` (0–1 of the core height). */
export function rodBoxes(bank: "left" | "right", depth: number): Box[] {
  if (depth <= 0) return [];
  const bottom = CORE.y0 + depth * ROD_REACH * (CORE.y1 - CORE.y0);
  return ROD_BANKS[bank].map((x) => ({ x0: x - ROD_WIDTH / 2, y0: CORE.y0, x1: x + ROD_WIDTH / 2, y1: bottom }));
}

export interface ReactorState {
  readonly neutrons: readonly Neutron[];
  readonly seed: number;
  /** Banks being held in right now. */
  readonly rods: { readonly left: boolean; readonly right: boolean };
  /** Insertion depth of each bank, 0 (out) to 1 (in). */
  readonly depth: { readonly left: number; readonly right: number };
  readonly time: number;
  /** Times of recent fissions, for the power reading. */
  readonly recent: readonly number[];
  /** Neutrons born and lost over the last few seconds, for the k reading. */
  readonly window: readonly { readonly t: number; readonly born: number; readonly lost: number }[];
  readonly powered: number;
  readonly peakPower: number;
  readonly overloads: number;
  readonly ended: "meltdown" | "dark" | "time" | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createReactor(level: number): ReactorState {
  const layout = layoutOf(level);
  return {
    neutrons: createSourceNeutrons(layout, (CORE.x0 + CORE.x1) / 2, 200, SOURCE_NEUTRONS, 0.3),
    seed: 9973 * (level + 1),
    rods: { left: false, right: false },
    depth: { left: 0, right: 0 },
    time: 0,
    recent: [],
    window: [],
    powered: 0,
    peakPower: 0,
    overloads: 0,
    ended: null,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: ReactorState["events"], effect: SoundEffect): ReactorState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Fissions per second over the last second. */
export const powerOf = (state: ReactorState): number => state.recent.length / POWER_WINDOW;

/** k measured over the last few seconds, or null before there is enough to count. */
export function measuredK(state: ReactorState): number | null {
  const born = state.window.reduce((sum, w) => sum + w.born, 0);
  const lost = state.window.reduce((sum, w) => sum + w.lost, 0);
  return lost >= 8 ? born / lost : null;
}

const approach = (value: number, target: number, step: number) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));

export function stepReactor(state: ReactorState, input: ArcadeInput, dt: number, level: number): ReactorState {
  const data = reactorLevelOf(level);
  if (state.ended || state.powered >= data.needed) return state;
  let { events, fx, emissions, overloads } = state;
  const pointer = input.pointer;
  // Like pinball flippers: hold a side to push that bank of rods in; let go and it springs back out.
  const touching = pointer?.down && pointer.x >= CORE.x0 && pointer.x <= CORE.x1 && pointer.y >= CORE.y0 - 40 && pointer.y <= CORE.y1 + 40;
  const middle = (CORE.x0 + CORE.x1) / 2;
  const rods = { left: input.held.has("left-rods") || Boolean(touching && pointer.x < middle), right: input.held.has("right-rods") || Boolean(touching && pointer.x >= middle) };
  if ((rods.left && !state.rods.left) || (rods.right && !state.rods.right)) events = addEvent(events, "tap");
  const slide = (now: number, held: boolean) => approach(now, held ? 1 : 0, (held ? ROD_IN_SPEED : ROD_OUT_SPEED) * dt);
  const depth = { left: slide(state.depth.left, rods.left), right: slide(state.depth.right, rods.right) };
  const { state: core, tally } = stepCore(layoutOf(level), { neutrons: state.neutrons, seed: state.seed }, [...rodBoxes("left", depth.left), ...rodBoxes("right", depth.right)], dt);
  const time = state.time + dt;
  const recent = [...state.recent.filter((t) => t > time - POWER_WINDOW), ...tally.flashes.map(() => time)];
  const window = [...state.window.filter((w) => w.t > time - 3), { t: time, born: tally.born, lost: lostIn(tally) }];
  for (const flash of tally.flashes.slice(0, 3)) {
    emissions += 1;
    fx = emitParticles(fx, { x: flash.x, y: flash.y, count: 6, speed: 120, spread: Math.PI * 2, life: 0.4, size: 5, colours: ["#ffd23f", "#ff9f43", "#ffffff"], shape: "spark" }, createRandom(emissions * 7919 + level));
  }
  if (tally.fissions > 0 && Math.floor(time * 4) !== Math.floor(state.time * 4)) events = addEvent(events, "pop");
  const power = recent.length / POWER_WINDOW;
  const inBand = power >= data.band[0] && power <= data.band[1];
  const powered = state.powered + (inBand && time > POWER_WINDOW ? dt : 0);
  if (power > data.band[1] * 1.5 && state.recent.length / POWER_WINDOW <= data.band[1] * 1.5) overloads += 1;
  let ended: ReactorState["ended"] = null;
  if (core.neutrons.length > MELTDOWN) ended = "meltdown";
  else if (core.neutrons.length === 0) ended = "dark";
  else if (time >= data.seconds && powered < data.needed) ended = "time";
  if (ended) events = addEvent(events, "lose");
  else if (powered >= data.needed) events = addEvent(events, "win");
  return { neutrons: core.neutrons, seed: core.seed, rods, depth, time, recent, window, powered, peakPower: Math.max(state.peakPower, power), overloads, ended, fx: stepParticles(fx, dt, 0, 2), emissions, events };
}

function verdict(state: ReactorState, level: number) {
  const data = reactorLevelOf(level);
  if (state.powered >= data.needed) return { status: "won" as const, message: `The whole town is lit! Power held at ${data.band[0]}–${data.band[1]} fissions a second.` };
  if (state.ended === "meltdown") return { status: "lost" as const, message: `Meltdown alarm! Over ${MELTDOWN} neutrons: each one made more than one new neutron (k > 1) for too long. Hold the rods in sooner.` };
  if (state.ended === "dark") return { status: "lost" as const, message: "The reactor went dark: every neutron was lost before it could split another nucleus (k < 1). Let the rods out sooner." };
  if (state.ended === "time") return { status: "lost" as const, message: `The evening is over: the town got ${Math.round((state.powered / data.needed) * 100)} % of its power.` };
  const power = powerOf(state);
  if (power > data.band[1]) return { status: "playing" as const, message: "Too bright! Hold the rods in to soak up neutrons." };
  if (power < data.band[0] && state.time > POWER_WINDOW) return { status: "playing" as const, message: "Too dim. Let the rods out so more neutrons can split uranium." };
  return { status: "playing" as const, message: state.time > POWER_WINDOW ? "Steady glow. The town has power!" : data.goal };
}

// ---------- drawing ----------

const POWER_METER = Object.freeze({ x: 640, y0: 90, y1: 330 });
/** Highest power the meter shows. */
const meterTop = (data: ReactorLevel) => data.band[1] * 2;
export const K_SPOTS = Object.freeze({ grows: { x: 840, y: 150 }, fades: { x: 840, y: 290 } });
export const meterY = (data: ReactorLevel, power: number) => POWER_METER.y1 - (Math.min(meterTop(data), power) / meterTop(data)) * (POWER_METER.y1 - POWER_METER.y0);

/** The reactor after `seconds` with nobody touching the rods (runs are seeded, so this is exact). */
export function untouched(level: number, seconds: number): ReactorState {
  const idle: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
  let state = createReactor(level);
  for (let i = 0; i < Math.round(seconds * 60); i += 1) state = stepReactor(state, idle, 1 / 60, level);
  return state;
}

function drawReactor(context: CanvasRenderingContext2D, state: ReactorState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const data = reactorLevelOf(level);
  const layout = layoutOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 500, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  context.fillStyle = "#2b2f45";
  context.fillRect(0, 470, STAGE_WIDTH, STAGE_HEIGHT - 470);
  const power = powerOf(state);
  // The core: a pool glowing blue with the fission rate (Cherenkov-style glow).
  const glow = Math.min(1, power / meterTop(data));
  context.fillStyle = `rgb(${Math.round(20 + 40 * glow)} ${Math.round(40 + 120 * glow)} ${Math.round(90 + 160 * glow)})`;
  context.beginPath();
  context.roundRect(CORE.x0 - 8, CORE.y0 - 8, CORE.x1 - CORE.x0 + 16, CORE.y1 - CORE.y0 + 16, 20);
  context.fill();
  context.strokeStyle = "#c9d1e0";
  context.lineWidth = 6;
  context.stroke();
  // Gaps where neutrons leak out.
  context.strokeStyle = "#1d2440";
  context.lineWidth = 8;
  for (const gap of layout.gaps) {
    context.beginPath();
    if (gap.side === "bottom") {
      context.moveTo(gap.from, CORE.y1 + 8);
      context.lineTo(gap.to, CORE.y1 + 8);
    } else if (gap.side === "top") {
      context.moveTo(gap.from, CORE.y0 - 8);
      context.lineTo(gap.to, CORE.y0 - 8);
    } else {
      const x = gap.side === "left" ? CORE.x0 - 8 : CORE.x1 + 8;
      context.moveTo(x, gap.from);
      context.lineTo(x, gap.to);
    }
    context.stroke();
  }
  drawLabel(context, "leak", (DRAIN.from + DRAIN.to) / 2, CORE.y1 + 30, "night");
  // Uranium bumpers.
  for (const fuel of layout.fuel) {
    context.fillStyle = "#3ed65a";
    context.beginPath();
    context.arc(fuel.x, fuel.y, fuel.r, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = "#1d6b2c";
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = "#0f3018";
    context.font = "800 11px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("U-235", fuel.x, fuel.y + 1);
  }
  // Control rods.
  for (const bank of ["left", "right"] as const) {
    const boxes = rodBoxes(bank, Math.max(0.04, state.depth[bank]));
    for (const box of boxes) {
      context.fillStyle = "#4a5578";
      context.fillRect(box.x0, box.y0 - 30, box.x1 - box.x0, box.y1 - box.y0 + 30);
      context.fillStyle = "#8fa3c8";
      context.fillRect(box.x0 + 3, box.y0 - 30, 4, box.y1 - box.y0 + 30);
    }
    drawLabel(context, `${bank === "left" ? "Left" : "Right"} rods ${Math.round(state.depth[bank] * 100)} %`, bank === "left" ? 190 : 450, CORE.y1 + 30, "night");
  }
  // Neutrons.
  context.fillStyle = "#ffffff";
  for (const neutron of state.neutrons) {
    context.beginPath();
    context.arc(neutron.x, neutron.y, 5, 0, 2 * Math.PI);
    context.fill();
  }
  drawParticles(context, state.fx);

  // Power meter with the green band.
  const yOf = (value: number) => meterY(data, value);
  context.fillStyle = "rgb(255 255 255 / 20%)";
  context.fillRect(POWER_METER.x - 16, POWER_METER.y0, 32, POWER_METER.y1 - POWER_METER.y0);
  context.fillStyle = "rgb(62 214 165 / 55%)";
  context.fillRect(POWER_METER.x - 16, yOf(data.band[1]), 32, yOf(data.band[0]) - yOf(data.band[1]));
  context.fillStyle = power > data.band[1] ? "#ff6b5a" : power < data.band[0] ? "#8fa3c8" : "#3ed6a5";
  context.fillRect(POWER_METER.x - 8, yOf(power), 16, POWER_METER.y1 - yOf(power));
  drawLabel(context, `${power.toFixed(0)} fissions/s`, POWER_METER.x, POWER_METER.y1 + 24, "night");
  // k reading and the grow/fade marks used by the guess.
  const k = measuredK(state);
  drawLabel(context, "k > 1: grows", K_SPOTS.grows.x, K_SPOTS.grows.y, "night");
  drawLabel(context, "k < 1: fades", K_SPOTS.fades.x, K_SPOTS.fades.y, "night");
  drawLabel(context, k === null ? "k = …" : `k ≈ ${k.toFixed(2)}`, K_SPOTS.grows.x, (K_SPOTS.grows.y + K_SPOTS.fades.y) / 2, "night");
  drawLabel(context, `${state.neutrons.length} neutrons`, K_SPOTS.grows.x, K_SPOTS.grows.y - 50, "night");
  // The town lights up as power is delivered.
  const lit = Math.floor((state.powered / data.needed) * 8);
  for (let i = 0; i < 8; i += 1) {
    const x = 640 + i * 36;
    context.fillStyle = "#2b2f45";
    context.fillRect(x, 400 - (i % 3) * 14, 28, 60 + (i % 3) * 14);
    context.fillStyle = i < lit ? "#ffd23f" : "#4a5578";
    context.fillRect(x + 8, 414 - (i % 3) * 14, 12, 12);
  }
  drawLabel(context, `Town ${Math.round(Math.min(1, state.powered / data.needed) * 100)} % powered`, 780, 372, "night");
  drawWrappedLabel(context, verdict(state, level).message, 320, 522, "night", 70);
  drawArt(context, characterPicture("nova", state.ended ? "oops" : state.powered >= data.needed ? "happy" : power > data.band[1] ? "surprised" : "idle"), 700, 60, 70);
}

export const chainReactionPinball: ArcadeGameDefinition<ReactorState> = {
  id: "chain-reaction-pinball",
  title: "Chain Reaction Pinball",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Like pinball flippers: hold the left or right half of the reactor (or the Left rods and Right rods buttons) to push that bank of control rods in. Let go and they spring back out. Keep the power in the green band. Keys: hold the Left and Right arrows.",
  levels: REACTOR_LEVELS.map((data) => ({ id: data.id, title: data.title, goal: data.goal })),
  actions: [
    { id: "left-rods", label: "Left rods", keys: ["ArrowLeft", "a", "A", "z", "Z"], hold: true, touchButton: true },
    { id: "right-rods", label: "Right rods", keys: ["ArrowRight", "d", "D", "m", "M"], hold: true, touchButton: true },
  ],
  guess: {
    prompt: "If you don't touch the rods, where will the power meter be after 3 seconds? Tap that height on the meter.",
    start: { x: POWER_METER.x, y: (POWER_METER.y0 + POWER_METER.y1) / 2 },
    goodWithin: 30,
    answer: (_state, level) => ({ x: POWER_METER.x, y: meterY(reactorLevelOf(level), powerOf(untouched(level, 3))) }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createReactor,
  step: stepReactor,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, 1 + (state.overloads === 0 ? 1 : 0) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const data = reactorLevelOf(level);
    return {
      goal: { done: Math.floor(state.powered), total: data.needed, label: "Seconds powered" },
      meter: { label: "Neutrons", value: Math.min(1, state.neutrons.length / MELTDOWN), text: `${state.neutrons.length} of ${MELTDOWN}` },
    };
  },
  draw: drawReactor,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const data = reactorLevelOf(level);
    const k = measuredK(state);
    return `${state.neutrons.length} neutrons in the core. Power ${powerOf(state).toFixed(0)} fissions a second; the town needs ${data.band[0]} to ${data.band[1]}. Left rods ${state.rods.left ? "in" : "out"}, right rods ${state.rods.right ? "in" : "out"}. ${k === null ? "" : `k is about ${k.toFixed(2)}. `}Town ${Math.round(Math.min(1, state.powered / data.needed) * 100)} percent powered.`;
  },
  science: {
    idea: "When a neutron splits a uranium-235 nucleus, two or three new neutrons fly out. If, on average, each neutron leads to more than one new one (k > 1), the reaction grows; less than one (k < 1), it dies away. Control rods soak up neutrons, so sliding them in lowers k.",
    formula: "k = neutrons born ÷ neutrons lost.  Each fission releases ν ≈ 2.4 neutrons and about 200 MeV.  Power ∝ fissions per second.",
    explain: (state, level) => {
      const data = reactorLevelOf(level);
      const k = measuredK(state);
      const lost = state.window.reduce((sum, w) => sum + w.lost, 0);
      return [
        { label: "Neutrons now", value: `${state.neutrons.length} (meltdown above ${MELTDOWN})` },
        { label: "Power", value: `${powerOf(state).toFixed(0)} fissions/s (band ${data.band[0]}–${data.band[1]}, highest ${state.peakPower.toFixed(0)})` },
        { label: "k, last 3 s", value: k === null ? "not enough neutrons yet" : `${k.toFixed(2)} (from ${lost} lost neutrons)` },
        { label: "Neutrons per fission", value: `${MEAN_PROMPT_NEUTRONS.toFixed(2)} on average (0 to 6, measured for U-235)` },
        { label: "Chance a hit splits the nucleus", value: `${Math.round(data.fissionChance * 100)} %` },
      ];
    },
    assumptions: "A cartoon reactor: neutrons all fly at one speed in a flat box, and a hit on a fuel bumper splits it with a fixed chance (otherwise the neutron bounces off). Each fission gives 0–6 neutrons with the measured chances for uranium-235. All neutrons here are prompt; in a real reactor about 0.65 % arrive seconds later, which slows everything down enough to control. A real reactor runs at about 10¹⁹ fissions a second, not a dozen, and the fuel, moderator and water are left out.",
  },
};
