import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateCollisionVelocities, calculateRunOutDistance } from "../../../physics/mechanics";

/**
 * Domino Rally (ROADMAP task 281): drag a ball up the ramp, or take one from the rack, and let it go. Its height
 * becomes speed, its momentum passes along a row of blocks, and friction stops the last block, which must come to
 * rest in the bell zone. The model is the one of the 2D game it replaces; the ten rallies keep their order.
 */

export const RAMP_ANGLE = 30;
const RESTITUTION = 0.9;
export const BLOCK_FRICTION = 0.3;
/** Time the animation spends on the ball rolling and the bumps before the last block slides. */
export const ROLL_SECONDS = 0.5;

interface Rally { readonly title: string; readonly goal: string; readonly blocks: number; readonly blockKg: number; readonly bellFrom: number; readonly bellTo: number; readonly fixedHeight?: number }
export const RALLIES: readonly Rally[] = [
  { title: "Ring the bell", goal: "Let the ball roll down, hit the block and slide it into the bell zone (1.5–2 m).", blocks: 1, blockKg: 0.2, bellFrom: 1.5, bellTo: 2 },
  { title: "Three in a row", goal: "The ball hits three blocks in a row. Each bump loses a little energy. Ring the bell 2–2.5 m away.", blocks: 3, blockKg: 0.2, bellFrom: 2, bellTo: 2.5 },
  { title: "The heavy block", goal: "The ramp is fixed at 0.8 m and the block weighs 0.5 kg. Pick the ball's mass to ring the bell 1–1.4 m away.", blocks: 1, blockKg: 0.5, bellFrom: 1, bellTo: 1.4, fixedHeight: 0.8 },
  { title: "Gentle tap", goal: "The bell is very close this time: 0.3–0.45 m. A low ramp is enough.", blocks: 1, blockKg: 0.2, bellFrom: 0.3, bellTo: 0.45 },
  { title: "Long chain", goal: "Five blocks in a row. Every bump loses a little energy. Ring the bell 1.5–1.9 m away.", blocks: 5, blockKg: 0.2, bellFrom: 1.5, bellTo: 1.9 },
  { title: "Light block", goal: "A light 0.1 kg block shoots off fast when the heavier ball hits it. Ring the bell 2.5–3 m away.", blocks: 1, blockKg: 0.1, bellFrom: 2.5, bellTo: 3 },
  { title: "Heavy chain", goal: "The ramp is fixed at 1 m and two heavy 0.4 kg blocks wait. Pick the ball's mass to ring the bell 0.8–1.1 m away.", blocks: 2, blockKg: 0.4, bellFrom: 0.8, bellTo: 1.1, fixedHeight: 1 },
  { title: "Feather ball", goal: "A tall 1.2 m ramp, a 0.3 kg block and a bell only 0.5–0.7 m away. Choose a light ball!", blocks: 1, blockKg: 0.3, bellFrom: 0.5, bellTo: 0.7, fixedHeight: 1.2 },
  { title: "Ten dominoes", goal: "Ten blocks! Each bump keeps 95 % of the speed. Ring the bell 1–1.3 m away.", blocks: 10, blockKg: 0.2, bellFrom: 1, bellTo: 1.3 },
  { title: "Grand rally", goal: "Six heavier blocks and a bell 1.2–1.5 m away. How high must the ramp be?", blocks: 6, blockKg: 0.25, bellFrom: 1.2, bellTo: 1.5 },
];

export interface RallyResult {
  readonly ballSpeed: number;
  readonly blockSpeed: number;
  readonly slide: number;
}

/** Ball speed at the foot of a frictionless ramp, then a chain of 1-D collisions, then friction. */
export function runRally(level: number, height: number, ballKg: number): RallyResult {
  const rally = RALLIES[level] as Rally;
  const ballSpeed = Math.sqrt(2 * STANDARD_GRAVITY * height);
  let speed = calculateCollisionVelocities(ballKg, ballSpeed, rally.blockKg, 0, RESTITUTION).velocityB;
  for (let i = 1; i < rally.blocks; i += 1) {
    speed = calculateCollisionVelocities(rally.blockKg, speed, rally.blockKg, 0, RESTITUTION).velocityB;
  }
  return { ballSpeed, blockSpeed: speed, slide: calculateRunOutDistance(speed, BLOCK_FRICTION) };
}

