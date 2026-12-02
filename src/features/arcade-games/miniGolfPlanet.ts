import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { LUNAR_GRAVITY, STANDARD_GRAVITY } from "../../physics/core";
import { CAPTURE_SPEED, GOLF_SURFACES, HOLE_RADIUS, calculateRollDistance, isAtRest, stepGolfBall, surfaceAt, type GolfBall, type GolfCourse, type GolfSlope, type GolfWall, type GolfZone, type Vector } from "../../physics/mechanics";

/**
 * Mini Golf Planet (ROADMAP task 209). Pull back from the ball to putt. The ball rolls on real surfaces
 * (src/physics/mechanics/miniGolf.ts): it slows by μ_r g on grass, glides on ice, dies in sand, speeds up downhill at
 * (5/7) g sin θ, bounces off walls at the angle it came in (flatter on soft wood), and the cup only catches a slow
 * ball. One hole is on the Moon, where the same putt rolls six times as far.
 *
 * World: metres seen from above, x right, y down; 1 m = 100 px.
 */

export const PX_PER_M = 100;
const MAX_SPEED = 4;
/** Putt speed per pixel of pull. */
const SPEED_PER_PX = 0.015;
const SUBSTEPS = 8;
const WOOD = 0.6;
const BUMPER = 0.92;

export const toStage = (p: Vector) => ({ x: p.x * PX_PER_M, y: p.y * PX_PER_M });

const box = (x0: number, y0: number, x1: number, y1: number, restitution = WOOD): GolfWall[] => [
  { a: { x: x0, y: y0 }, b: { x: x1, y: y0 }, restitution },
  { a: { x: x1, y: y0 }, b: { x: x1, y: y1 }, restitution },
  { a: { x: x1, y: y1 }, b: { x: x0, y: y1 }, restitution },
  { a: { x: x0, y: y1 }, b: { x: x0, y: y0 }, restitution },
];
const wall = (x0: number, y0: number, x1: number, y1: number, restitution = WOOD): GolfWall => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, restitution });
const zone = (surface: GolfZone["surface"], x0: number, y0: number, x1: number, y1: number): GolfZone => ({ surface, x0, y0, x1, y1 });
const slope = (x0: number, y0: number, x1: number, y1: number, angle: number, dx: number, dy: number): GolfSlope => ({ x0, y0, x1, y1, angle, downhill: { x: dx, y: dy } });

export interface GolfHole {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly par: number;
  readonly tee: Vector;
  readonly course: GolfCourse;
}

const BORDER = box(0.4, 0.9, 9.2, 4.9);
const course = (hole: Vector, extra: Partial<GolfCourse> = {}): GolfCourse => ({ walls: BORDER, zones: [], slopes: [], hole, gravity: STANDARD_GRAVITY, ...extra, ...(extra.walls ? { walls: [...BORDER, ...extra.walls] } : {}) });

