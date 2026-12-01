import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { CARD_SPRITES } from "../../game-engine/arcade/art/sprites";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { CardSpriteId } from "../../data/games/arcadeCatalog";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { calculateImageCountFormula, countCopies, findMirrorImages, isInsideWedge, isSeamlessPattern, type MirrorPoint } from "../../physics/optics";

/**
 * Kaleidoscope Studio (ROADMAP task 190). A creative toy: two mirrors hinged together, a sticker between them,
 * and a finger to draw with. Every copy on the screen is a real mirror image, found by reflecting again and
 * again in the two mirrors (src/physics/optics/kaleidoscope.ts). Each level asks for a pattern with a number of
 * copies; the pattern closes with no seam only when the mirror angle divides 360°, giving 360°/angle − 1 images.
 */

export const MIN_ANGLE = 20;
export const MAX_ANGLE = 180;
export const TRIES = 3;
/** How fast a held Wider or Narrower turns the mirror after the first step, degrees per second. */
const TURN_RATE = 20;
const HOLD_DELAY = 0.35;
/** Each reflection keeps this fraction of the light (good household mirrors keep 85–95 %). */
export const MIRROR_REFLECTANCE = 0.92;
const MAX_POINTS = 700;

/** Stage geometry: the hinge, the mirror length and the protractor. */
export const HINGE = Object.freeze({ x: 330, y: 300 });
export const MIRROR_LENGTH = 210;
export const PROTRACTOR_RADIUS = 250;
const STICKER_RADIUS = 120;
const STICKER_SIZE = 54;
export const CLEAR_BUTTON = Object.freeze({ x: 724, y: 396, width: 140, height: 44 });

export interface PatternLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly copies: number;
  readonly startAngle: number;
  readonly sprite: CardSpriteId;
  readonly thing: string;
}

export const PATTERNS: readonly PatternLevel[] = Object.freeze([
  { id: "four-drops", title: "Four drops", copies: 4, startAngle: 120, sprite: "drop", thing: "drops", goal: "Turn the mirror to make a pattern of 4 raindrops." },
  { id: "butterfly", title: "Butterfly", copies: 2, startAngle: 60, sprite: "beanbag", thing: "wings", goal: "Open the mirrors wide to make just 2: one wing and its mirror twin." },
  { id: "six-atoms", title: "Snowflake", copies: 6, startAngle: 90, sprite: "atom", thing: "sparkles", goal: "Snowflakes have 6 arms. Make 6 copies." },
  { id: "eight-flames", title: "Fire flower", copies: 8, startAngle: 60, sprite: "flame", thing: "flames", goal: "Make a fire flower with 8 flames." },
  { id: "three-bolts", title: "Thunder trio", copies: 3, startAngle: 72, sprite: "bolt", thing: "bolts", goal: "Make exactly 3 lightning bolts." },
  { id: "five-fish", title: "Starfish", copies: 5, startAngle: 90, sprite: "fish", thing: "fish", goal: "Make a starfish of 5 fish. Odd numbers are tricky!" },
  { id: "ten-balls", title: "Ten-ball wheel", copies: 10, startAngle: 45, sprite: "ball", thing: "balls", goal: "Make a wheel of 10 balls." },
  { id: "twelve-planets", title: "Clock of planets", copies: 12, startAngle: 45, sprite: "planet", thing: "planets", goal: "A clock has 12 hours. Make 12 planets." },
  { id: "nine-popcorn", title: "Popcorn ring", copies: 9, startAngle: 60, sprite: "popcorn", thing: "popcorns", goal: "Make a ring of 9 popcorn tubs." },
  { id: "eighteen-gears", title: "Gear galaxy", copies: 18, startAngle: 30, sprite: "gear", thing: "gears", goal: "The grand finale: 18 gears in one pattern!" },
]);

export const patternOf = (level: number): PatternLevel => PATTERNS[Math.min(PATTERNS.length - 1, Math.max(0, level))] as PatternLevel;

/** The angle that makes a closed pattern of `copies`: 360° / copies. */
export const neededAngle = (level: number): number => 360 / patternOf(level).copies;