/** The balls in the rack, kg, for the rallies whose ramp height is fixed. */
export const BALL_RACK = Object.freeze([0.05, 0.07, 0.1, 0.13, 0.17, 0.22, 0.3, 0.45]);
export const DEFAULT_BALL = 0.2;
export const MIN_HEIGHT = 0.1;
export const MAX_HEIGHT = 1.5;
export const HEIGHT_STEP = 0.02;

// The stage: the foot of the ramp and the floor, in pixels.
export const PX_PER_M = 150;
export const FOOT_X = 420;
export const FLOOR_Y = 440;
export const BLOCKS_FROM = 0.3;
export const BLOCK_SPACING = 0.12;
export const rampTop = (height: number) => ({ x: FOOT_X - (height / Math.tan((RAMP_ANGLE * Math.PI) / 180)) * PX_PER_M, y: FLOOR_Y - height * PX_PER_M });
export const rackSpot = (index: number) => ({ x: 110 + index * 105, y: 505 });
/** Where the last block waits before it is hit. */
export const lastBlockX = (level: number) => FOOT_X + (BLOCKS_FROM + (rallyOf(level).blocks - 1) * BLOCK_SPACING) * PX_PER_M;

export const rallyOf = (level: number): Rally => RALLIES[Math.min(RALLIES.length - 1, Math.max(0, level))] as Rally;

export interface RallyState {
  readonly level: number;
  readonly height: number;
  readonly ball: number;
  readonly dragging: boolean;
  readonly released: boolean;
  readonly time: number;
  readonly result: RallyResult | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const slideTime = (result: RallyResult) => result.blockSpeed / (BLOCK_FRICTION * STANDARD_GRAVITY);
export const slideAt = (result: RallyResult, t: number) => result.blockSpeed * t - 0.5 * BLOCK_FRICTION * STANDARD_GRAVITY * t * t;
/** How far the last block has slid by now, m. */
export const slid = (state: RallyState): number => (state.result && state.time > ROLL_SECONDS ? slideAt(state.result, Math.min(state.time - ROLL_SECONDS, slideTime(state.result))) : 0);

export function createRally(level: number): RallyState {
  return { level, height: rallyOf(level).fixedHeight ?? 0.3, ball: rallyOf(level).fixedHeight ? 0.1 : DEFAULT_BALL, dragging: false, released: false, time: 0, result: null, events: [] };
}

function addEvent(events: RallyState["events"], effect: SoundEffect): RallyState["events"] {
  return [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8);
}

const clampHeight = (height: number) => Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height)) * 100) / 100;

export function stepRally(state: RallyState, input: ArcadeInput, dt: number, level: number): RallyState {
  const rally = rallyOf(level);
  if (state.released) {
    const time = state.time + dt;
    let events = state.events;
    if (state.time < ROLL_SECONDS && time >= ROLL_SECONDS) events = addEvent(events, "bounce");
    const end = ROLL_SECONDS + slideTime(state.result!);
    if (state.time < end && time >= end) events = addEvent(events, state.result!.slide >= rally.bellFrom && state.result!.slide <= rally.bellTo ? "star" : "pop");
    return { ...state, time, events };
  }
  let { height, ball, dragging, events } = state;
  const pointer = input.pointer;
  if (rally.fixedHeight === undefined) {
    if (input.pressed.has("up")) height = clampHeight(height + HEIGHT_STEP);
    if (input.pressed.has("down")) height = clampHeight(height - HEIGHT_STEP);
    // Press anywhere above the ramp and drag up or down to carry the ball there.
    if (input.pressed.has(POINTER_DOWN) && pointer && pointer.x < FOOT_X + 20) dragging = true;
    if (dragging && pointer) height = clampHeight((FLOOR_Y - pointer.y) / PX_PER_M);
    if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  } else {
    const at = BALL_RACK.indexOf(ball);
    if (input.pressed.has("heavier")) ball = BALL_RACK[Math.min(BALL_RACK.length - 1, at + 1)]!;
    if (input.pressed.has("lighter")) ball = BALL_RACK[Math.max(0, at - 1)]!;
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const picked = BALL_RACK.findIndex((_, i) => Math.hypot(rackSpot(i).x - pointer.x, rackSpot(i).y - pointer.y) < 45);
      if (picked >= 0) ball = BALL_RACK[picked]!;
    }
  }
  if (ball !== state.ball) events = addEvent(events, "tap");
  const next = { ...state, height, ball, dragging, events };
  if (!input.pressed.has("go")) return next;
  return { ...next, dragging: false, released: true, time: 0, result: runRally(level, height, ball), events: addEvent(events, "whoosh") };
}

