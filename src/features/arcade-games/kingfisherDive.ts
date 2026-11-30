import { CARD_SPRITES, fishArt, kingfisherArt } from "../../game-engine/arcade/art/sprites";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { WATER_REFRACTIVE_INDEX } from "../../physics/core";
import { findApparentPosition } from "../../physics/optics";

/**
 * Kingfisher Dive (ROADMAP tasks 170 and 187): the pilot game of the arcade shell.
 *
 * A kingfisher on a branch sees fish where refraction puts them: shallower than they really
 * are. The fish are drawn where the bird sees them (src/physics/optics/apparentDepth.ts).
 * The bird dives in a straight line to the spot the player picks and grabs there, so aiming
 * at the fish you see makes it grab too shallow. To catch fish, aim deeper, and ahead of
 * fish that are swimming.
 *
 * World units are metres: x along the pond, y up, the water surface at y = 0. The stage
 * shows 100 px per metre, at true scale.
 */

const PX_PER_M = 100;
/** Stage y (px) of the water surface. */
const SURFACE_PX = 230;
const POND_LEFT = 1.5;
const POND_RIGHT = 9.4;
const MAX_DEPTH = 2.9;
const MIN_AIM_DEPTH = 0.1;
/** Dive and return speeds, m/s (a simplification: real kingfishers plunge at about 6–7 m/s). */
export const DIVE_SPEED = 7;
const RETURN_SPEED = 4;
/** How close (m) the grab point must be to a fish's real position to catch it. */
export const CATCH_RADIUS = 0.18;
const AIM_SPEED = 1.6;
const REVEAL_SECONDS = 2;

export const toStage = (x: number, y: number) => ({ x: x * PX_PER_M, y: SURFACE_PX - y * PX_PER_M });
export const toWorld = (px: number, py: number) => ({ x: px / PX_PER_M, y: (SURFACE_PX - py) / PX_PER_M });

interface FishSetup {
  readonly x: number;
  readonly depth: number;
  /** Swimming speed, m/s (0 = still); fish turn round at minX and maxX. */
  readonly speed?: number;
  readonly minX?: number;
  readonly maxX?: number;
}

export interface PondLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Branch position: the kingfisher's eye, m. */
  readonly perch: { readonly x: number; readonly height: number };
  readonly fish: readonly FishSetup[];
  readonly target: number;
  readonly dives: number;
}

export const PONDS: readonly PondLevel[] = Object.freeze([
  { id: "still-water", title: "Still water", goal: "Catch the fish. It is deeper than it looks!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 4, depth: 1.6 }], target: 1, dives: 3 },
  { id: "right-below", title: "Right below", goal: "This fish is close to the branch. Catch it!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 2.1, depth: 1.3 }], target: 1, dives: 3 },
  { id: "far-away", title: "Far away", goal: "Far fish look even shallower. Catch it!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 7.6, depth: 1.1 }], target: 1, dives: 3 },
  { id: "two-fish", title: "Two fish", goal: "Catch both fish.", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 3.4, depth: 0.9 }, { x: 6.2, depth: 2 }], target: 2, dives: 4 },
  { id: "slow-swimmer", title: "Slow swimmer", goal: "This fish swims. Aim where it will be!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 4, depth: 1.2, speed: 0.3, minX: 3, maxX: 7 }], target: 1, dives: 3 },
  { id: "deep-diver", title: "Deep diver", goal: "A fish near the bottom. Dive deep!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 5, depth: 2.6 }], target: 1, dives: 3 },
  { id: "school", title: "Little school", goal: "Catch all three fish.", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 2.6, depth: 0.7 }, { x: 4.8, depth: 1.8 }, { x: 8, depth: 1.2 }], target: 3, dives: 5 },
  { id: "two-swimmers", title: "Two swimmers", goal: "Two fish swim past. Catch both!", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 3, depth: 0.8, speed: 0.25, minX: 2.4, maxX: 6 }, { x: 7.5, depth: 1.9, speed: 0.35, minX: 5, maxX: 9 }], target: 2, dives: 4 },
  { id: "fast-fish", title: "Fast fish", goal: "A speedy fish! Aim well ahead of it.", perch: { x: 1.1, height: 1.2 }, fish: [{ x: 5, depth: 1.4, speed: 0.6, minX: 3, maxX: 8.5 }], target: 1, dives: 4 },
  { id: "low-branch", title: "Low branch", goal: "From a low branch, fish look very shallow.", perch: { x: 1.1, height: 0.5 }, fish: [{ x: 5.5, depth: 1.5 }, { x: 8, depth: 1 }], target: 2, dives: 4 },
  { id: "high-branch", title: "High branch", goal: "From up high, the fish look less squashed.", perch: { x: 1.1, height: 2 }, fish: [{ x: 3.2, depth: 2.2 }, { x: 5.8, depth: 1.2 }], target: 2, dives: 4 },
  {
    id: "grand-catch",
    title: "Grand catch",
    goal: "Three swimming fish. Show what you have learned!",
    perch: { x: 1.1, height: 1.2 },
    fish: [{ x: 2.8, depth: 0.9, speed: 0.3, minX: 2.2, maxX: 5 }, { x: 6, depth: 2.2, speed: 0.25, minX: 4.5, maxX: 8 }, { x: 8.4, depth: 1.4, speed: 0.45, minX: 6.5, maxX: 9.2 }],
    target: 3,
    dives: 5,
  },
]);