export interface KaleidoscopeState {
  /** Mirror angle in degrees; the mirror snaps to whole degrees. */
  readonly angle: number;
  readonly holdFor: number;
  readonly mode: "turn" | "draw" | null;
  /** The drawing, in mirror coordinates (hinge at 0, 0; y up). */
  readonly strokes: readonly (readonly MirrorPoint[])[];
  readonly misses: number;
  readonly done: boolean;
  readonly lastProblem: string | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const angleOf = (state: Pick<KaleidoscopeState, "angle">): number => Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, Math.round(state.angle)));
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The sticker sits on the bisector between the mirrors. */
export function stickerPoint(state: Pick<KaleidoscopeState, "angle">): MirrorPoint {
  const half = radians(angleOf(state)) / 2;
  return { x: STICKER_RADIUS * Math.cos(half), y: STICKER_RADIUS * Math.sin(half) };
}

export const copiesOf = (state: Pick<KaleidoscopeState, "angle">): number => countCopies(stickerPoint(state), radians(angleOf(state)));
export const seamlessOf = (state: Pick<KaleidoscopeState, "angle">): boolean => isSeamlessPattern(stickerPoint(state), radians(angleOf(state)));

export const toMirror = (x: number, y: number): MirrorPoint => ({ x: x - HINGE.x, y: HINGE.y - y });
export const toStage = (point: MirrorPoint) => ({ x: HINGE.x + point.x, y: HINGE.y - point.y });
/** A point on the protractor at an angle, stage px. */
export const protractorSpot = (degrees: number) => toStage({ x: PROTRACTOR_RADIUS * Math.cos(radians(degrees)), y: PROTRACTOR_RADIUS * Math.sin(radians(degrees)) });

export function createStudio(level: number): KaleidoscopeState {
  return { angle: patternOf(level).startAngle, holdFor: 0, mode: null, strokes: [], misses: 0, done: false, lastProblem: null, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: KaleidoscopeState["events"], effect: SoundEffect): KaleidoscopeState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Distance from a point to the moving mirror's line (and its handle out to the protractor). */
function nearMovingMirror(point: MirrorPoint, angle: number): boolean {
  const direction = { x: Math.cos(radians(angle)), y: Math.sin(radians(angle)) };
  const along = point.x * direction.x + point.y * direction.y;
  const across = Math.abs(point.x * direction.y - point.y * direction.x);
  return along > 50 && along < PROTRACTOR_RADIUS + 30 && across < 36;
}

function pointerAngle(point: MirrorPoint): number {
  let degrees = (Math.atan2(point.y, point.x) * 180) / Math.PI;
  if (degrees < 0) degrees = point.x < 0 ? MAX_ANGLE : MIN_ANGLE;
  return Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, Math.round(degrees)));
}

/** What is wrong with the pattern, for a child, or null when it is right. */
export function patternProblem(state: Pick<KaleidoscopeState, "angle">, level: number): string | null {
  const pattern = patternOf(level);
  const copies = copiesOf(state);
  if (copies === pattern.copies && seamlessOf(state)) return null;
  const fits = 360 / angleOf(state);
  if (Math.round(fits) === pattern.copies) {
    return `Almost! You see ${copies} ${pattern.thing}: where the last copies meet they don't line up, so there's a seam. Turn the mirror a tiny bit.`;
  }
  return fits < pattern.copies
    ? `You see ${copies} ${pattern.thing}. For more copies, close the mirrors (a smaller angle).`
    : `You see ${copies} ${pattern.thing}. For fewer copies, open the mirrors (a bigger angle).`;
}

