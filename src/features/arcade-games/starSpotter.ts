import { drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateApparentAngle,
  calculateBlurAngle,
  calculateExitPupil,
  calculateEyepieceVergence,
  calculateFocusSeparation,
  calculateObjectiveImageDistance,
  calculateRelativeSurfaceBrightness,
  calculateTelescopeMagnification,
  type ObserverEye,
  type TelescopeSetup,
} from "../../physics/optics";

/**
 * Star Spotter Telescope (ROADMAP task 189). Nova slides the eyepiece along a telescope tube and swaps lenses to
 * spot little creatures on alien moons and planets. The view through the eyepiece is worked out from the lens
 * equation (src/physics/optics/telescope.ts): the big lens makes an upside-down image dᵢ behind it, the
 * eyepiece must sit one focal length beyond that image for a sharp view, and the view is magnified dᵢ / f_e
 * times (f_objective / f_eyepiece for far-away things).
 */

const DEG = Math.PI / 180;
/** Objective lens diameter, m. */
export const APERTURE = 0.06;
/** A child's eye looking into the dark: a 6 mm pupil, relaxed, able to accommodate by 1 diopter. */
export const EYE: ObserverEye = Object.freeze({ pupil: 0.006, accommodation: 1 });
/** How wide the eyepiece view is, degrees (a typical eyepiece's apparent field). */
export const APPARENT_FIELD_DEGREES = 50;
/** A creature must look at least this wide to be recognised (about a thumb's width at arm's length), degrees. */
export const CREATURE_MIN_DEGREES = 2;
/** A photo is sharp when the blur is at most this fraction of the creature's apparent size. */
export const SHARP_FRACTION = 0.3;
/** A faint object needs at least this fraction of its naked-eye surface brightness. */
export const FAINT_MIN_BRIGHTNESS = 0.2;
export const PHOTOS = 3;
/** Fine focus speed while In or Out is held, m/s. */
export const FINE_FOCUS_SPEED = 0.015;
/** Fine focus by dragging the eyepiece view sideways, like turning a focus knob: metres per stage pixel. */
export const VIEW_DRAG_FOCUS = 0.0002;
export const MIN_SEPARATION = 0.03;
export const MAX_SEPARATION = 1.3;

export type SkyObjectKind = "hill" | "moon" | "ringed" | "nebula" | "twins" | "galaxy" | "comet";

export interface SkyTarget {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly creature: string;
  /** Distance to the object, m (Infinity for anything in space). */
  readonly distance: number;
  readonly kind: SkyObjectKind;
  /** How wide the whole object looks to the naked eye, degrees. */
  readonly objectDegrees: number;
  /** How wide the creature looks to the naked eye, degrees. */
  readonly creatureDegrees: number;
  /** Where the creature is from the middle of the view, naked-eye degrees (x right, y up). */
  readonly creatureAt: { readonly x: number; readonly y: number };
  readonly objectives: readonly number[];
  readonly eyepieces: readonly number[];
  /** The whole object must fit in the view. */
  readonly wholeInView?: boolean;
  /** The object is faint, so it must not be magnified too much. */
  readonly faint?: boolean;
  /** Where the eyepiece starts, m from the objective. */
  readonly start: number;
}