export interface Fish {
  readonly x: number;
  readonly depth: number;
  readonly vx: number;
  readonly minX: number;
  readonly maxX: number;
  readonly caught: boolean;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface KingfisherState {
  readonly phase: "perched" | "diving" | "returning";
  readonly bird: Point;
  readonly aim: Point;
  readonly dive: { readonly from: Point; readonly to: Point; readonly travelled: number } | null;
  readonly dragging: boolean;
  readonly fish: readonly Fish[];
  /** Fish caught and brought back to the branch. */
  readonly caught: number;
  readonly carrying: number | null;
  readonly divesUsed: number;
  readonly lastDive: { readonly caught: boolean; readonly message: string } | null;
  /** Seconds left showing where a missed fish really was. */
  readonly reveal: number;
  readonly revealFish: Point | null;
  readonly splashes: readonly Particle[];
  readonly bubbles: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** The first fish's real position when the level started: the answer to the guess. */
  readonly guessTarget: Point;
  readonly time: number;
}

const pondOf = (level: number): PondLevel => PONDS[Math.min(PONDS.length - 1, Math.max(0, level))] as PondLevel;
const eyeOf = (pond: PondLevel): Point => ({ x: pond.perch.x, y: pond.perch.height });

/** Where the kingfisher sees a fish from its branch. */
export function seenFrom(pond: PondLevel, fish: Pick<Fish, "x" | "depth">) {
  return findApparentPosition(eyeOf(pond), { x: fish.x, y: -fish.depth }, WATER_REFRACTIVE_INDEX);
}

export function createPond(level: number): KingfisherState {
  const pond = pondOf(level);
  const fish = pond.fish.map((setup): Fish => ({
    x: setup.x,
    depth: setup.depth,
    vx: setup.speed ?? 0,
    minX: setup.minX ?? setup.x,
    maxX: setup.maxX ?? setup.x,
    caught: false,
  }));
  const first = fish[0] as Fish;
  const seen = seenFrom(pond, first);
  return {
    phase: "perched",
    bird: eyeOf(pond),
    aim: { x: first.x, y: seen.y },
    dive: null,
    dragging: false,
    fish,
    caught: 0,
    carrying: null,
    divesUsed: 0,
    lastDive: null,
    reveal: 0,
    revealFish: null,
    splashes: [],
    bubbles: [],
    emissions: 0,
    events: [],
    guessTarget: { x: first.x, y: -first.depth },
    time: 0,
  };
}

const clampAim = (point: Point): Point => ({
  x: Math.min(POND_RIGHT, Math.max(POND_LEFT, point.x)),
  y: Math.min(-MIN_AIM_DEPTH, Math.max(-MAX_DEPTH, point.y)),
});

function swim(fish: Fish, dt: number): Fish {
  if (fish.caught || fish.vx === 0) {
    return fish;
  }
  let x = fish.x + fish.vx * dt;
  let vx = fish.vx;
  if (x > fish.maxX) {
    x = 2 * fish.maxX - x;
    vx = -Math.abs(vx);
  } else if (x < fish.minX) {
    x = 2 * fish.minX - x;
    vx = Math.abs(vx);
  }
  return { ...fish, x, vx };
}

/** Why a grab missed, compared with the nearest fish still swimming. */
export function missReason(grab: Point, fish: readonly Fish[]): { readonly message: string; readonly nearest: Point | null } {
  const free = fish.filter((candidate) => !candidate.caught);
  const nearest = free.reduce<Fish | null>((best, candidate) => {
    const distance = Math.hypot(candidate.x - grab.x, -candidate.depth - grab.y);
    return best === null || distance < Math.hypot(best.x - grab.x, -best.depth - grab.y) ? candidate : best;
  }, null);
  if (!nearest) {
    return { message: "Splash! Nothing there.", nearest: null };
  }
  const tooShallow = -grab.y < nearest.depth - CATCH_RADIUS / 2;
  const sideways = Math.abs(nearest.x - grab.x) > CATCH_RADIUS;
  let message: string;
  if (tooShallow && !sideways) {
    message = "Too shallow! The fish was deeper than it looked.";
  } else if (sideways && nearest.vx !== 0) {
    message = "The fish swam on. Aim ahead of where it is going!";
  } else if (sideways) {
    message = nearest.x > grab.x ? "A little too far left." : "A little too far right.";
  } else {
    message = "Too deep! You went under the fish.";
  }
  return { message, nearest: { x: nearest.x, y: -nearest.depth } };
}

function addEvent(state: KingfisherState, effect: SoundEffect): KingfisherState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

export function stepPond(state: KingfisherState, input: ArcadeInput, dt: number, level: number): KingfisherState {
  const pond = pondOf(level);
  let next: KingfisherState = {
    ...state,
    time: state.time + dt,
    fish: state.fish.map((fish) => swim(fish, dt)),
    reveal: Math.max(0, state.reveal - dt),
    splashes: stepParticles(state.splashes, dt, 900, 0.5),
    bubbles: stepParticles(state.bubbles, dt, -120, 1.2),
  };

  // Aiming: drag on the water, or hold the arrow keys.
  if (next.phase === "perched") {
    const pointer = input.pointer;
    const pointerInWater = pointer !== null && pointer.y > SURFACE_PX + 4;
    let aim = next.aim;
    let dragging = next.dragging;
    if (input.pressed.has(POINTER_DOWN) && pointerInWater) {
      dragging = true;
    }
    if (dragging && pointer && pointerInWater) {
      aim = clampAim(toWorld(pointer.x, pointer.y));
    }
    const dx = (input.held.has("aim-right") ? 1 : 0) - (input.held.has("aim-left") ? 1 : 0);
    const dy = (input.held.has("aim-up") ? 1 : 0) - (input.held.has("aim-down") ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      aim = clampAim({ x: aim.x + dx * AIM_SPEED * dt, y: aim.y + dy * AIM_SPEED * dt });
    }
    const release = input.pressed.has(POINTER_UP) && dragging;
    if (input.pressed.has(POINTER_UP)) {
      dragging = false;
    }
    next = { ...next, aim, dragging };
    if ((input.pressed.has("dive") || release) && next.divesUsed < pond.dives) {
      next = {
        ...next,
        phase: "diving",
        dive: { from: next.bird, to: aim, travelled: 0 },
        divesUsed: next.divesUsed + 1,
        events: addEvent(next, "whoosh"),
      };
    }
    return next;
  }

  if (next.phase === "diving" && next.dive) {
    const { from, to } = next.dive;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const travelled = Math.min(length, next.dive.travelled + DIVE_SPEED * dt);
    const t = length === 0 ? 1 : travelled / length;
    const bird = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    let splashes = next.splashes;
    let bubbles = next.bubbles;
    let emissions = next.emissions;
    let events = next.events;
    if (next.bird.y > 0 && bird.y <= 0) {
      const at = toStage(bird.x, 0);
      emissions += 1;
      splashes = emitParticles(splashes, { x: at.x, y: at.y, count: 22, speed: 260, direction: -Math.PI / 2, spread: 2.2, life: 0.8, size: 4, colours: ["#ffffff", "#bfe9ff", "#7fd0ff"] }, createRandom(emissions * 7919));
      events = addEvent(next, "splash");
    }
    if (bird.y < 0) {
      const at = toStage(bird.x, bird.y);
      emissions += 1;
      bubbles = emitParticles(bubbles, { x: at.x, y: at.y, count: 1, speed: 20, life: 1.4, size: 3, colours: ["#dff4ff"], shape: "bubble" }, createRandom(emissions * 104729));
    }
    next = { ...next, bird, splashes, bubbles, emissions, events, dive: { ...next.dive, travelled } };
    if (travelled < length) {
      return next;
    }
    // The grab, at the chosen spot.
    const index = next.fish.findIndex((fish) => !fish.caught && Math.hypot(fish.x - to.x, -fish.depth - to.y) <= CATCH_RADIUS);
    if (index >= 0) {
      const stage = toStage(to.x, to.y);
      emissions += 1;
      return {
        ...next,
        phase: "returning",
        carrying: index,
        fish: next.fish.map((fish, i) => (i === index ? { ...fish, caught: true } : fish)),
        lastDive: { caught: true, message: "Got it! You aimed at where the fish really was." },
        bubbles: emitParticles(next.bubbles, { x: stage.x, y: stage.y, count: 12, speed: 120, life: 0.9, size: 6, colours: ["#ffd23f", "#ffffff"], shape: "star" }, createRandom(emissions * 15485863)),
        emissions,
        events: addEvent(next, "catch"),
      };
    }
    const miss = missReason(to, next.fish);
    return {
      ...next,
      phase: "returning",
      lastDive: { caught: false, message: miss.message },
      reveal: REVEAL_SECONDS,
      revealFish: miss.nearest,
      events: addEvent(next, "bounce"),
    };
  }

  if (next.phase === "returning") {
    const home = eyeOf(pond);
    const distance = Math.hypot(home.x - next.bird.x, home.y - next.bird.y);
    const move = RETURN_SPEED * dt;
    if (distance <= move) {
      const caughtNow = next.carrying !== null;
      return {
        ...next,
        phase: "perched",
        bird: home,
        dive: null,
        carrying: null,
        caught: next.caught + (caughtNow ? 1 : 0),
        events: caughtNow ? addEvent(next, "star") : next.events,
      };
    }
    return { ...next, bird: { x: next.bird.x + ((home.x - next.bird.x) / distance) * move, y: next.bird.y + ((home.y - next.bird.y) / distance) * move } };
  }
  return next;
}

function verdict(state: KingfisherState, level: number) {
  const pond = pondOf(level);
  if (state.caught >= pond.target) {
    return { status: "won" as const, message: `You caught ${state.caught} fish using ${state.divesUsed} dive${state.divesUsed === 1 ? "" : "s"}.` };
  }
  if (state.phase === "perched" && state.divesUsed >= pond.dives) {
    return { status: "lost" as const, message: `Out of dives. ${state.lastDive?.message ?? ""} Remember: the fish is deeper than it looks.`.trim() };
  }
  if (state.lastDive) {
    return { status: "playing" as const, message: state.lastDive.message };
  }
  return { status: "playing" as const, message: "Drag on the water to aim, then let go to dive." };
}

// ---------- Drawing (stage pixels) ----------

function drawPond(context: CanvasRenderingContext2D, time: number, reducedMotion: boolean): void {
  const water = context.createLinearGradient(0, SURFACE_PX, 0, STAGE_HEIGHT);
  water.addColorStop(0, "#2f9be8");
  water.addColorStop(1, "#0b3f7a");
  context.fillStyle = water;
  context.fillRect(0, SURFACE_PX, STAGE_WIDTH, STAGE_HEIGHT - SURFACE_PX);
  const t = reducedMotion ? 0 : time;
  // Light ripples on the bottom.
  context.strokeStyle = "rgb(191 233 255 / 16%)";
  context.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const x = 120 + i * 100 + Math.sin(t * 0.8 + i) * 12;
    context.beginPath();
    context.ellipse(x, 500 + (i % 3) * 10, 34, 7, 0, 0, 2 * Math.PI);
    context.stroke();
  }
  // Pebbles and swaying weed.
  context.fillStyle = "#3a5a7a";
  for (let i = 0; i < 16; i += 1) {
    context.beginPath();
    context.ellipse(160 + i * 52, 532 - (i % 2) * 4, 14 + (i % 3) * 4, 7, 0, 0, 2 * Math.PI);
    context.fill();
  }
  context.strokeStyle = "#1f8a6a";
  context.lineWidth = 6;
  context.lineCap = "round";
  for (const base of [210, 470, 760, 905]) {
    const sway = Math.sin(t * 1.2 + base) * 10;
    context.beginPath();
    context.moveTo(base, STAGE_HEIGHT);
    context.quadraticCurveTo(base + sway, 470, base - sway * 0.5, 420);
    context.stroke();
  }
  // Surface line with small waves.
  context.strokeStyle = "rgb(255 255 255 / 75%)";
  context.lineWidth = 3;
  context.beginPath();
  for (let x = 140; x <= STAGE_WIDTH; x += 10) {
    const y = SURFACE_PX + Math.sin(x / 36 + t * 2) * 2;
    if (x === 140) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function drawBankAndTree(context: CanvasRenderingContext2D, pond: PondLevel): void {
  context.fillStyle = "#5cc461";
  context.beginPath();
  context.moveTo(0, 200);
  context.quadraticCurveTo(110, 196, 160, 232);
  context.lineTo(130, STAGE_HEIGHT);
  context.lineTo(0, STAGE_HEIGHT);
  context.closePath();
  context.fill();
  context.fillStyle = "#3a9a46";
  context.fillRect(0, 232, 140, 14);
  context.fillStyle = "#8b5a2b";
  context.fillRect(28, 20, 26, 200);
  const perch = toStage(pond.perch.x, pond.perch.height);
  context.strokeStyle = "#8b5a2b";
  context.lineWidth = 10;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(44, perch.y + 40);
  context.quadraticCurveTo(80, perch.y + 22, perch.x + 30, perch.y + 22);
  context.stroke();
  context.fillStyle = "#3f9c4f";
  for (const [x, y, r] of [[40, 30, 46], [84, 50, 36], [10, 70, 34]] as const) {
    context.beginPath();
    context.arc(x, y, r, 0, 2 * Math.PI);
    context.fill();
  }
}

function drawFish(context: CanvasRenderingContext2D, at: Point, facingRight: boolean, alpha: number, colours: readonly [string, string], wobble: number): void {
  const stage = toStage(at.x, at.y);
  drawArt(context, fishArt(colours[0], colours[1]), stage.x, stage.y + wobble, 52, { flip: !facingRight, alpha });
}

const FISH_COLOURS: readonly (readonly [string, string])[] = [["#ffb02e", "#ff7a1a"], ["#ff8fb1", "#e0457b"], ["#9be15d", "#3f9c4f"]];

function drawKingfisherScene(context: CanvasRenderingContext2D, state: KingfisherState, input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const pond = pondOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: SURFACE_PX, time: frame.time, reducedMotion: frame.reducedMotion });
  drawPond(context, frame.time, frame.reducedMotion);
  drawBankAndTree(context, pond);
  const shimmer = frame.reducedMotion ? 0 : Math.sin(frame.time * 6) * 1.2;