export function stepStudio(state: KaleidoscopeState, input: ArcadeInput, dt: number, level: number): KaleidoscopeState {
  let { angle, holdFor, mode, strokes, misses, done, lastProblem, events, fx, emissions } = state;
  const before = angleOf(state);
  const direction = (input.held.has("wider") ? 1 : 0) - (input.held.has("narrower") ? 1 : 0);
  if (direction === 0) {
    holdFor = 0;
  } else {
    if (holdFor === 0) angle = Math.round(angle) + direction;
    else if (holdFor > HOLD_DELAY) angle += direction * TURN_RATE * dt;
    holdFor += dt;
    angle = Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle));
  }
  if (input.pressed.has("clear")) strokes = [];
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const point = toMirror(pointer.x, pointer.y);
    if (Math.abs(pointer.x - CLEAR_BUTTON.x) <= CLEAR_BUTTON.width / 2 && Math.abs(pointer.y - CLEAR_BUTTON.y) <= CLEAR_BUTTON.height / 2) {
      strokes = [];
    } else if (nearMovingMirror(point, angleOf({ angle })) || Math.abs(Math.hypot(point.x, point.y) - PROTRACTOR_RADIUS) < 24) {
      mode = "turn";
    } else if (Math.hypot(point.x, point.y) < MIRROR_LENGTH - 4 && isInsideWedge(point, radians(angleOf({ angle })))) {
      mode = "draw";
      strokes = [...strokes, [point]];
    }
  }
  if (pointer?.down && mode === "turn") {
    angle = pointerAngle(toMirror(pointer.x, pointer.y));
  } else if (pointer?.down && mode === "draw") {
    const point = toMirror(pointer.x, pointer.y);
    const stroke = strokes[strokes.length - 1] ?? [];
    const last = stroke[stroke.length - 1];
    const total = strokes.reduce((sum, line) => sum + line.length, 0);
    if (total < MAX_POINTS && Math.hypot(point.x, point.y) < MIRROR_LENGTH - 4 && isInsideWedge(point, radians(angleOf({ angle }))) && (!last || Math.hypot(point.x - last.x, point.y - last.y) > 4)) {
      strokes = [...strokes.slice(0, -1), [...stroke, point]];
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) mode = null;
  if (angleOf({ angle }) !== before) {
    lastProblem = null;
    events = addEvent(events, "tap");
  }
  if (input.pressed.has("tada") && !done) {
    const problem = patternProblem({ angle }, level);
    if (problem === null) {
      done = true;
      events = addEvent(events, "catch");
      emissions += 1;
      fx = emitParticles(fx, { x: HINGE.x, y: HINGE.y, count: 30, speed: 300, direction: 0, spread: Math.PI * 2, life: 1.4, size: 9, colours: ["#ffd23f", "#ff8fb1", "#5ab4ff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    } else {
      misses += 1;
      lastProblem = problem;
      events = addEvent(events, "lose");
    }
  }
  return { angle, holdFor, mode, strokes, misses, done, lastProblem, time: state.time + dt, fx: stepParticles(fx, dt, 120, 0.6), emissions, events };
}

function verdict(state: KaleidoscopeState, level: number) {
  const pattern = patternOf(level);
  if (state.done) return { status: "won" as const, message: `Ta-da! ${pattern.copies} ${pattern.thing} in a perfect pattern, with the mirrors at ${angleOf(state)}°.` };
  if (state.misses >= TRIES) return { status: "lost" as const, message: `Out of tries. ${state.lastProblem ?? ""}` };
  if (state.lastProblem) return { status: "playing" as const, message: state.lastProblem };
  return { status: "playing" as const, message: "Turn the mirror, count the copies, and press Ta-da! Draw between the mirrors too." };
}

// ---------- drawing ----------

const STROKE_COLOURS = ["#ff6b5a", "#3ed6a5", "#ffd23f", "#7b5cff", "#5ab4ff", "#ff8fb1"];

/** Sets the canvas so that drawing in mirror coordinates lands on the stage, through an image's transformation. */
function withImage(context: CanvasRenderingContext2D, image: { rotation: number; flipped: boolean } | null, draw: () => void): void {
  context.save();
  context.translate(HINGE.x, HINGE.y);
  context.scale(1, -1);
  if (image) {
    context.rotate(image.rotation);
    if (image.flipped) context.scale(1, -1);
  }
  draw();
  context.restore();
}

function drawStrokes(context: CanvasRenderingContext2D, state: KaleidoscopeState, angle: number): void {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 5;
  state.strokes.forEach((stroke, strokeIndex) => {
    if (stroke.length === 0) return;
    context.strokeStyle = STROKE_COLOURS[strokeIndex % STROKE_COLOURS.length] as string;
    const images = stroke.map((point) => new Map(findMirrorImages(point, angle).map((image) => [image.sequence, image])));
    const keys = new Set<string>(["", ...images.flatMap((map) => [...map.keys()])]);
    for (const key of keys) {
      const sample = key === "" ? null : images.find((map) => map.has(key))?.get(key);
      context.globalAlpha = sample ? MIRROR_REFLECTANCE ** sample.reflections : 1;
      withImage(context, sample ?? null, () => {
        context.beginPath();
        if (stroke.length === 1) {
          const only = stroke[0] as MirrorPoint;
          context.arc(only.x, only.y, 2.5, 0, 2 * Math.PI);
          context.stroke();
          return;
        }
        for (let i = 1; i < stroke.length; i += 1) {
          // The same image of both ends: a point near a mirror's edge may have fewer images than its neighbour.
          if (key !== "" && !(images[i - 1]?.has(key) && images[i]?.has(key))) continue;
          const from = stroke[i - 1] as MirrorPoint;
          const to = stroke[i] as MirrorPoint;
          context.moveTo(from.x, from.y);
          context.lineTo(to.x, to.y);
        }
        context.stroke();
      });
    }
  });
  context.globalAlpha = 1;
}

function drawStudio(context: CanvasRenderingContext2D, state: KaleidoscopeState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const pattern = patternOf(level);
  const degrees = angleOf(state);
  const angle = radians(degrees);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 420, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#2a2350";
  context.beginPath();
  context.roundRect(628, 30, 318, 400, 18);
  context.fill();

  // The kaleidoscope disc and the wedge between the mirrors.
  context.fillStyle = "#14112b";
  context.beginPath();
  context.arc(HINGE.x, HINGE.y, MIRROR_LENGTH + 6, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "rgb(255 255 255 / 10%)";
  context.beginPath();
  context.moveTo(HINGE.x, HINGE.y);
  context.arc(HINGE.x, HINGE.y, MIRROR_LENGTH, 0, -angle, true);
  context.closePath();
  context.fill();

  // Protractor.
  context.strokeStyle = "rgb(255 255 255 / 80%)";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(HINGE.x, HINGE.y, PROTRACTOR_RADIUS, 0, -Math.PI, true);
  context.stroke();
  context.font = "700 12px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let tick = 0; tick <= 180; tick += 10) {
    const inner = protractorSpot(tick);
    const outerPoint = toStage({ x: (PROTRACTOR_RADIUS + (tick % 30 === 0 ? 14 : 7)) * Math.cos(radians(tick)), y: (PROTRACTOR_RADIUS + (tick % 30 === 0 ? 14 : 7)) * Math.sin(radians(tick)) });
    context.beginPath();
    context.moveTo(inner.x, inner.y);
    context.lineTo(outerPoint.x, outerPoint.y);
    context.stroke();
    if (tick % 30 === 0) {
      const label = toStage({ x: (PROTRACTOR_RADIUS + 28) * Math.cos(radians(tick)), y: (PROTRACTOR_RADIUS + 28) * Math.sin(radians(tick)) });
      context.fillStyle = "#1d2440";
      context.fillText(`${tick}°`, label.x, label.y);
    }
  }

  // Images of the sticker: each reflection loses a little light.
  const sticker = stickerPoint(state);
  const art = CARD_SPRITES[pattern.sprite];
  const images = findMirrorImages(sticker, angle);
  const drawSticker = () => drawArt(context, art, sticker.x, sticker.y, STICKER_SIZE, { scaleY: -1, rotation: angle / 2 - Math.PI / 2 });
  for (const image of images) {
    context.globalAlpha = MIRROR_REFLECTANCE ** image.reflections;
    withImage(context, image, drawSticker);
  }
  context.globalAlpha = 1;
  withImage(context, null, drawSticker);
  drawStrokes(context, state, angle);

  // The mirrors: the fixed one along 0°, the moving one with a handle.
  const tip = toStage({ x: MIRROR_LENGTH * Math.cos(angle), y: MIRROR_LENGTH * Math.sin(angle) });
  const handle = protractorSpot(degrees);
  context.strokeStyle = "#e9f3ff";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(HINGE.x + MIRROR_LENGTH, HINGE.y);
  context.lineTo(HINGE.x, HINGE.y);
  context.lineTo(tip.x, tip.y);
  context.stroke();
  context.strokeStyle = "#8fa3c8";
  context.lineWidth = 3;
  context.setLineDash([6, 6]);
  context.beginPath();
  context.moveTo(tip.x, tip.y);
  context.lineTo(handle.x, handle.y);
  context.stroke();
  context.setLineDash([]);
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.arc(handle.x, handle.y, 16, 0, 2 * Math.PI);
  context.fill();
  drawLabel(context, `${degrees}°`, handle.x, handle.y - 30, "day");

  // The order card: the copies wanted, to count.
  drawLabel(context, `Make ${pattern.copies} ${pattern.thing}`, 787, 60, "day");
  const perRow = 6;
  for (let i = 0; i < pattern.copies; i += 1) {
    drawArt(context, art, 670 + (i % perRow) * 46, 110 + Math.floor(i / perRow) * 46, 40);
  }
  drawArt(context, characterPicture("pip", state.done ? "happy" : state.lastProblem ? "oops" : "idle"), 860, 330, 110);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(CLEAR_BUTTON.x - CLEAR_BUTTON.width / 2, CLEAR_BUTTON.y - CLEAR_BUTTON.height / 2, CLEAR_BUTTON.width, CLEAR_BUTTON.height, 12);
  context.fill();
  context.fillStyle = "#1d2440";
  context.font = "700 15px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("Clear drawing", CLEAR_BUTTON.x, CLEAR_BUTTON.y + 1);
  drawParticles(context, state.fx);
}

export const kaleidoscopeStudio: ArcadeGameDefinition<KaleidoscopeState> = {
  id: "kaleidoscope-studio",
  title: "Kaleidoscope Studio",
  worldId: "optics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the yellow handle (or hold Wider and Narrower, ← →) to turn the mirror. Draw between the mirrors with your finger. Press Ta-da! (Space) when the pattern is right.",
  levels: PATTERNS.map((pattern) => ({ id: pattern.id, title: pattern.title, goal: pattern.goal })),
  actions: [
    { id: "narrower", label: "Narrower", keys: ["ArrowLeft", "ArrowDown"], hold: true, touchButton: true },
    { id: "wider", label: "Wider", keys: ["ArrowRight", "ArrowUp"], hold: true, touchButton: true },
    { id: "clear", label: "Clear drawing", keys: ["c", "C", "Delete"] },
    { id: "tada", label: "Ta-da!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "At what angle must the mirror be for this pattern? Tap that spot on the protractor.",
    start: protractorSpot(90),
    goodWithin: 22,
    answer: (_state, level) => protractorSpot(neededAngle(level)),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createStudio,
  step: stepStudio,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.misses === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ lives: TRIES - state.misses, maxLives: TRIES }),
  draw: drawStudio,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const pattern = patternOf(level);
    const lines = state.strokes.length;
    return `The mirrors are ${angleOf(state)} degrees apart. You can see ${copiesOf(state)} ${pattern.thing}${seamlessOf(state) ? " in a perfect pattern" : ", and the pattern has a seam"}. The order is ${pattern.copies}. Your drawing has ${lines} line${lines === 1 ? "" : "s"}. ${TRIES - state.misses} tries left.`;
  },
  science: {
    idea: "A mirror shows a copy of what's in front of it. With two mirrors, each copy shows up in the other mirror too, so copies make more copies. The smaller the angle between the mirrors, the more copies fit around the circle.",
    formula: "Number of mirror images = 360° ÷ angle − 1 (when 360° ÷ angle is a whole number).  With the real one, that's 360° ÷ angle copies.  Law of reflection: angle in = angle out.",
    explain: (state, level) => {
      const degrees = angleOf(state);
      const formula = calculateImageCountFormula(radians(degrees), 1e-6);
      return [
        { label: "Mirror angle", value: `${degrees}°` },
        { label: "360° ÷ angle", value: `${+(360 / degrees).toFixed(2)}` },
        { label: "Images by the formula", value: formula === null ? "no whole number: the pattern can't close" : `${formula}` },
        { label: "Copies you see (with the real one)", value: `${copiesOf(state)}${seamlessOf(state) ? ", no seam" : ", with a seam"}` },
        { label: "Angle needed for this level", value: `${+neededAngle(level).toFixed(1)}°` },
      ];
    },
    assumptions: `The two mirrors are perfectly flat and as long as needed, and every copy is worked out by reflecting the picture again and again in the two mirrors. Each reflection keeps ${MIRROR_REFLECTANCE * 100} % of the light, so far copies look a little dimmer. In a real kaleidoscope you look through a small hole, so you might see only some of the far copies. The mirror turns in whole degrees, from ${MIN_ANGLE}° to ${MAX_ANGLE}°.`,
  },
};