export const GOLF_HOLES: readonly GolfHole[] = Object.freeze([
  { id: "straight-shot", title: "Straight shot", goal: "Pull back from the ball and let go to putt. Not too hard, or it skips over the cup!", par: 2, tee: { x: 1.2, y: 2.9 }, course: course({ x: 7.8, y: 2.9 }) },
  { id: "bank-shot", title: "Bank shot", goal: "A wall is in the way. Bounce the ball off the side wall!", par: 2, tee: { x: 1.2, y: 3.9 }, course: course({ x: 7.8, y: 3.9 }, { walls: [wall(4.6, 2.2, 4.6, 4.9)] }) },
  { id: "ice-rink", title: "Ice rink", goal: "The middle is ice: the ball hardly slows down on it. Putt gently!", par: 2, tee: { x: 1.2, y: 2.9 }, course: course({ x: 7.8, y: 2.9 }, { zones: [zone("ice", 2.5, 0.9, 6.5, 4.9)] }) },
  { id: "sand-trap", title: "Sand trap", goal: "Sand swallows the ball's speed. Go around it, or hit it hard.", par: 3, tee: { x: 1.2, y: 2.9 }, course: course({ x: 8.2, y: 2.9 }, { zones: [zone("sand", 4.2, 1.8, 6.2, 4.0)] }) },
  { id: "hillside", title: "Hillside", goal: "This green slopes downhill towards you. Aim up the hill!", par: 2, tee: { x: 1.2, y: 2.9 }, course: course({ x: 7.8, y: 2.0 }, { slopes: [slope(2.4, 0.9, 7.0, 4.9, 4, 0, 1)] }) },
  { id: "the-bowl", title: "The bowl", goal: "Down into the bowl and up the other side. How hard do you need to putt?", par: 2, tee: { x: 1.2, y: 2.9 }, course: course({ x: 8.2, y: 2.9 }, { slopes: [slope(2.5, 0.9, 4.8, 4.9, 6, 1, 0), slope(4.8, 0.9, 7.1, 4.9, 6, -1, 0)] }) },
  { id: "moon-hole", title: "Moon hole", goal: "Welcome to the Moon! Gravity is six times weaker. How far will a gentle putt go?", par: 2, tee: { x: 1.2, y: 2.9 }, course: course({ x: 7.8, y: 2.9 }, { gravity: LUNAR_GRAVITY }) },
  { id: "water-hazard", title: "Water hazard", goal: "A pond! Fall in and you lose a stroke. Go round, or over the bridge.", par: 3, tee: { x: 1.2, y: 2.9 }, course: course({ x: 8.2, y: 2.9 }, { zones: [zone("water", 3.6, 0.9, 5.6, 2.5), zone("water", 3.6, 3.3, 5.6, 4.9)] }) },
  { id: "pinball-alley", title: "Pinball alley", goal: "Bouncy bumpers keep almost all the speed. Bank your way in!", par: 3, tee: { x: 1.2, y: 1.6 }, course: course({ x: 7.4, y: 4.0 }, { walls: [wall(3.0, 0.9, 3.0, 3.4, BUMPER), wall(6.0, 2.4, 6.0, 4.9, BUMPER), wall(4.4, 2.6, 5.2, 2.6, BUMPER)] }) },
  { id: "grand-tour", title: "Grand tour", goal: "Ice, a hill, sand and a wall. Show what you've learned!", par: 3, tee: { x: 1.2, y: 4.2 }, course: course({ x: 8.2, y: 1.6 }, { walls: [wall(5.4, 0.9, 5.4, 3.0)], zones: [zone("ice", 1.8, 3.4, 5.0, 4.9), zone("sand", 6.4, 2.6, 7.4, 3.6)], slopes: [slope(5.4, 0.9, 9.2, 4.9, 3, 0, 1)] }) },
]);

export const golfHoleOf = (level: number): GolfHole => GOLF_HOLES[Math.min(GOLF_HOLES.length - 1, Math.max(0, level))] as GolfHole;
export const strokeLimit = (hole: GolfHole) => hole.par + 4;

export interface ShotResult {
  readonly rest: Vector;
  readonly holed: boolean;
  readonly water: boolean;
  readonly bounces: number;
}

/** Plays one shot to the end with the game's own steps (for the guess, hints and tests). */
export function playShot(level: number, from: Vector, angle: number, speed: number, maxSeconds = 40): ShotResult {
  const hole = golfHoleOf(level);
  let ball: GolfBall = { x: from.x, y: from.y, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) };
  let bounces = 0;
  const dt = 1 / 60 / SUBSTEPS;
  for (let i = 0; i < maxSeconds / dt; i += 1) {
    const step = stepGolfBall(hole.course, ball, dt);
    ball = step.ball;
    bounces += step.events.filter((e) => e === "wall").length;
    if (step.events.includes("holed")) return { rest: ball, holed: true, water: false, bounces };
    if (step.events.includes("water")) return { rest: from, holed: false, water: true, bounces };
    if (isAtRest(hole.course, ball)) break;
  }
  return { rest: { x: ball.x, y: ball.y }, holed: false, water: false, bounces };
}