  // Fish where the kingfisher sees them (refracted), still swimming ones only.
  state.fish.forEach((fish, index) => {
    if (fish.caught) return;
    const seen = seenFrom(pond, fish);
    drawFish(context, { x: seen.x, y: seen.y }, fish.vx >= 0, 0.95, FISH_COLOURS[index % FISH_COLOURS.length]!, shimmer);
  });

  // After a miss: where the fish really was, and the bent light from it to the bird's eye.
  if (state.reveal > 0 && state.revealFish) {
    const real = state.revealFish;
    const seen = findApparentPosition(eyeOf(pond), real, WATER_REFRACTIVE_INDEX);
    const eye = toStage(pond.perch.x, pond.perch.height);
    const surface = toStage(seen.surfaceX, 0);
    const realStage = toStage(real.x, real.y);
    const imageStage = toStage(seen.x, seen.y);
    context.globalAlpha = Math.min(1, state.reveal);
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(realStage.x, realStage.y);
    context.lineTo(surface.x, surface.y);
    context.lineTo(eye.x, eye.y);
    context.stroke();
    context.setLineDash([6, 6]);
    context.strokeStyle = "#ffffff";
    context.beginPath();
    context.moveTo(surface.x, surface.y);
    context.lineTo(imageStage.x, imageStage.y);
    context.stroke();
    context.setLineDash([]);
    drawArt(context, fishArt("rgb(255 255 255 / 0%)", "rgb(255 255 255 / 0%)").map((part) => ({ ...part, stroke: "#ffd23f", width: 3 })), realStage.x, realStage.y, 52);
    drawLabel(context, "Really here", realStage.x, realStage.y + 40, "day");
    context.globalAlpha = 1;
  }