export const TARGETS: readonly SkyTarget[] = Object.freeze([
  { id: "hill-owl", title: "Owl on the hill", creature: "a hoot-owl", goal: "Focus on the hoot-owl in the tree on the far hill. Slide the eyepiece until it's sharp, then take a photo.", distance: 15, kind: "hill", objectDegrees: 30, creatureDegrees: 0.23, creatureAt: { x: 0, y: 0 }, objectives: [0.5], eyepieces: [0.05], start: 0.4 },
  { id: "red-moon", title: "The red moon", creature: "a moon-mole", goal: "A moon-mole is peeping out of a crater. Bring the red moon into focus.", distance: Number.POSITIVE_INFINITY, kind: "moon", objectDegrees: 1.6, creatureDegrees: 0.15, creatureAt: { x: 0, y: 0 }, objectives: [0.8], eyepieces: [0.05], start: 0.6 },
  { id: "pick-eyepiece", title: "Pick an eyepiece", creature: "a crater crab", goal: "The crater crab is tiny. Pick the eyepiece that magnifies enough, then focus.", distance: Number.POSITIVE_INFINITY, kind: "moon", objectDegrees: 0.9, creatureDegrees: 0.06, creatureAt: { x: 0, y: 0 }, objectives: [1], eyepieces: [0.1, 0.05, 0.025], start: 0.9 },
  { id: "ringed-giant", title: "Ringed giant", creature: "a ring-rider", goal: "Fit the WHOLE ringed planet in the view and still spot the ring-rider.", distance: Number.POSITIVE_INFINITY, kind: "ringed", objectDegrees: 2.3, creatureDegrees: 0.12, creatureAt: { x: 0.75, y: -0.1 }, objectives: [1], eyepieces: [0.1, 0.05, 0.025], wholeInView: true, start: 0.7 },
  { id: "comet-camp", title: "Comet camp", creature: "a camper", goal: "The camp is only 25 m away. Close things need the eyepiece farther out!", distance: 25, kind: "comet", objectDegrees: 20, creatureDegrees: 0.115, creatureAt: { x: 0, y: 0 }, objectives: [1], eyepieces: [0.1, 0.05], start: 1.05 },
  { id: "ghost-nebula", title: "Ghost nebula", creature: "a glow-ghost", goal: "The nebula is faint. Too much magnification spreads its light thin. Choose both lenses with care.", distance: Number.POSITIVE_INFINITY, kind: "nebula", objectDegrees: 1.5, creatureDegrees: 0.12, creatureAt: { x: 0, y: 0 }, objectives: [0.5, 0.8, 1], eyepieces: [0.05, 0.025], faint: true, start: 0.5 },
  { id: "twin-moons", title: "Twin moons", creature: "a moon-hopper", goal: "Fit both moons in the view and spot the moon-hopper.", distance: Number.POSITIVE_INFINITY, kind: "twins", objectDegrees: 4, creatureDegrees: 0.2, creatureAt: { x: -1.2, y: 0.15 }, objectives: [0.5, 0.8, 1], eyepieces: [0.1, 0.05], wholeInView: true, start: 0.6 },
  { id: "tiny-moonbug", title: "Tiny moonbug", creature: "a moonbug", goal: "The moonbug is the smallest yet. Find the strongest lens pair.", distance: Number.POSITIVE_INFINITY, kind: "moon", objectDegrees: 0.6, creatureDegrees: 0.045, creatureAt: { x: 0, y: 0 }, objectives: [0.8, 1, 1.2], eyepieces: [0.05, 0.025], start: 0.9 },
  { id: "glow-galaxy", title: "Glow-worm galaxy", creature: "a glow-worm", goal: "A faint galaxy that must fit in the view. Not too little magnification, not too much!", distance: Number.POSITIVE_INFINITY, kind: "galaxy", objectDegrees: 2, creatureDegrees: 0.11, creatureAt: { x: 0.3, y: 0.2 }, objectives: [0.5, 0.8, 1, 1.2], eyepieces: [0.1, 0.05, 0.025], wholeInView: true, faint: true, start: 0.8 },
  { id: "waving-alien", title: "The waving alien", creature: "a waving alien", goal: "An alien waves from a hilltop 40 m away. It's tiny AND close: magnify and focus!", distance: 40, kind: "hill", objectDegrees: 30, creatureDegrees: 0.0573, creatureAt: { x: 0, y: 0 }, objectives: [0.8, 1, 1.2], eyepieces: [0.05, 0.025], start: 0.95 },
]);

export const targetOf = (level: number): SkyTarget => TARGETS[Math.min(TARGETS.length - 1, Math.max(0, level))] as SkyTarget;