export interface GolfState {
  readonly phase: "aim" | "rolling" | "sunk";
  readonly ball: GolfBall;
  /** Where the last shot was played from (a ball in the water goes back here). */
  readonly from: Vector;
  readonly angle: number;
  readonly speed: number;
  readonly aiming: boolean;
  readonly strokes: number;
  readonly splashes: number;
  readonly bounces: number;
  readonly lastSpeed: number;
  readonly message: string | null;
  readonly trail: readonly Vector[];
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createGolf(level: number): GolfState {
  const hole = golfHoleOf(level);
  const angle = Math.atan2(hole.course.hole.y - hole.tee.y, hole.course.hole.x - hole.tee.x);
  return { phase: "aim", ball: { ...hole.tee, vx: 0, vy: 0 }, from: hole.tee, angle, speed: 1.5, aiming: false, strokes: 0, splashes: 0, bounces: 0, lastSpeed: 0, message: null, trail: [], fx: [], emissions: 0, events: [] };
}

function addEvent(events: GolfState["events"], effect: SoundEffect): GolfState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const AIM_STEP = Math.PI / 180;
const SPEED_STEP = 0.05;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function stepGolf(state: GolfState, input: ArcadeInput, dt: number, level: number): GolfState {
  const hole = golfHoleOf(level);
  let next: GolfState = { ...state, fx: stepParticles(state.fx, dt, 0, 2) };
  if (next.phase === "sunk" || (next.phase === "aim" && next.strokes >= strokeLimit(hole))) return next;

  if (next.phase === "aim") {
    let { angle, speed, aiming, events } = next;
    if (input.pressed.has("left")) angle -= AIM_STEP;
    if (input.pressed.has("right")) angle += AIM_STEP;
    if (input.pressed.has("softer")) speed = round2(Math.max(SPEED_STEP, speed - SPEED_STEP));
    if (input.pressed.has("harder")) speed = round2(Math.min(MAX_SPEED, speed + SPEED_STEP));
    const pointer = input.pointer;
    const ballPx = toStage(next.ball);
    if (input.pressed.has(POINTER_DOWN) && pointer && Math.hypot(pointer.x - ballPx.x, pointer.y - ballPx.y) < 70) aiming = true;
    let putt = input.pressed.has("putt");
    if (aiming && pointer) {
      const dx = ballPx.x - pointer.x;
      const dy = ballPx.y - pointer.y;
      const pull = Math.hypot(dx, dy);
      if (pull > 8) {
        angle = Math.atan2(dy, dx);
        speed = round2(Math.min(MAX_SPEED, pull * SPEED_PER_PX));
      }
      if (input.pressed.has(POINTER_UP) || !pointer.down) {
        aiming = false;
        if (pull > 12) putt = true;
      }
    }
    if (angle !== next.angle || speed !== next.speed) events = addEvent(events, "tap");
    next = { ...next, angle, speed, aiming, events };
    if (putt) {
      return { ...next, aiming: false, phase: "rolling", from: { x: next.ball.x, y: next.ball.y }, ball: { ...next.ball, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) }, strokes: next.strokes + 1, lastSpeed: speed, trail: [], message: null, events: addEvent(events, "whoosh") };
    }
    return next;
  }