  // The planned dive line and the grab point.
  if (state.phase === "perched" && state.divesUsed < pond.dives) {
    const from = toStage(state.bird.x, state.bird.y);
    const to = toStage(state.aim.x, state.aim.y);
    context.setLineDash([4, 8]);
    context.strokeStyle = "rgb(255 255 255 / 85%)";
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = "#ff6b5a";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(to.x, to.y, CATCH_RADIUS * PX_PER_M, 0, 2 * Math.PI);
    context.moveTo(to.x - 8, to.y);
    context.lineTo(to.x + 8, to.y);
    context.moveTo(to.x, to.y - 8);
    context.lineTo(to.x, to.y + 8);
    context.stroke();
  }

  drawParticles(context, state.bubbles);

  // The kingfisher, pointing along its flight.
  const bird = toStage(state.bird.x, state.bird.y);
  if (state.phase === "perched") {
    const bob = frame.reducedMotion ? 0 : Math.sin(frame.time * 2) * 1.5;
    drawArt(context, kingfisherArt(), bird.x + 8, bird.y + 4 + bob, 64);
  } else {
    const target = state.phase === "diving" && state.dive ? toStage(state.dive.to.x, state.dive.to.y) : toStage(pond.perch.x, pond.perch.height);
    const angle = Math.atan2(target.y - bird.y, target.x - bird.x);
    const flip = Math.cos(angle) < 0;
    const flap = !frame.reducedMotion && state.phase === "returning" && Math.sin(frame.time * 18) > 0;
    drawArt(context, kingfisherArt({ diving: state.phase === "diving", wingUp: flap }), bird.x, bird.y, 64, { rotation: flip ? angle + Math.PI : angle, flip });
    if (state.carrying !== null) {
      drawArt(context, fishArt(...FISH_COLOURS[state.carrying % FISH_COLOURS.length]!), bird.x + (flip ? -26 : 26), bird.y + 6, 34);
    }
  }