export function rallyVerdict(state: RallyState, level: number) {
  const rally = rallyOf(level);
  if (!state.result) return { status: "playing" as const, message: rally.fixedHeight ? "Pick a ball from the rack, then release it." : "Drag the ball up the ramp, then release it." };
  if (state.time < ROLL_SECONDS + slideTime(state.result)) return { status: "playing" as const, message: "Here it goes…" };
  const slide = state.result.slide;
  if (slide >= rally.bellFrom && slide <= rally.bellTo) return { status: "won" as const, message: `Ding! The block slid ${slide.toFixed(2)} m and rang the bell.` };
  return { status: "lost" as const, message: slide < rally.bellFrom ? `The block stopped after ${slide.toFixed(2)} m, short of the bell. More energy!` : `The block slid ${slide.toFixed(2)} m, past the bell. Less energy!` };
}

export const dominoRally: ArcadeRules<RallyState> = {
  id: "domino-rally",
  title: "Domino Rally",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the ball up or down the ramp (keys: Up and Down), or tap a ball in the rack (Left and Right), then press Release (Space). The last block must stop on the green bell zone.",
  levels: RALLIES.map((rally, index) => ({ id: `rally-${index + 1}`, title: rally.title, goal: rally.goal })),
  actions: [
    { id: "down", label: "▼ Lower", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "up", label: "▲ Higher", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "lighter", label: "Lighter ball", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "heavier", label: "Heavier ball", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "go", label: "Release!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Set up your ball, then tap the floor where you think the last block will stop with a 0.2 kg ball on a 0.6 m ramp (or on this level's ramp, where the height is fixed).",
    start: { x: 700, y: FLOOR_Y },
    goodWithin: 45,
    answer: (_state, level) => ({ x: Math.min(940, lastBlockX(level) + runRally(level, rallyOf(level).fixedHeight ?? 0.6, DEFAULT_BALL).slide * PX_PER_M), y: FLOOR_Y }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createRally,
  step: stepRally,
  verdict: rallyVerdict,
  stars: (state, level, goodGuess) => {
    const rally = rallyOf(level);
    const middle = (rally.bellFrom + rally.bellTo) / 2;
    const off = Math.abs((state.result?.slide ?? 0) - middle) / ((rally.bellTo - rally.bellFrom) / 2);
    return Math.min(3, (off <= 0.3 ? 3 : off <= 0.7 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => (rallyOf(level).fixedHeight ? { meter: { label: "Ball", value: state.ball / 0.45, text: `${state.ball} kg` } } : { meter: { label: "Height", value: state.height / MAX_HEIGHT, text: `${state.height.toFixed(2)} m` } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const rally = rallyOf(level);
    const set = `A ${state.ball} kilogram ball ${state.height.toFixed(2)} metres up the ramp, ${rally.blocks} block${rally.blocks > 1 ? "s" : ""} of ${rally.blockKg} kilograms, bell zone ${rally.bellFrom} to ${rally.bellTo} metres.`;
    return `${rally.title}. ${set} ${state.result ? `The last block slides ${state.result.slide.toFixed(2)} metres.` : "Not released yet."}`;
  },
  science: {
    idea: "On the ramp the ball's height energy becomes speed. When it hits a block, momentum passes from the ball to the block, and a heavier ball passes on more speed. Every bump loses a little energy, and friction finally stops the last block.",
    formula: "v = √(2gh).  Collision: momentum is kept, bounce-back speed = 0.9 × approach speed.  Slide: d = v² / (2μg).",
    explain: (state, level) => {
      const rally = rallyOf(level);
      const result = state.result;
      const items = [
        { label: "Ramp height and ball", value: `${state.height.toFixed(2)} m, ${state.ball} kg` },
        { label: "Blocks", value: `${rally.blocks} × ${rally.blockKg} kg` },
        { label: "Bell zone", value: `${rally.bellFrom}–${rally.bellTo} m` },
      ];
      if (result) items.push({ label: "Ball speed at the bottom", value: `${result.ballSpeed.toFixed(2)} m/s` }, { label: "Last block's speed", value: `${result.blockSpeed.toFixed(2)} m/s` }, { label: "Slide", value: `${result.slide.toFixed(2)} m` });
      return items;
    },
    assumptions: "A frictionless ramp with the ball treated as sliding (a rolling ball would be a little slower), head-on collisions with a coefficient of restitution of 0.9, blocks standing apart in a row, and kinetic friction μ = 0.3 for the last block on the floor. The chain of bumps is drawn in half a second; blocks and balls are drawn larger than life.",
  },
};
