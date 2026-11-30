import { drawBackdrop, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { basketArt, beanbagArt } from "../../game-engine/arcade/art/sprites";
import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../physics/core";
import { advanceProjectile, calculateCentripetalForce, calculateTangentialVelocity, type ProjectileState } from "../../physics/mechanics";

/**
 * Sling Toss Festival (ROADMAP task 178). Hold to whirl a beanbag in a sling, let go to throw.
 * While it whirls, the sling must pull it towards the hand with F = m v²/r (shown as the "hand
 * pull" meter). Let go and nothing pulls it round any more: it leaves along the tangent,
 * v = ω r (sin φ, −cos φ), and flies as a projectile (src/physics/mechanics/circular.ts).
 *
 * World units: metres, the hand at (2, 1.6), ground at y = 0. Whirling is clockwise.
 */

const PX_PER_M = 42;
const ORIGIN_X = 40;
const GROUND_Y = 470;
export const HAND = Object.freeze({ x: 2, y: 1.6 });
export const SLING_RADIUS = 0.9;
export const BAG_MASS = 0.15;
const RIM_HEIGHT = 0.6;
/** How fast the whirl speeds up while held, rad/s². */
const WHIRL_ACCELERATION = 9;
const SETTLE_SECONDS = 1;

export const toStage = (x: number, y: number) => ({ x: ORIGIN_X + x * PX_PER_M, y: GROUND_Y - y * PX_PER_M });

interface Basket {
  readonly x: number;
  readonly width: number;
  /** Cart movement: amplitude (m) and period (s); 0 for a still basket. */
  readonly sway?: number;
  readonly period?: number;
}

export interface Stall {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Fastest whirl the sling allows, rad/s. */
  readonly maxSpin: number;
  readonly baskets: readonly Basket[];
  readonly bags: number;
}

export const STALLS: readonly Stall[] = Object.freeze([
  { id: "big-basket", title: "Big basket", goal: "Toss a beanbag into the basket.", maxSpin: 10, baskets: [{ x: 8, width: 1.6 }], bags: 5 },
  { id: "farther", title: "Farther away", goal: "A basket further away. Whirl fast!", maxSpin: 12, baskets: [{ x: 12, width: 1.4 }], bags: 5 },
  { id: "close-one", title: "Close one", goal: "This basket is close. Gently does it.", maxSpin: 10, baskets: [{ x: 4.5, width: 1.3 }], bags: 5 },
  { id: "two-baskets", title: "Two baskets", goal: "One bag in each basket.", maxSpin: 11, baskets: [{ x: 6, width: 1.3 }, { x: 11, width: 1.3 }], bags: 6 },
  { id: "on-a-cart", title: "On a cart", goal: "The basket rides a cart. Time it!", maxSpin: 11, baskets: [{ x: 10, width: 1.4, sway: 2, period: 6 }], bags: 5 },
  { id: "small-basket", title: "Small basket", goal: "A tiny basket. Steady hands!", maxSpin: 11, baskets: [{ x: 9.5, width: 0.9 }], bags: 6 },
  { id: "fast-cart", title: "Fast cart", goal: "A speedy cart!", maxSpin: 12, baskets: [{ x: 9, width: 1.4, sway: 3, period: 4 }], bags: 6 },
  { id: "weak-sling", title: "Weak sling", goal: "This sling can't whirl fast. Find the best angle!", maxSpin: 7.5, baskets: [{ x: 6.2, width: 1.2 }], bags: 5 },
  { id: "three-in-a-row", title: "Three in a row", goal: "A bag in every basket.", maxSpin: 12, baskets: [{ x: 5, width: 1.2 }, { x: 9, width: 1.2 }, { x: 13, width: 1.2 }], bags: 7 },
  {
    id: "festival-finale",
    title: "Festival finale",
    goal: "Two baskets on carts. The grand finale!",
    maxSpin: 12,
    baskets: [{ x: 7, width: 1.3, sway: 1.5, period: 5 }, { x: 12, width: 1.3, sway: 2, period: 7 }],
    bags: 7,
  },
]);

export interface SlingState {
  readonly phase: "idle" | "whirling" | "flying" | "settling";
  /** Angle of the bag around the hand, rad (anticlockwise from +x). */
  readonly angle: number;
  /** Whirl speed, rad/s, clockwise. */
  readonly spin: number;
  readonly bag: ProjectileState | null;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly filled: readonly boolean[];
  readonly thrown: number;
  readonly settle: number;
  readonly time: number;
  readonly last: { readonly message: string; readonly speed: number; readonly angleDegrees: number; readonly pull: number } | null;
  readonly guessTarget: { readonly x: number; readonly y: number };
  readonly confetti: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const stallOf = (level: number): Stall => STALLS[Math.min(STALLS.length - 1, Math.max(0, level))] as Stall;

export function basketX(basket: Basket, time: number): number {
  return basket.x + (basket.sway && basket.period ? basket.sway * Math.sin((2 * Math.PI * time) / basket.period) : 0);
}

const bagPosition = (angle: number) => ({ x: HAND.x + SLING_RADIUS * Math.cos(angle), y: HAND.y + SLING_RADIUS * Math.sin(angle) });

/** Where a bag thrown from the top of the circle at the sling's top speed lands: the guess answer. */
export function topReleaseLanding(stall: Stall): { readonly x: number; readonly y: number } {
  const start = bagPosition(Math.PI / 2);
  const velocity = calculateTangentialVelocity(SLING_RADIUS, stall.maxSpin, Math.PI / 2);
  // y(t) = y0 + vy t − ½ g t² = 0 with vy = 0.
  const time = Math.sqrt((2 * start.y) / STANDARD_GRAVITY);
  return { x: start.x + velocity.vx * time, y: 0 };
}

export function createStall(level: number): SlingState {
  const stall = stallOf(level);
  return {
    phase: "idle",
    angle: -Math.PI / 2,
    spin: 0,
    bag: null,
    trail: [],
    filled: stall.baskets.map(() => false),
    thrown: 0,
    settle: 0,
    time: 0,
    last: null,
    guessTarget: topReleaseLanding(stall),
    confetti: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(state: SlingState, effect: SoundEffect): SlingState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

export function stepStall(state: SlingState, input: ArcadeInput, dt: number, level: number): SlingState {
  const stall = stallOf(level);
  const holding = input.held.has("whirl") || input.pointer?.down === true;
  let next: SlingState = { ...state, time: state.time + dt, confetti: stepParticles(state.confetti, dt, 500, 0.8) };

  if (next.phase === "idle") {
    if (holding && next.thrown < stall.bags) {
      return { ...next, phase: "whirling", angle: -Math.PI / 2, spin: 0, trail: [], events: addEvent(next, "tap") };
    }
    return next;
  }

  if (next.phase === "whirling") {
    if (holding) {
      const spin = Math.min(stall.maxSpin, next.spin + WHIRL_ACCELERATION * dt);
      return { ...next, spin, angle: next.angle - ((next.spin + spin) / 2) * dt };
    }
    // Let go: no more pull from the sling, so the bag goes straight on along the tangent.
    const start = bagPosition(next.angle);
    const velocity = calculateTangentialVelocity(SLING_RADIUS, next.spin, next.angle);
    const speed = Math.hypot(velocity.vx, velocity.vy);
    return {
      ...next,
      phase: "flying",
      thrown: next.thrown + 1,
      bag: { x: start.x, y: start.y, vx: velocity.vx, vy: velocity.vy },
      last: { message: "", speed, angleDegrees: (Math.atan2(velocity.vy, velocity.vx) * 180) / Math.PI, pull: speed > 0 ? calculateCentripetalForce(BAG_MASS, speed, SLING_RADIUS) : 0 },
      events: addEvent(next, "whoosh"),
    };
  }

  if (next.phase === "flying" && next.bag) {
    const before = next.bag;
    const bag = advanceProjectile(before, dt, STANDARD_GRAVITY);
    const trail = [...next.trail, { x: bag.x, y: bag.y }].slice(-50);
    // Into a basket: crossing the rim height on the way down, inside the opening.
    if (before.y > RIM_HEIGHT && bag.y <= RIM_HEIGHT) {
      const crossX = before.x + ((before.y - RIM_HEIGHT) / (before.y - bag.y)) * (bag.x - before.x);
      const index = stall.baskets.findIndex((basket, i) => !next.filled[i] && Math.abs(crossX - basketX(basket, next.time)) <= basket.width / 2);
      if (index >= 0) {
        const stage = toStage(crossX, RIM_HEIGHT);
        const emissions = next.emissions + 1;
        return {
          ...next,
          phase: "settling",
          settle: SETTLE_SECONDS,
          bag: null,
          trail,
          filled: next.filled.map((done, i) => done || i === index),
          last: next.last && { ...next.last, message: "In the basket!" },
          confetti: emitParticles(next.confetti, { x: stage.x, y: stage.y, count: 30, speed: 260, direction: -Math.PI / 2, spread: 1.6, life: 1.2, size: 5, colours: ["#ff6b5a", "#ffd23f", "#3ed6a5", "#7b5cff"], shape: "star" }, createRandom(emissions * 7919)),
          emissions,
          events: addEvent(next, "catch"),
        };
      }
    }
    if (bag.y > 0 && bag.x < 30) {
      return { ...next, bag, trail };
    }
    const free = stall.baskets.filter((_, i) => !next.filled[i]).map((basket) => basketX(basket, next.time));
    const nearest = free.reduce<number | null>((best, x) => (best === null || Math.abs(x - bag.x) < Math.abs(best - bag.x) ? x : best), null);
    const message = bag.x < HAND.x ? "Oops, it flew backwards! Let go when the bag is moving forwards." : nearest === null ? "Thud!" : bag.x < nearest ? "Short! Let go a bit later, or whirl faster." : "Too far! Let go a little earlier.";
    return { ...next, phase: "settling", settle: SETTLE_SECONDS, bag: null, trail, last: next.last && { ...next.last, message }, events: addEvent(next, "bounce") };
  }

  if (next.phase === "settling") {
    const settle = next.settle - dt;
    return settle > 0 ? { ...next, settle } : { ...next, settle: 0, phase: holding ? "settling" : "idle", angle: -Math.PI / 2, spin: 0 };
  }
  return next;
}

function verdict(state: SlingState, level: number) {
  const stall = stallOf(level);
  const hits = state.filled.filter(Boolean).length;
  if (hits === stall.baskets.length) {
    return { status: "won" as const, message: `Every basket filled with ${state.thrown} bag${state.thrown === 1 ? "" : "s"}!` };
  }
  if (state.phase === "idle" && state.thrown >= stall.bags) {
    return { status: "lost" as const, message: `Out of beanbags. ${state.last?.message ?? ""}`.trim() };
  }
  return { status: "playing" as const, message: state.last?.message || "Hold to whirl the sling, let go to throw." };
}

// ---------- drawing ----------

function drawStall(context: CanvasRenderingContext2D, state: SlingState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const stall = stallOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: GROUND_Y, time: frame.time, reducedMotion: frame.reducedMotion });
  // Festival bunting.
  context.strokeStyle = "#8b5a2b";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, 66);
  context.quadraticCurveTo(480, 96, STAGE_WIDTH, 66);
  context.stroke();
  for (let i = 0; i < 16; i += 1) {
    const x = 20 + i * 60;
    const y = 66 + 30 * (1 - ((x + 20 - 480) / 480) ** 2);
    context.fillStyle = ["#ff6b5a", "#ffd23f", "#3ed6a5", "#7b5cff"][i % 4] as string;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 40, y);
    context.lineTo(x + 20, y + 26);
    context.closePath();
    context.fill();
  }
  context.fillStyle = "#6cc27a";
  context.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  context.fillStyle = "#1d2440";
  context.font = "700 12px 'DM Sans', sans-serif";
  context.textAlign = "center";
  for (let metres = 3; metres <= 22; metres += 1) {
    const mark = toStage(metres, 0);
    context.fillRect(mark.x - 1, GROUND_Y, 2, 6);
    if (metres % 2 === 0) context.fillText(`${metres} m`, mark.x, GROUND_Y + 20);
  }

  stall.baskets.forEach((basket, index) => {
    const x = basketX(basket, state.time);
    const at = toStage(x, RIM_HEIGHT / 2);
    if (basket.sway) {
      context.fillStyle = "#7a4a1a";
      context.fillRect(at.x - (basket.width * PX_PER_M) / 2, GROUND_Y - 8, basket.width * PX_PER_M, 8);
    }
    drawArt(context, basketArt(), at.x, at.y - 4, Math.max(basket.width * PX_PER_M, 30) * 1.15, { scaleY: (RIM_HEIGHT * PX_PER_M * 1.3) / (Math.max(basket.width * PX_PER_M, 30) * 1.15) });
    if (state.filled[index]) drawArt(context, beanbagArt("#ff6b5a"), at.x, at.y - 10, 20);
  });

  // The thrower (Pip) and the sling.
  const hand = toStage(HAND.x, HAND.y);
  drawArt(context, characterPicture("pip", state.phase === "whirling" ? "surprised" : state.last?.message === "In the basket!" ? "happy" : "idle"), hand.x - 58, hand.y + 34, 110);
  if (state.phase === "idle" || state.phase === "whirling" || state.phase === "settling") {
    const bag = toStage(HAND.x + SLING_RADIUS * Math.cos(state.angle), HAND.y + SLING_RADIUS * Math.sin(state.angle));
    context.strokeStyle = "#8b5a2b";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(hand.x, hand.y);
    context.lineTo(bag.x, bag.y);
    context.stroke();
    if (state.phase === "whirling") {
      context.setLineDash([4, 6]);
      context.strokeStyle = "rgb(29 36 64 / 40%)";
      context.beginPath();
      context.arc(hand.x, hand.y, SLING_RADIUS * PX_PER_M, 0, 2 * Math.PI);
      context.stroke();
      context.setLineDash([]);
      // Where the bag would go right now: along the tangent.
      const velocity = calculateTangentialVelocity(SLING_RADIUS, Math.max(state.spin, 1e-3), state.angle);
      const length = Math.hypot(velocity.vx, velocity.vy);
      context.strokeStyle = "#c2410c";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(bag.x, bag.y);
      context.lineTo(bag.x + (velocity.vx / length) * 36, bag.y - (velocity.vy / length) * 36);
      context.stroke();
    }
    if (state.phase !== "settling") drawArt(context, beanbagArt(), bag.x, bag.y, 26);
  }
  context.fillStyle = "rgb(29 36 64 / 30%)";
  state.trail.forEach((point, index) => {
    if (index % 3 !== 0) return;
    const p = toStage(point.x, point.y);
    context.beginPath();
    context.arc(p.x, p.y, 2.5, 0, 2 * Math.PI);
    context.fill();
  });
  if (state.bag) {
    const p = toStage(state.bag.x, state.bag.y);
    drawArt(context, beanbagArt(), p.x, p.y, 26, { rotation: frame.reducedMotion ? 0 : state.time * 6 });
  }
  drawParticles(context, state.confetti);
}