  // Rolling.
  let { ball, events, fx, emissions, bounces, splashes, strokes, trail } = next;
  const h = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i += 1) {
    const step = stepGolfBall(hole.course, ball, h);
    ball = step.ball;
    if (step.events.includes("wall")) {
      bounces += 1;
      events = addEvent(events, "bounce");
    }
    if (step.events.includes("holed")) {
      emissions += 1;
      const p = toStage(ball);
      fx = emitParticles(fx, { x: p.x, y: p.y, count: 26, speed: 220, spread: Math.PI * 2, life: 1.2, size: 8, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
      return { ...next, ball, phase: "sunk", bounces, events: addEvent(events, "win"), fx, emissions, trail, message: strokes === 1 ? "Hole in one!" : `In the cup in ${strokes} strokes!` };
    }
    if (step.events.includes("lip")) events = addEvent(events, "pop");
    if (step.events.includes("water")) {
      emissions += 1;
      const p = toStage(ball);
      fx = emitParticles(fx, { x: p.x, y: p.y, count: 16, speed: 140, spread: Math.PI * 2, life: 0.8, size: 5, colours: ["#5ab4ff", "#bfe9ff"], shape: "bubble" }, createRandom(emissions * 31 + level));
      return { ...next, phase: "aim", ball: { ...next.from, vx: 0, vy: 0 }, splashes: splashes + 1, strokes: strokes + 1, bounces, events: addEvent(events, "splash"), fx, emissions, trail: [], message: "Splash! One stroke penalty, and the ball goes back where it was." };
    }
    if (isAtRest(hole.course, ball)) {
      const left = Math.hypot(ball.x - hole.course.hole.x, ball.y - hole.course.hole.y);
      return { ...next, phase: "aim", ball: { ...ball, vx: 0, vy: 0 }, bounces, events, fx, emissions, trail, message: `Stopped ${left.toFixed(2)} m from the cup.`, angle: Math.atan2(hole.course.hole.y - ball.y, hole.course.hole.x - ball.x) };
    }
  }
  trail = [...trail, { x: ball.x, y: ball.y }].slice(-240);
  return { ...next, ball, bounces, events, fx, emissions, trail };
}

function verdict(state: GolfState, level: number) {
  const hole = golfHoleOf(level);
  if (state.phase === "sunk") return { status: "won" as const, message: `${state.message ?? "In!"} Par is ${hole.par}.` };
  if (state.phase === "aim" && state.strokes >= strokeLimit(hole)) return { status: "lost" as const, message: `That's ${strokeLimit(hole)} strokes. ${state.message ?? ""} Try a different line or speed.`.trim() };
  if (state.phase === "rolling") return { status: "playing" as const, message: "Rolling…" };
  return { status: "playing" as const, message: state.message ?? hole.goal };
}

// ---------- drawing ----------

const SURFACE_COLOURS = Object.freeze({ green: "#4fb35f", ice: "#d8f1ff", sand: "#f0d58c", water: "#3f8fd8" });

function drawGolf(context: CanvasRenderingContext2D, state: GolfState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const hole = golfHoleOf(level);
  const moon = hole.course.gravity < 5;
  drawBackdrop(context, moon ? "space" : "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: moon });
  // Green, zones and slopes.
  context.fillStyle = moon ? "#9aa3b5" : SURFACE_COLOURS.green;
  context.fillRect(0.4 * PX_PER_M, 0.9 * PX_PER_M, 8.8 * PX_PER_M, 4.0 * PX_PER_M);
  for (const z of hole.course.zones) {
    context.fillStyle = SURFACE_COLOURS[z.surface];
    context.fillRect(z.x0 * PX_PER_M, z.y0 * PX_PER_M, (z.x1 - z.x0) * PX_PER_M, (z.y1 - z.y0) * PX_PER_M);
    drawLabel(context, GOLF_SURFACES[z.surface].name, ((z.x0 + z.x1) / 2) * PX_PER_M, ((z.y0 + z.y1) / 2) * PX_PER_M, "day");
  }
  for (const s of hole.course.slopes) {
    const cx = ((s.x0 + s.x1) / 2) * PX_PER_M;
    const cy = ((s.y0 + s.y1) / 2) * PX_PER_M;
    context.fillStyle = "rgb(29 36 64 / 10%)";
    context.fillRect(s.x0 * PX_PER_M, s.y0 * PX_PER_M, (s.x1 - s.x0) * PX_PER_M, (s.y1 - s.y0) * PX_PER_M);
    const len = Math.hypot(s.downhill.x, s.downhill.y);
    const ux = s.downhill.x / len;
    const uy = s.downhill.y / len;
    context.strokeStyle = "rgb(255 255 255 / 75%)";
    context.lineWidth = 4;
    for (const offset of [-1, 0, 1]) {
      const ox = cx - uy * offset * 80;
      const oy = cy + ux * offset * 80;
      context.beginPath();
      context.moveTo(ox - ux * 30, oy - uy * 30);
      context.lineTo(ox + ux * 30, oy + uy * 30);
      context.lineTo(ox + ux * 18 - uy * 10, oy + uy * 18 + ux * 10);
      context.moveTo(ox + ux * 30, oy + uy * 30);
      context.lineTo(ox + ux * 18 + uy * 10, oy + uy * 18 - ux * 10);
      context.stroke();
    }
    drawLabel(context, `downhill ${s.angle}°`, cx, cy + 50, "day");
  }
  // Walls.
  for (const w of hole.course.walls) {
    context.strokeStyle = w.restitution > 0.8 ? "#ff6b5a" : "#8b5a2b";
    context.lineWidth = 10;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(w.a.x * PX_PER_M, w.a.y * PX_PER_M);
    context.lineTo(w.b.x * PX_PER_M, w.b.y * PX_PER_M);
    context.stroke();
  }
  // Cup and flag.
  const cup = toStage(hole.course.hole);
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(cup.x, cup.y, Math.max(9, HOLE_RADIUS * PX_PER_M * 1.6), 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#ffffff";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(cup.x, cup.y);
  context.lineTo(cup.x, cup.y - 46);
  context.stroke();
  context.fillStyle = "#ff4d4d";
  context.beginPath();
  context.moveTo(cup.x, cup.y - 46);
  context.lineTo(cup.x + 24, cup.y - 39);
  context.lineTo(cup.x, cup.y - 32);
  context.fill();
  // Trail and ball.
  context.fillStyle = "rgb(255 255 255 / 50%)";
  state.trail.forEach((p, i) => {
    if (i % 3) return;
    const s = toStage(p);
    context.beginPath();
    context.arc(s.x, s.y, 2, 0, 2 * Math.PI);
    context.fill();
  });
  const ball = toStage(state.ball);
  if (state.phase === "aim") {
    // Aim arrow: direction and strength (no path preview: predicting it is the game).
    const length = 30 + state.speed * 40;
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 4;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.moveTo(ball.x, ball.y);
    context.lineTo(ball.x + Math.cos(state.angle) * length, ball.y + Math.sin(state.angle) * length);
    context.stroke();
    context.setLineDash([]);
    drawLabel(context, `${state.speed.toFixed(2)} m/s`, ball.x + Math.cos(state.angle) * (length + 30), ball.y + Math.sin(state.angle) * (length + 30), "day");
  }
  if (state.phase !== "sunk") {
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#1d2440";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(ball.x, ball.y, 7, 0, 2 * Math.PI);
    context.fill();
    context.stroke();
  }
  drawParticles(context, state.fx);
  drawLabel(context, `Stroke ${state.strokes} · par ${hole.par}${moon ? " · Moon gravity 1.62 m/s²" : ""}`, 480, 520, moon ? "space" : "day");
  drawWrappedLabel(context, verdict(state, level).message, 560, 60, moon ? "space" : "day", 64);
  drawArt(context, characterPicture("pip", state.phase === "sunk" ? "happy" : state.splashes ? "oops" : "idle"), 60, 480, 70);
}

/** Where a 1.5 m/s putt straight at the flag ends up (for the guess). */
export function guessAnswer(level: number): Vector {
  const hole = golfHoleOf(level);
  const angle = Math.atan2(hole.course.hole.y - hole.tee.y, hole.course.hole.x - hole.tee.x);
  return toStage(playShot(level, hole.tee, angle, 1.5).rest);
}

export const miniGolfPlanet: ArcadeGameDefinition<GolfState> = {
  id: "mini-golf-planet",
  title: "Mini Golf Planet",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Press on the ball and pull back, like a catapult: the further you pull, the harder the putt. Let go to putt. Keys: Left and Right aim, Up and Down change the strength, Space putts.",
  levels: GOLF_HOLES.map((hole) => ({ id: hole.id, title: hole.title, goal: hole.goal })),
  actions: [
    { id: "left", label: "Aim left", keys: ["ArrowLeft", "a", "A"] },
    { id: "right", label: "Aim right", keys: ["ArrowRight", "d", "D"] },
    { id: "harder", label: "Harder", keys: ["ArrowUp", "w", "W"] },
    { id: "softer", label: "Softer", keys: ["ArrowDown", "s", "S"] },
    { id: "putt", label: "Putt!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "If you putted at 1.5 m/s straight at the flag, where would the ball stop? Tap that spot.",
    start: { x: 480, y: 290 },
    goodWithin: 50,
    answer: (_state, level) => guessAnswer(level),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createGolf,
  step: stepGolf,
  verdict,
  stars: (state, level, goodGuess) => Math.min(3, (state.strokes <= golfHoleOf(level).par ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => ({ lives: Math.max(0, strokeLimit(golfHoleOf(level)) - state.strokes), maxLives: strokeLimit(golfHoleOf(level)), meter: { label: "Putt", value: state.speed / MAX_SPEED, text: `${state.speed.toFixed(2)} m/s` } }),
  draw: drawGolf,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const hole = golfHoleOf(level);
    const dx = hole.course.hole.x - state.ball.x;
    const dy = hole.course.hole.y - state.ball.y;
    return `The ball is ${Math.hypot(dx, dy).toFixed(1)} metres from the cup, on ${GOLF_SURFACES[surfaceAt(hole.course, state.ball.x, state.ball.y)].name.toLowerCase()}. Aiming ${Math.round((state.angle * 180) / Math.PI)} degrees at ${state.speed.toFixed(2)} metres per second. Stroke ${state.strokes}, par ${hole.par}.`;
  },
  science: {
    idea: "A rolling ball is slowed by the surface: grass a little, ice hardly at all, sand a lot. Slopes speed it up downhill. Walls bounce it off at the same angle it came in, but a soft wall steals some speed. And the cup only catches a ball that's going slowly enough.",
    formula: "Stopping distance = v² / (2 μ g).  Downhill: a = (5/7) g sin θ.  Bounce: v_along kept, v_into × e.",
    explain: (state, level) => {
      const hole = golfHoleOf(level);
      const g = hole.course.gravity;
      return [
        { label: "Last putt", value: state.lastSpeed ? `${state.lastSpeed.toFixed(2)} m/s` : "not yet" },
        { label: "Flat green stopping distance at that speed", value: state.lastSpeed ? `${calculateRollDistance(state.lastSpeed, GOLF_SURFACES.green.rollingResistance, g).toFixed(2)} m (on ice ${calculateRollDistance(state.lastSpeed, GOLF_SURFACES.ice.rollingResistance, g).toFixed(1)} m, in sand ${calculateRollDistance(state.lastSpeed, GOLF_SURFACES.sand.rollingResistance, g).toFixed(2)} m)` : "—" },
        { label: "Rolling resistance μ", value: `green ${GOLF_SURFACES.green.rollingResistance}, ice ${GOLF_SURFACES.ice.rollingResistance}, sand ${GOLF_SURFACES.sand.rollingResistance}` },
        { label: "Gravity here", value: `${g.toFixed(2)} m/s²` },
        { label: "Wall bounciness e", value: `wood ${WOOD}, red bumpers ${BUMPER}` },
        { label: "Fastest ball the cup catches", value: `${CAPTURE_SPEED} m/s` },
        { label: "Bounces this hole", value: `${state.bounces}` },
      ];
    },
    assumptions: "The ball always rolls without skidding, spin never curves it, and the surfaces slow it by a constant amount (real greens vary). The ball is drawn larger than life (a real one is 4.3 cm across); 1 m is 100 px. The Moon hole keeps the same grass, only gravity changes.",
  },
};