  drawParticles(context, state.splashes);

  // Caught fish on the bank, so the score is a picture too.
  for (let i = 0; i < state.caught; i += 1) {
    drawArt(context, CARD_SPRITES.fish, 30 + i * 34, 262, 30);
  }
  if (input.pointer === null && state.divesUsed === 0 && state.phase === "perched" && level === 0) {
    drawLabel(context, "Drag on the water to aim, let go to dive", 560, 40, "day");
  }
}

export const kingfisherDive: ArcadeGameDefinition<KingfisherState> = {
  id: "kingfisher-dive",
  title: "Kingfisher Dive",
  worldId: "optics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag on the water to aim and let go to dive (or tap the water). With a keyboard: arrow keys aim and Space dives.",
  levels: PONDS.map((pond) => ({ id: pond.id, title: pond.title, goal: pond.goal })),
  actions: [
    { id: "aim-left", label: "Aim left", keys: ["ArrowLeft", "a"], hold: true },
    { id: "aim-right", label: "Aim right", keys: ["ArrowRight", "d"], hold: true },
    { id: "aim-up", label: "Aim higher", keys: ["ArrowUp", "w"], hold: true },
    { id: "aim-down", label: "Aim deeper", keys: ["ArrowDown", "s"], hold: true },
    { id: "dive", label: "Dive!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Where is the first fish really? Tap that spot in the water.",
    start: { x: 480, y: 360 },
    goodWithin: 35,
    answer: (state) => toStage(state.guessTarget.x, state.guessTarget.y),
  },
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createPond,
  step: stepPond,
  verdict,
  stars: (state, _level, goodGuess) => {
    const misses = state.divesUsed - state.caught;
    return (Math.min(3, (misses === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3);
  },
  hud: (state, level) => {
    const pond = pondOf(level);
    return { goal: { done: state.caught, total: pond.target, label: "Fish caught" }, lives: pond.dives - state.divesUsed, maxLives: pond.dives };
  },
  draw: drawKingfisherScene,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const pond = pondOf(level);
    const free = state.fish.filter((fish) => !fish.caught);
    const fishText = free
      .map((fish) => {
        const seen = seenFrom(pond, fish);
        return `a fish ${seen.x.toFixed(1)} m along that looks ${seen.apparentDepth.toFixed(1)} m deep${fish.vx !== 0 ? ", swimming" : ""}`;
      })
      .join("; ");
    return `The kingfisher is ${state.phase === "perched" ? "on its branch" : state.phase}. You can see ${fishText || "no more fish"}. Your aim is ${state.aim.x.toFixed(1)} m along and ${(-state.aim.y).toFixed(1)} m deep. ${pond.dives - state.divesUsed} dives left, ${state.caught} of ${pond.target} fish caught.`;
  },
  science: {
    idea: "Light bends when it comes out of water into air. Your eyes think light travels in straight lines, so a fish looks closer to the surface than it really is.",
    formula: "n_water · sin(angle in water) = n_air · sin(angle in air), with n_water = 1.333. Looking straight down: seen depth ≈ real depth ÷ 1.33.",
    explain: (state, level) => {
      const pond = pondOf(level);
      const fish = state.fish.find((candidate) => !candidate.caught) ?? state.fish[0];
      if (!fish) return [];
      const seen = seenFrom(pond, fish);
      return [
        { label: "Real depth", value: `${fish.depth.toFixed(2)} m` },
        { label: "Looks this deep", value: `${seen.apparentDepth.toFixed(2)} m` },
        { label: "Light's angle in water", value: `${seen.objectAngleDegrees.toFixed(0)}°` },
        { label: "Light's angle in air", value: `${seen.eyeAngleDegrees.toFixed(0)}°` },
        { label: "Branch height", value: `${pond.perch.height.toFixed(1)} m` },
      ];
    },
    assumptions: "The pond is still and flat and drawn at true scale (1 m = 100 px). The fish are drawn where they look from the kingfisher's branch, using the textbook image point straight above or below the real fish. The bird flies straight to the spot you choose at a steady 7 m/s, even underwater (real birds slow down in water), and grabs anything within 18 cm. Fish swim at steady speeds.",
  },
};