export const slingToss: ArcadeGameDefinition<SlingState> = {
  id: "sling-toss",
  title: "Sling Toss Festival",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Hold a finger on the stage (or hold Space) to whirl the sling faster and faster. Lift it to let go. The red arrow shows where the bag would fly right now.",
  levels: STALLS.map((stall) => ({ id: stall.id, title: stall.title, goal: stall.goal })),
  actions: [{ id: "whirl", label: "Whirl", keys: [" ", "Enter"], hold: true, touchButton: true }],
  guess: {
    prompt: "If you let go at the very top of the circle at full speed, where will the bag land? Tap the spot.",
    start: { x: 300, y: GROUND_Y },
    goodWithin: 45,
    answer: (state) => toStage(state.guessTarget.x, state.guessTarget.y),
  },
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createStall,
  step: stepStall,
  verdict,
  stars: (state, level, goodGuess) => {
    const misses = state.thrown - stallOf(level).baskets.length;
    return Math.min(3, (misses <= 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const stall = stallOf(level);
    const speed = state.spin * SLING_RADIUS;
    const pull = speed > 0 ? calculateCentripetalForce(BAG_MASS, speed, SLING_RADIUS) : 0;
    const most = calculateCentripetalForce(BAG_MASS, stall.maxSpin * SLING_RADIUS, SLING_RADIUS);
    return {
      goal: { done: state.filled.filter(Boolean).length, total: stall.baskets.length, label: "Baskets" },
      lives: stall.bags - state.thrown,
      maxLives: stall.bags,
      meter: { label: "Hand pull", value: state.phase === "whirling" ? pull / most : 0, text: `${state.phase === "whirling" ? pull.toFixed(1) : "0"} N` },
    };
  },
  draw: drawStall,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const stall = stallOf(level);
    const baskets = stall.baskets.map((basket, index) => `a ${state.filled[index] ? "full" : "empty"} basket ${basketX(basket, state.time).toFixed(1)} m away${basket.sway ? " on a moving cart" : ""}`).join(", ");
    const degrees = Math.round((((state.angle * 180) / Math.PI) % 360 + 360) % 360);
    return `${state.phase === "whirling" ? `The bag whirls at ${(state.spin * SLING_RADIUS).toFixed(1)} m/s, now at ${degrees} degrees around the hand.` : "The sling hangs still."} There is ${baskets}. ${stall.bags - state.thrown} beanbags left.`;
  },
  science: {
    idea: "To go round in a circle, the bag must be pulled towards the middle all the time: you feel that pull in your hand. Let go, and nothing pulls it round any more, so it flies straight off along the edge of the circle (the tangent).",
    formula: "Speed v = ω r.  Pull needed F = m v² / r.  After letting go: straight along the tangent, then falling like any thrown object.",
    explain: (state, level) => {
      const stall = stallOf(level);
      const items = [
        { label: "Sling length r", value: `${SLING_RADIUS} m` },
        { label: "Beanbag mass", value: `${BAG_MASS * 1000} g` },
        { label: "Top whirl speed", value: `${(stall.maxSpin * SLING_RADIUS).toFixed(1)} m/s` },
        { label: "Top-of-circle throw lands at", value: `${state.guessTarget.x.toFixed(1)} m` },
      ];
      if (state.last) {
        items.push({ label: "Last throw speed", value: `${state.last.speed.toFixed(1)} m/s` }, { label: "Last throw angle", value: `${state.last.angleDegrees.toFixed(0)}°` }, { label: "Pull in your hand", value: `${state.last.pull.toFixed(1)} N` });
      }
      return items;
    },
    assumptions: "Your hand keeps the bag on a perfect circle and speeds it up evenly, ignoring gravity while it whirls. The bag flies with no air resistance and counts as in when it drops through the basket's opening. 1 m is 30 px.",
  },
};