export interface SpotterState {
  readonly objective: number;
  readonly eyepiece: number;
  /** Lens separation, m. */
  readonly separation: number;
  /** What a held finger is moving: the eyepiece on the tube, or fine focus by dragging the view. */
  readonly dragging: "tube" | "view" | null;
  /** Where a fine-focus drag started: pointer x and the separation then. */
  readonly anchor: { readonly x: number; readonly separation: number } | null;
  readonly photos: number;
  readonly spotted: boolean;
  readonly lastProblem: string | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function setupOf(state: Pick<SpotterState, "objective" | "eyepiece">, level: number): TelescopeSetup {
  const target = targetOf(level);
  return { objectiveFocalLength: target.objectives[state.objective] as number, eyepieceFocalLength: target.eyepieces[state.eyepiece] as number, aperture: APERTURE };
}

/** Everything the photo depends on, worked out from the lenses. */
export function viewOf(state: Pick<SpotterState, "objective" | "eyepiece" | "separation">, level: number) {
  const target = targetOf(level);
  const setup = setupOf(state, level);
  const magnification = calculateTelescopeMagnification(setup, target.distance);
  const creatureDegrees = calculateApparentAngle(setup, target.creatureDegrees * DEG, target.distance) / DEG;
  const objectDegrees = calculateApparentAngle(setup, target.objectDegrees * DEG, target.distance) / DEG;
  const blurDegrees = calculateBlurAngle(setup, EYE, target.distance, state.separation) / DEG;
  const vergence = calculateEyepieceVergence(setup, target.distance, state.separation);
  return {
    setup,
    magnification,
    creatureDegrees,
    objectDegrees,
    blurDegrees,
    vergence,
    exitPupil: calculateExitPupil(setup),
    brightness: calculateRelativeSurfaceBrightness(setup, EYE),
    imageDistance: calculateObjectiveImageDistance(setup.objectiveFocalLength, target.distance),
    focus: calculateFocusSeparation(setup, target.distance),
  };
}

/** What is wrong with a photo taken now, or null for a good one. */
export function photoProblem(state: Pick<SpotterState, "objective" | "eyepiece" | "separation">, level: number): string | null {
  const target = targetOf(level);
  const view = viewOf(state, level);
  if (view.blurDegrees > SHARP_FRACTION * view.creatureDegrees) {
    return view.vergence > 0
      ? "Blurry! Slide the eyepiece IN, closer to the big lens."
      : "Blurry! Slide the eyepiece OUT, away from the big lens.";
  }
  if (view.creatureDegrees < CREATURE_MIN_DEGREES) {
    return `Sharp, but ${target.creature} is too small to see. You need more magnification: a shorter eyepiece or a longer big lens.`;
  }
  if (target.wholeInView && view.objectDegrees > APPARENT_FIELD_DEGREES) {
    return "Too close-up: the whole thing doesn't fit in the view. Use less magnification.";
  }
  if (target.faint && view.brightness < FAINT_MIN_BRIGHTNESS) {
    return "Too dim! So much magnification spreads the faint light too thin. Use less.";
  }
  return null;
}

export function createSpotter(level: number): SpotterState {
  return {
    objective: 0,
    eyepiece: 0,
    separation: targetOf(level).start,
    dragging: null,
    anchor: null,
    photos: 0,
    spotted: false,
    lastProblem: null,
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: SpotterState["events"], effect: SoundEffect): SpotterState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry. */
export const TUBE_X0 = 80;
export const TUBE_PX_PER_M = 450;
export const TUBE_Y = 378;
const RAY_PX_PER_M = 1000;
export const VIEW = Object.freeze({ x: 610, y: 180, r: 168 });
const VIEW_PX_PER_DEGREE = VIEW.r / (APPARENT_FIELD_DEGREES / 2);
export const CARD = Object.freeze({ y: 480, width: 62, height: 54, gap: 8, x0: 40 });

export const tubeX = (separation: number) => TUBE_X0 + separation * TUBE_PX_PER_M;

/** Centres of the lens cards: big lenses first, then a gap, then eyepieces. */
export function cardSpots(level: number): { readonly objectives: number[]; readonly eyepieces: number[] } {
  const target = targetOf(level);
  const step = CARD.width + CARD.gap;
  const objectives = target.objectives.map((_, index) => CARD.x0 + CARD.width / 2 + index * step);
  const start = CARD.x0 + CARD.width / 2 + target.objectives.length * step + 22;
  return { objectives, eyepieces: target.eyepieces.map((_, index) => start + index * step) };
}

const clampSeparation = (value: number) => Math.min(MAX_SEPARATION, Math.max(MIN_SEPARATION, value));

export function stepSpotter(state: SpotterState, input: ArcadeInput, dt: number, level: number): SpotterState {
  const target = targetOf(level);
  let { objective, eyepiece, separation, dragging, anchor, photos, spotted, lastProblem, events, fx, emissions } = state;
  const before = { objective, eyepiece };
  if (input.pressed.has("objective")) objective = (objective + 1) % target.objectives.length;
  if (input.pressed.has("eyepiece")) eyepiece = (eyepiece + 1) % target.eyepieces.length;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const cards = cardSpots(level);
    const onCard = (x: number) => Math.abs(pointer.x - x) <= CARD.width / 2 && Math.abs(pointer.y - CARD.y) <= CARD.height / 2;
    const objectiveCard = cards.objectives.findIndex(onCard);
    const eyepieceCard = cards.eyepieces.findIndex(onCard);
    if (objectiveCard >= 0) objective = objectiveCard;
    else if (eyepieceCard >= 0) eyepiece = eyepieceCard;
    else if (Math.abs(pointer.y - TUBE_Y) <= 50 && pointer.x >= tubeX(MIN_SEPARATION) - 30 && pointer.x <= tubeX(MAX_SEPARATION) + 30) dragging = "tube";
    else if (Math.hypot(pointer.x - VIEW.x, pointer.y - VIEW.y) <= VIEW.r) {
      dragging = "view";
      anchor = { x: pointer.x, separation };
    }
  }
  if (dragging === "tube" && pointer?.down) separation = clampSeparation((pointer.x - TUBE_X0) / TUBE_PX_PER_M);
  if (dragging === "view" && anchor && pointer?.down) separation = clampSeparation(anchor.separation + (pointer.x - anchor.x) * VIEW_DRAG_FOCUS);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) {
    dragging = null;
    anchor = null;
  }
  if (input.held.has("in")) separation = clampSeparation(separation - FINE_FOCUS_SPEED * dt);
  if (input.held.has("out")) separation = clampSeparation(separation + FINE_FOCUS_SPEED * dt);
  if (objective !== before.objective || eyepiece !== before.eyepiece) {
    events = addEvent(events, "tap");
    lastProblem = null;
  }
  if (input.pressed.has("photo") && !spotted) {
    photos += 1;
    const problem = photoProblem({ objective, eyepiece, separation }, level);
    if (problem === null) {
      spotted = true;
      events = addEvent(events, "catch");
      emissions += 1;
      fx = emitParticles(fx, { x: VIEW.x, y: VIEW.y, count: 24, speed: 240, direction: 0, spread: Math.PI * 2, life: 1.4, size: 8, colours: ["#ffe08a", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    } else {
      lastProblem = problem;
      events = addEvent(events, "lose");
    }
  }
  return { objective, eyepiece, separation, dragging, anchor, photos, spotted, lastProblem, time: state.time + dt, fx: stepParticles(fx, dt, 0, 1.2), emissions, events };
}

function verdict(state: SpotterState, level: number) {
  const target = targetOf(level);
  if (state.spotted) {
    return { status: "won" as const, message: `Snap! You spotted ${target.creature}${state.photos === 1 ? " with your first photo" : ""}.` };
  }
  if (state.photos >= PHOTOS) {
    return { status: "lost" as const, message: `Out of film. ${state.lastProblem ?? ""}` };
  }
  if (state.lastProblem) return { status: "playing" as const, message: state.lastProblem };
  return { status: "playing" as const, message: "Slide the eyepiece until the view is sharp, then take a photo." };
}

// ---------- drawing ----------

function drawCreature(context: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string, waving: number): void {
  const r = Math.max(1, size / 2);
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, r, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = colour;
  context.lineWidth = Math.max(1, r * 0.25);
  context.beginPath();
  context.moveTo(x + r * 0.7, y - r * 0.4);
  context.lineTo(x + r * (1.5 + 0.2 * waving), y - r * 1.3);
  context.moveTo(x - r * 0.4, y - r * 0.9);
  context.lineTo(x - r * 0.6, y - r * 1.6);
  context.stroke();
  context.fillStyle = "#ffffff";
  for (const dx of [-0.35, 0.35]) {
    context.beginPath();
    context.arc(x + dx * r, y - r * 0.15, r * 0.28, 0, 2 * Math.PI);
    context.fill();
  }
  context.fillStyle = "#1d2440";
  for (const dx of [-0.35, 0.35]) {
    context.beginPath();
    context.arc(x + dx * r, y - r * 0.12, r * 0.13, 0, 2 * Math.PI);
    context.fill();
  }
}

/** Draws the object as seen in the eyepiece: `scale` px per naked-eye degree, centred on (0, 0). */
function drawSkyObject(context: CanvasRenderingContext2D, target: SkyTarget, scale: number, time: number): void {
  const size = target.objectDegrees * scale;
  const creature = () => drawCreature(context, target.creatureAt.x * scale, -target.creatureAt.y * scale, target.creatureDegrees * scale, "#3ed6a5", Math.sin(time * 4));
  switch (target.kind) {
    case "hill":
    case "comet": {
      context.fillStyle = target.kind === "comet" ? "#2f5a8a" : "#2f6b3a";
      context.beginPath();
      context.ellipse(0, target.creatureDegrees * scale * 3 + size * 0.5, size, size * 0.5, 0, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "#6b4a2a";
      context.fillRect(-target.creatureDegrees * scale * 0.4, target.creatureDegrees * scale * 0.5, target.creatureDegrees * scale * 0.8, target.creatureDegrees * scale * 3);
      if (target.kind === "comet") {
        context.fillStyle = "#ff9a1f";
        context.beginPath();
        context.moveTo(-target.creatureDegrees * scale * 2, target.creatureDegrees * scale * 3);
        context.lineTo(-target.creatureDegrees * scale * 3, target.creatureDegrees * scale * 0.6);
        context.lineTo(-target.creatureDegrees * scale * 4, target.creatureDegrees * scale * 3);
        context.fill();
      }
      creature();
      return;
    }
    case "moon":
      context.fillStyle = target.id === "red-moon" ? "#d9534f" : "#c9d1e0";
      context.beginPath();
      context.arc(0, 0, size / 2, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "rgb(0 0 0 / 18%)";
      for (const [cx, cy, cr] of [[-0.2, -0.15, 0.12], [0.25, 0.1, 0.09], [0.05, 0.3, 0.07], [0, 0.02, 0.1]] as const) {
        context.beginPath();
        context.arc(cx * size, cy * size, cr * size, 0, 2 * Math.PI);
        context.fill();
      }
      creature();
      return;
    case "ringed":
      context.strokeStyle = "#ffe08a";
      context.lineWidth = Math.max(2, size * 0.05);
      context.beginPath();
      context.ellipse(0, 0, size / 2, size * 0.14, -0.15, 0, 2 * Math.PI);
      context.stroke();
      context.fillStyle = "#ff8fb1";
      context.beginPath();
      context.arc(0, 0, size * 0.26, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "#c9d1e0";
      context.beginPath();
      context.arc(target.creatureAt.x * scale, -target.creatureAt.y * scale, target.creatureDegrees * scale * 1.6, 0, 2 * Math.PI);
      context.fill();
      creature();
      return;
    case "twins":
      for (const x of [-0.3, 0.3]) {
        context.fillStyle = x < 0 ? "#c9d1e0" : "#ffc2d4";
        context.beginPath();
        context.arc(x * size, 0, size * 0.18, 0, 2 * Math.PI);
        context.fill();
      }
      creature();
      return;
    case "nebula":
    case "galaxy": {
      const colours = target.kind === "nebula" ? ["#7b5cff", "#3ed6a5", "#ff8fb1"] : ["#ffe08a", "#ff8fb1", "#5ab4ff"];
      colours.forEach((colour, index) => {
        context.fillStyle = colour;
        context.globalAlpha *= 0.55;
        context.beginPath();
        context.ellipse((index - 1) * size * 0.12, (index - 1) * size * 0.05, size * (0.5 - index * 0.1), size * (target.kind === "galaxy" ? 0.18 : 0.38), target.kind === "galaxy" ? 0.4 : index, 0, 2 * Math.PI);
        context.fill();
        context.globalAlpha /= 0.55;
      });
      creature();
      return;
    }
  }
}

/** An off-screen canvas for the eyepiece view (twice the stage resolution), made once. */
const SCRATCH_SCALE = 2;
let scratchCache: HTMLCanvasElement | null = null;
function scratchCanvas(): HTMLCanvasElement | null {
  if (scratchCache === null && typeof document !== "undefined") {
    scratchCache = document.createElement("canvas");
    scratchCache.width = 2 * VIEW.r * SCRATCH_SCALE;
    scratchCache.height = 2 * VIEW.r * SCRATCH_SCALE;
  }
  return scratchCache;
}

const STARS = (() => {
  const random = createRandom(2718);
  return Array.from({ length: 90 }, () => ({ x: random() * STAGE_WIDTH, y: random() * STAGE_HEIGHT, r: 0.6 + random() * 1.4, phase: random() * 6 }));
})();

function drawSky(context: CanvasRenderingContext2D, frame: { time: number; reducedMotion: boolean }): void {
  const gradient = context.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
  gradient.addColorStop(0, "#05061a");
  gradient.addColorStop(1, "#1a1240");
  context.fillStyle = gradient;
  context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  context.fillStyle = "#ffffff";
  for (const star of STARS) {
    context.globalAlpha = frame.reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(frame.time * 1.5 + star.phase);
    context.beginPath();
    context.arc(star.x, star.y, star.r, 0, 2 * Math.PI);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawView(context: CanvasRenderingContext2D, state: SpotterState, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const target = targetOf(level);
  const view = viewOf(state, level);
  context.save();
  context.beginPath();
  context.arc(VIEW.x, VIEW.y, VIEW.r, 0, 2 * Math.PI);
  context.fillStyle = "#03040f";
  context.fill();
  context.clip();
  context.translate(VIEW.x, VIEW.y);
  // A telescope turns the view upside down.
  context.rotate(Math.PI);
  const scale = (view.objectDegrees / target.objectDegrees) * VIEW_PX_PER_DEGREE;
  const blur = Math.min(60, view.blurDegrees * VIEW_PX_PER_DEGREE);
  const dimming = target.faint ? Math.min(1, view.brightness / 0.25) : 1;
  const time = frame.reducedMotion ? 0 : frame.time;
  context.globalAlpha = 0.15 + 0.85 * dimming;
  const scratch = blur >= 0.6 ? scratchCanvas() : null;
  const scratchContext = scratch?.getContext("2d") ?? null;
  if (scratch && scratchContext && typeof context.filter === "string") {
    // Draw the sharp view off screen, then blur it as a whole: a defocused eyepiece blurs every point the same.
    scratchContext.setTransform(1, 0, 0, 1, 0, 0);
    scratchContext.clearRect(0, 0, scratch.width, scratch.height);
    scratchContext.setTransform(SCRATCH_SCALE, 0, 0, SCRATCH_SCALE, scratch.width / 2, scratch.height / 2);
    drawSkyObject(scratchContext, target, scale, time);
    context.filter = `blur(${(blur / 2).toFixed(1)}px)`;
    context.drawImage(scratch, -VIEW.r, -VIEW.r, 2 * VIEW.r, 2 * VIEW.r);
    context.filter = "none";
  } else {
    const copies = blur < 0.6 ? [[0, 0]] : [[0, 0], ...[0.35, 0.7].flatMap((ring) => Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4 + ring) * blur * ring, Math.sin((i * Math.PI) / 4 + ring) * blur * ring]))];
    context.globalAlpha /= copies.length === 1 ? 1 : 5;
    for (const [dx, dy] of copies) {
      context.save();
      context.translate(dx as number, dy as number);
      drawSkyObject(context, target, scale, time);
      context.restore();
    }
  }
  context.restore();
  context.strokeStyle = "#8fa3c8";
  context.lineWidth = 8;
  context.beginPath();
  context.arc(VIEW.x, VIEW.y, VIEW.r, 0, 2 * Math.PI);
  context.stroke();
  drawLabel(context, "↔ drag the view to fine-focus", VIEW.x, VIEW.y + VIEW.r + 4, "space");
  drawLabel(context, `Magnified ×${view.magnification.toFixed(1)}, upside down`, 150, 290, "space");
}

function drawTube(context: CanvasRenderingContext2D, state: SpotterState, level: number): void {
  const target = targetOf(level);
  const view = viewOf(state, level);
  const eyepieceX = tubeX(state.separation);
  context.fillStyle = "#2a3358";
  context.beginPath();
  context.roundRect(TUBE_X0 - 10, TUBE_Y - 34, eyepieceX - TUBE_X0 + 30, 68, 12);
  context.fill();
  // Rays from the top, middle and bottom of the big lens (paraxial; heights drawn bigger than the lengths).
  const objectiveF = view.setup.objectiveFocalLength;
  const eyepieceF = view.setup.eyepieceFocalLength;
  context.strokeStyle = "#ffe08a";
  context.lineWidth = 2;
  for (const h0 of [-APERTURE / 2, 0, APERTURE / 2]) {
    const slopeIn = target.distance === Number.POSITIVE_INFINITY ? 0 : h0 / target.distance;
    const slope = slopeIn - h0 / objectiveF;
    const hEye = h0 + slope * state.separation;
    const slopeOut = slope - hEye / eyepieceF;
    const exitLength = 0.12;
    context.beginPath();
    context.moveTo(TUBE_X0 - 60, TUBE_Y - (h0 - slopeIn * 0.1) * RAY_PX_PER_M);
    context.lineTo(TUBE_X0, TUBE_Y - h0 * RAY_PX_PER_M);
    context.lineTo(eyepieceX, TUBE_Y - hEye * RAY_PX_PER_M);
    context.lineTo(eyepieceX + exitLength * TUBE_PX_PER_M, TUBE_Y - Math.max(-0.05, Math.min(0.05, hEye + slopeOut * exitLength)) * RAY_PX_PER_M);
    context.stroke();
  }
  // Lenses.
  context.fillStyle = "rgb(191 233 255 / 85%)";
  context.beginPath();
  context.ellipse(TUBE_X0, TUBE_Y, 9, 40, 0, 0, 2 * Math.PI);
  context.fill();
  context.beginPath();
  context.ellipse(eyepieceX, TUBE_Y, 6, 20, 0, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#8fa3c8";
  context.fillRect(eyepieceX - 4, TUBE_Y - 36, 8, 10);
  context.fillRect(eyepieceX - 4, TUBE_Y + 26, 8, 10);
  // Centimetre scale.
  context.fillStyle = "#e9f3ff";
  context.font = "700 11px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "top";
  for (let cm = 0; cm <= MAX_SEPARATION * 100; cm += 10) {
    context.fillRect(tubeX(cm / 100) - 1, TUBE_Y + 40, 2, cm % 50 === 0 ? 10 : 5);
    if (cm % 50 === 0) context.fillText(`${cm} cm`, tubeX(cm / 100), TUBE_Y + 52);
  }
  drawLabel(context, `Eyepiece at ${(state.separation * 100).toFixed(1)} cm`, 170, TUBE_Y - 52, "space");
}

function drawCards(context: CanvasRenderingContext2D, state: SpotterState, level: number): void {
  const target = targetOf(level);
  const spots = cardSpots(level);
  const card = (x: number, focal: number, chosen: boolean, big: boolean) => {
    context.fillStyle = chosen ? "#ffe08a" : "#e9f3ff";
    context.beginPath();
    context.roundRect(x - CARD.width / 2, CARD.y - CARD.height / 2, CARD.width, CARD.height, 10);
    context.fill();
    if (chosen) {
      context.strokeStyle = "#ff8fb1";
      context.lineWidth = 3;
      context.stroke();
    }
    context.fillStyle = "#05061a";
    context.font = "700 11px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(big ? "Big lens" : "Eyepiece", x, CARD.y - 13);
    context.font = "700 14px 'DM Sans', 'Segoe UI', sans-serif";
    context.fillText(`${+(focal * 100).toFixed(1)} cm`, x, CARD.y + 9);
  };
  target.objectives.forEach((focal, index) => card(spots.objectives[index] as number, focal, index === state.objective, true));
  target.eyepieces.forEach((focal, index) => card(spots.eyepieces[index] as number, focal, index === state.eyepiece, false));
}

function drawSpotter(context: CanvasRenderingContext2D, state: SpotterState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  drawSky(context, frame);
  drawView(context, state, frame, level);
  drawTube(context, state, level);
  drawCards(context, state, level);
  const mood = state.spotted ? "happy" : state.lastProblem ? "oops" : "idle";
  drawArt(context, characterPicture("nova", mood), 150, 190, 130);
  drawParticles(context, state.fx);
}

export const starSpotter: ArcadeGameDefinition<SpotterState> = {
  id: "star-spotter",
  title: "Star Spotter Telescope",
  worldId: "optics",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag the eyepiece along the tube. For fine focus, drag the round view left or right (or hold ← →). Tap a lens card (or press O and E) to swap lenses. Photo! (Space) when you can see the creature.",
  levels: TARGETS.map((target) => ({ id: target.id, title: target.title, goal: target.goal })),
  actions: [
    { id: "in", label: "Eyepiece in", keys: ["ArrowLeft"], hold: true },
    { id: "out", label: "Eyepiece out", keys: ["ArrowRight"], hold: true },
    { id: "objective", label: "Next big lens", keys: ["o", "O"] },
    { id: "eyepiece", label: "Next eyepiece", keys: ["e", "E"] },
    { id: "photo", label: "Photo!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Where must the eyepiece go for a sharp view? Tap that spot on the tube. (Hint: watch where the light rays cross.)",
    start: { x: tubeX(0.6), y: TUBE_Y },
    goodWithin: 18,
    answer: (state, level) => ({ x: tubeX(viewOf(state, level).focus), y: TUBE_Y }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createSpotter,
  step: stepSpotter,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.photos === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const view = viewOf(state, level);
    const sharpness = Math.max(0, Math.min(1, 1 - view.blurDegrees / Math.max(1e-6, 2 * SHARP_FRACTION * view.creatureDegrees)));
    return {
      lives: PHOTOS - state.photos,
      maxLives: PHOTOS,
      meter: { label: "Sharp", value: sharpness, text: `${Math.round(sharpness * 100)} %` },
    };
  },
  draw: drawSpotter,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const target = targetOf(level);
    const view = viewOf(state, level);
    const sharp = view.blurDegrees <= SHARP_FRACTION * view.creatureDegrees;
    return `Big lens ${Math.round(view.setup.objectiveFocalLength * 100)} centimetres, eyepiece ${+(view.setup.eyepieceFocalLength * 100).toFixed(1)} centimetres, ${(state.separation * 100).toFixed(1)} centimetres apart. Magnification ${view.magnification.toFixed(1)} times. The view is ${sharp ? "sharp" : "blurry"} and upside down; ${target.creature} looks ${view.creatureDegrees.toFixed(1)} degrees wide. ${PHOTOS - state.photos} photos left.`;
  },
  science: {
    idea: "The big lens bends the light from far away into a small, upside-down picture inside the tube. The eyepiece is a magnifying glass for that picture. It's sharp when the picture sits exactly one eyepiece focal length in front of the eyepiece.",
    formula: "Lens equation: 1/f = 1/dₒ + 1/dᵢ.  Sharp when the lenses are dᵢ + f_eyepiece apart.  Magnification M = f_big lens / f_eyepiece (for far-away things).",
    explain: (state, level) => {
      const target = targetOf(level);
      const view = viewOf(state, level);
      return [
        { label: "Lenses", value: `big lens f = ${Math.round(view.setup.objectiveFocalLength * 100)} cm, eyepiece f = ${+(view.setup.eyepieceFocalLength * 100).toFixed(1)} cm` },
        { label: "Distance to the object", value: target.distance === Number.POSITIVE_INFINITY ? "very far (light arrives parallel)" : `${target.distance} m` },
        { label: "Picture inside the tube", value: `${(view.imageDistance * 100).toFixed(1)} cm behind the big lens` },
        { label: "Sharp spot for the eyepiece", value: `${(view.focus * 100).toFixed(1)} cm (yours: ${(state.separation * 100).toFixed(1)} cm)` },
        { label: "Magnification", value: `×${view.magnification.toFixed(1)}: ${target.creature} looks ${view.creatureDegrees.toFixed(1)}° wide (need ${CREATURE_MIN_DEGREES}°)` },
        { label: "Light beam leaving the eyepiece", value: `${(view.exitPupil * 1000).toFixed(1)} mm wide, brightness ${Math.round(view.brightness * 100)} % of naked eye` },
      ];
    },
    assumptions: `Thin lenses and small angles, with no colour fringes or other lens faults. The big lens is ${APERTURE * 100} cm across and the eye's pupil ${EYE.pupil * 1000} mm. The relaxed eye can focus slightly diverging light (up to ${EYE.accommodation} diopter) but not converging light. A creature counts as seen when it looks at least ${CREATURE_MIN_DEGREES}° wide (about your thumb at arm's length) and the blur is under ${SHARP_FRACTION * 100} % of its size. The view on screen is smaller than through a real eyepiece, which shows about ${APPARENT_FIELD_DEGREES}°. The creatures and sizes are made up.`,
  },
};
