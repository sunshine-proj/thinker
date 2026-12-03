import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/arcade/arcadeTypes";
import type { GameDefinition3D, Input3D, PlanPoint, Sound3D } from "../../../game-engine/play3d/types";
import {
  CAPTURE_SPEED,
  GOLF_SURFACES,
  calculateRollDistance,
  isAtRest,
  sampleTerrain,
  stepGolfBall,
  surfaceAt,
  type GolfBall,
  type GolfEvent,
  type Vector,
} from "../../../physics/mechanics/miniGolf";
import { BUMPER, COURSE_BOUNDS, GOLF_HOLES, WOOD, golfHoleOf, strokeLimit } from "./holes";

/**
 * Mini Golf (ROADMAP tasks 236–238): pull back from the ball and let go. All motion comes from
 * `src/physics/mechanics/miniGolf.ts`; this file holds the rules and no graphics.
 */
export const FIXED_STEP = 1 / 60;
export const SUBSTEPS = 8;
export const MAX_SPEED = 4;
/** Putt speed per metre the player pulls back. */
export const SPEED_PER_METRE = 5;
/** A press this close to the ball (m) starts a putt; elsewhere it turns the camera. */
export const GRAB_RADIUS = 0.45;
export const AIM_STEP = Math.PI / 180;
export const SPEED_STEP = 0.05;
export const DEFAULT_SPEED = 1.5;
/** A ball still moving after this long (s) is stopped where it is. */
export const MAX_ROLL_SECONDS = 40;

export interface GolfState {
  readonly phase: "aim" | "rolling" | "sunk";
  readonly ball: GolfBall;
  /** Where the last shot was played from (a ball in the water goes back here). */
  readonly from: Vector;
  readonly angle: number;
  readonly speed: number;
  readonly aiming: boolean;
  /** Which way the camera looks; it stays put while the player drags. */
  readonly viewHeading: number;
  /** Fixed steps since the hole began; moving obstacles follow this clock. */
  readonly ticks: number;
  readonly rollTicks: number;
  readonly strokes: number;
  readonly splashes: number;
  readonly bounces: number;
  readonly lastSpeed: number;
  readonly message: string | null;
  readonly events: readonly Sound3D[];
}

const towardsCup = (level: number, from: Vector) => {
  const { hole } = golfHoleOf(level).course;
  return Math.atan2(hole.y - from.y, hole.x - from.x);
};

export function createGolf(level: number): GolfState {
  const { tee } = golfHoleOf(level);
  const angle = towardsCup(level, tee);
  return { phase: "aim", ball: { ...tee, vx: 0, vy: 0 }, from: tee, angle, speed: DEFAULT_SPEED, aiming: false, viewHeading: angle, ticks: 0, rollTicks: 0, strokes: 0, splashes: 0, bounces: 0, lastSpeed: 0, message: null, events: [] };
}

/** Moves the ball through one fixed step that starts at tick `ticks`. */
export function advanceBall(level: number, ball: GolfBall, ticks: number): { readonly ball: GolfBall; readonly events: readonly GolfEvent[] } {
  const { course } = golfHoleOf(level);
  const h = FIXED_STEP / SUBSTEPS;
  let current = ball;
  const events: GolfEvent[] = [];
  for (let i = 0; i < SUBSTEPS; i += 1) {
    const step = stepGolfBall(course, current, h, ticks * FIXED_STEP + i * h);
    current = step.ball;
    events.push(...step.events);
    if (step.events.includes("holed") || step.events.includes("water")) break;
  }
  return { ball: current, events };
}

export interface ShotResult {
  readonly rest: Vector;
  readonly holed: boolean;
  readonly water: boolean;
  readonly bounces: number;
  readonly ticks: number;
}

/** Plays one shot to its end with the game's own steps (for the guess and tests). */
export function playShot(level: number, from: Vector, angle: number, speed: number, startTicks = 0): ShotResult {
  const { course } = golfHoleOf(level);
  let ball: GolfBall = { x: from.x, y: from.y, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) };
  let bounces = 0;
  let ticks = startTicks;
  while ((ticks - startTicks) * FIXED_STEP < MAX_ROLL_SECONDS) {
    const step = advanceBall(level, ball, ticks);
    ball = step.ball;
    ticks += 1;
    bounces += step.events.filter((event) => event === "wall").length;
    if (step.events.includes("holed")) return { rest: ball, holed: true, water: false, bounces, ticks };
    if (step.events.includes("water")) return { rest: from, holed: false, water: true, bounces, ticks };
    if (isAtRest(course, ball)) break;
  }
  return { rest: { x: ball.x, y: ball.y }, holed: false, water: false, bounces, ticks };
}

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], at: Vector, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect, at: { x: at.x, y: at.y }, vibrate }].slice(-8);
}

const round2 = (value: number) => Math.round(value * 100) / 100;

function strike(state: GolfState, events: readonly Sound3D[]): GolfState {
  return {
    ...state,
    phase: "rolling",
    aiming: false,
    from: { x: state.ball.x, y: state.ball.y },
    ball: { ...state.ball, vx: state.speed * Math.cos(state.angle), vy: state.speed * Math.sin(state.angle) },
    viewHeading: state.angle,
    rollTicks: 0,
    strokes: state.strokes + 1,
    lastSpeed: state.speed,
    message: null,
    events: sound(events, "whoosh", state.ball, 20),
  };
}

function aimStep(state: GolfState, input: Input3D, level: number): GolfState {
  let { angle, speed, aiming, events, viewHeading } = state;
  const turn = (input.pressed.has("right") ? 1 : 0) - (input.pressed.has("left") ? 1 : 0);
  if (turn) {
    angle += turn * AIM_STEP;
    viewHeading = angle;
  }
  if (input.pressed.has("softer")) speed = round2(Math.max(SPEED_STEP, speed - SPEED_STEP));
  if (input.pressed.has("harder")) speed = round2(Math.min(MAX_SPEED, speed + SPEED_STEP));
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed) aiming = true;
  let putt = input.pressed.has("putt");
  if (aiming) {
    const pull = pointer?.ground ? Math.hypot(state.ball.x - pointer.ground.x, state.ball.y - pointer.ground.y) : 0;
    if (pointer?.ground && pull > 0.06) {
      angle = Math.atan2(state.ball.y - pointer.ground.y, state.ball.x - pointer.ground.x);
      speed = round2(Math.min(MAX_SPEED, Math.max(SPEED_STEP, pull * SPEED_PER_METRE)));
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      aiming = false;
      // Letting go back on the ball cancels the putt.
      if (pull > 0.1) putt = true;
    }
  }
  if (turn || speed !== state.speed) events = sound(events, "tap", state.ball);
  const next = { ...state, angle, speed, aiming, events, viewHeading, ticks: state.ticks + 1 };
  if (putt) return strike(next, events);
  // A moving obstacle can knock a resting ball: that starts it rolling without a stroke.
  if (golfHoleOf(level).course.obstacles.length > 0) {
    const touched = advanceBall(level, state.ball, state.ticks);
    if (touched.events.includes("wall")) return { ...next, phase: "rolling", aiming: false, ball: touched.ball, from: { x: state.ball.x, y: state.ball.y }, rollTicks: 0, events: sound(events, "bounce", state.ball, 15) };
  }
  return next;
}

export function stepGolf(state: GolfState, input: Input3D, _dt: number, level: number): GolfState {
  const hole = golfHoleOf(level);
  if (state.phase === "sunk" || (state.phase === "aim" && state.strokes >= strokeLimit(hole))) return state;
  if (state.phase === "aim") return aimStep(state, input, level);

  const step = advanceBall(level, state.ball, state.ticks);
  let events = state.events;
  const bounced = step.events.filter((event) => event === "wall").length;
  const next = { ...state, ball: step.ball, ticks: state.ticks + 1, rollTicks: state.rollTicks + 1, bounces: state.bounces + bounced };
  if (bounced) events = sound(events, "bounce", step.ball, 15);
  if (step.events.includes("holed")) {
    return { ...next, phase: "sunk", events: sound(events, "win", step.ball, 60), message: state.strokes === 1 ? "Hole in one!" : `In the cup in ${state.strokes} strokes!` };
  }
  if (step.events.includes("water")) {
    return { ...next, phase: "aim", ball: { ...state.from, vx: 0, vy: 0 }, splashes: state.splashes + 1, strokes: state.strokes + 1, events: sound(events, "splash", step.ball, 40), message: "Splash! One stroke penalty, and the ball goes back where it was.", viewHeading: towardsCup(level, state.from), angle: towardsCup(level, state.from) };
  }
  if (step.events.includes("lip") && !state.events.some((event) => event.effect === "pop" && event.at && Math.hypot(event.at.x - hole.course.hole.x, event.at.y - hole.course.hole.y) < 0.2)) {
    events = sound(events, "pop", step.ball);
  }
  if (isAtRest(hole.course, step.ball) || next.rollTicks * FIXED_STEP >= MAX_ROLL_SECONDS) {
    const left = Math.hypot(step.ball.x - hole.course.hole.x, step.ball.y - hole.course.hole.y);
    const angle = towardsCup(level, step.ball);
    return { ...next, phase: "aim", ball: { ...step.ball, vx: 0, vy: 0 }, events, angle, viewHeading: angle, message: `Stopped ${left.toFixed(2)} m from the cup.` };
  }
  return { ...next, events };
}

export function golfVerdict(state: GolfState, level: number) {
  const hole = golfHoleOf(level);
  if (state.phase === "sunk") return { status: "won" as const, message: `${state.message ?? "In!"} Par is ${hole.par}: ${scoreName(state.strokes - hole.par)}.` };
  if (state.phase === "aim" && state.strokes >= strokeLimit(hole)) return { status: "lost" as const, message: `That's ${strokeLimit(hole)} strokes. ${state.message ?? ""} Try a different line or speed.`.replace("  ", " ") };
  if (state.phase === "rolling") return { status: "playing" as const, message: "Rolling…" };
  return { status: "playing" as const, message: state.message ?? hole.goal };
}

export function scoreName(overPar: number): string {
  if (overPar === 0) return "level par";
  return `${Math.abs(overPar)} ${overPar < 0 ? "under" : "over"} par`;
}

/** How many metres of the predicted path the aim line shows: it shrinks as the course gets harder. */
export const aimLineLength = (level: number): number => Math.max(0.5, 2.6 - 0.15 * level);

export function aimPath(state: GolfState, level: number): readonly PlanPoint[] {
  if (state.phase !== "aim" || state.strokes >= strokeLimit(golfHoleOf(level))) return [];
  const { course } = golfHoleOf(level);
  const limit = aimLineLength(level);
  const points: PlanPoint[] = [{ x: state.ball.x, y: state.ball.y }];
  let ball: GolfBall = { x: state.ball.x, y: state.ball.y, vx: state.speed * Math.cos(state.angle), vy: state.speed * Math.sin(state.angle) };
  let travelled = 0;
  for (let ticks = state.ticks; ticks < state.ticks + 600 && travelled < limit; ticks += 1) {
    const step = advanceBall(level, ball, ticks);
    travelled += Math.hypot(step.ball.x - ball.x, step.ball.y - ball.y);
    ball = step.ball;
    points.push({ x: ball.x, y: ball.y });
    if (step.events.includes("holed") || step.events.includes("water") || isAtRest(course, ball)) break;
  }
  return points;
}

/** Where a 1.5 m/s putt straight at the flag ends up (for the guess). */
export function guessAnswer(level: number): Vector {
  const { tee } = golfHoleOf(level);
  const shot = playShot(level, tee, towardsCup(level, tee), DEFAULT_SPEED);
  return shot.holed ? golfHoleOf(level).course.hole : shot.rest;
}

const slopeDegrees = (level: number, at: Vector) => {
  const sample = sampleTerrain(golfHoleOf(level).course, at.x, at.y);
  return (Math.atan(Math.hypot(sample.dx, sample.dy)) * 180) / Math.PI;
};

export const miniGolf: GameDefinition3D<GolfState> = {
  id: "mini-golf",
  title: "Mini Golf",
  worldId: "everyday",
  host: "pip",
  music: "sunny",
  howToPlay: "Press on the ball and pull back, like a catapult, then let go. Drag anywhere else to look around. Keys: Left and Right aim, Up and Down change the strength, Space putts.",
  levels: GOLF_HOLES.map((hole) => ({ id: hole.id, title: hole.title, goal: hole.goal })),
  actions: [
    { id: "left", label: "◀ Aim", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "right", label: "Aim ▶", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "softer", label: "− Power", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "harder", label: "+ Power", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "putt", label: "Putt!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createGolf,
  step: stepGolf,
  verdict: golfVerdict,
  stars: (state, level, goodGuess) => {
    const over = state.strokes - golfHoleOf(level).par;
    return Math.min(3, (over < 0 ? 3 : over === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const hole = golfHoleOf(level);
    return {
      goal: { done: state.strokes, total: strokeLimit(hole), label: `Par ${hole.par} · strokes` },
      meter: { label: "Power", value: state.speed / MAX_SPEED, text: state.speed < 1.2 ? "gentle" : state.speed < 2.4 ? "medium" : "strong" },
    };
  },
  describe: (state, level) => {
    const hole = golfHoleOf(level);
    const dx = hole.course.hole.x - state.ball.x;
    const dy = hole.course.hole.y - state.ball.y;
    const off = Math.round((Math.atan2(Math.sin(state.angle - Math.atan2(dy, dx)), Math.cos(state.angle - Math.atan2(dy, dx))) * 180) / Math.PI);
    const surface = GOLF_SURFACES[surfaceAt(hole.course, state.ball.x, state.ball.y)].name.toLowerCase();
    return `The ball is ${Math.hypot(dx, dy).toFixed(1)} metres from the cup, on ${surface}. Aiming ${off === 0 ? "straight at the cup" : `${Math.abs(off)} degrees ${off > 0 ? "right" : "left"} of the cup`}, power ${state.speed.toFixed(2)} metres per second. Stroke ${state.strokes}, par ${hole.par}.`;
  },
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => state.phase === "aim" && Math.hypot(ground.x - state.ball.x, ground.y - state.ball.y) <= GRAB_RADIUS,
  focus: (state, level) => ({
    target: { x: state.ball.x, y: state.ball.y, height: sampleTerrain(golfHoleOf(level).course, state.ball.x, state.ball.y).height },
    heading: state.viewHeading,
    moving: state.phase === "rolling",
  }),
  framing: () => ({ center: { x: (COURSE_BOUNDS.x0 + COURSE_BOUNDS.x1) / 2, y: (COURSE_BOUNDS.y0 + COURSE_BOUNDS.y1) / 2, height: 0 }, radius: 3.4 }),
  guess: {
    prompt: "If you putt straight at the flag at medium power (1.5 m/s), where will the ball stop? Tap that spot.",
    start: (level) => golfHoleOf(level).tee,
    goodWithin: 0.5,
    answer: (_state, level) => guessAnswer(level),
  },
  controlHint: (state, level) => {
    if (level !== 0 || state.strokes > 0 || state.aiming) return null;
    return { text: "Press the ball, drag back, let go!", from: state.ball, to: { x: state.ball.x - 0.8 * Math.cos(state.angle), y: state.ball.y - 0.8 * Math.sin(state.angle) } };
  },
  aimPreview: aimPath,
  hint: (level) => golfHoleOf(level).hint,
  scienceView: (state, level) => {
    const { course } = golfHoleOf(level);
    const surface = GOLF_SURFACES[surfaceAt(course, state.ball.x, state.ball.y)];
    return [
      { label: "Ball speed", value: `${Math.hypot(state.ball.vx, state.ball.vy).toFixed(2)} m/s` },
      { label: "Putt speed", value: `${state.speed.toFixed(2)} m/s` },
      { label: "Surface", value: `${surface.name}, μ = ${surface.rollingResistance}` },
      { label: "Slope here", value: `${slopeDegrees(level, state.ball).toFixed(1)}°` },
      { label: "Height here", value: `${(sampleTerrain(course, state.ball.x, state.ball.y).height * 100).toFixed(1)} cm` },
      { label: "Gravity", value: `${course.gravity.toFixed(2)} m/s²` },
    ];
  },
  worthReplaying: (state) => state.phase === "sunk" && state.strokes === 1,
  replayKey: (state) => state.strokes,
  scorecard: (state, level) => ({ used: state.strokes, par: golfHoleOf(level).par }),
  science: {
    idea: "A rolling ball is slowed by the surface: grass a little, ice hardly at all, sand a lot. Slopes speed it up downhill and slow it uphill. Walls bounce it off at the angle it came in, losing a bit of speed. And the cup only catches a ball that is going slowly enough.",
    formula: "Stopping distance = v² / (2 μ g).  On a slope: a = (5/7) g sin θ.  Bounce: v_along kept, v_into × e.",
    explain: (state, level) => {
      const { course } = golfHoleOf(level);
      const g = course.gravity;
      const speed = state.lastSpeed;
      return [
        { label: "Last putt", value: speed ? `${speed.toFixed(2)} m/s` : "not yet" },
        { label: "Flat grass stopping distance at that speed", value: speed ? `${calculateRollDistance(speed, GOLF_SURFACES.green.rollingResistance, g).toFixed(2)} m (on ice ${calculateRollDistance(speed, GOLF_SURFACES.ice.rollingResistance, g).toFixed(1)} m, in sand ${calculateRollDistance(speed, GOLF_SURFACES.sand.rollingResistance, g).toFixed(2)} m)` : "—" },
        { label: "Rolling resistance μ", value: `grass ${GOLF_SURFACES.green.rollingResistance}, ice ${GOLF_SURFACES.ice.rollingResistance}, sand ${GOLF_SURFACES.sand.rollingResistance}` },
        { label: "Gravity here", value: `${g.toFixed(2)} m/s²` },
        { label: "Wall bounciness e", value: `wood ${WOOD}, red bumpers ${BUMPER}` },
        { label: "Fastest ball the cup catches", value: `${CAPTURE_SPEED} m/s` },
        { label: "Bounces this hole", value: `${state.bounces}` },
      ];
    },
    assumptions: "The ball always rolls without skidding or leaving the ground, spin never curves it, and each surface slows it by a constant amount (real greens vary). Walls and obstacles are far heavier than the ball. The ball and cup are drawn larger than life. The Moon holes keep the same grass; only gravity changes.",
  },
  cosmetics: [
    { id: "classic", group: "Ball colour", title: "Classic white", stars: 0, colour: "#ffffff" },
    { id: "sunset", group: "Ball colour", title: "Sunset orange", stars: 6, colour: "#ff8a3d" },
    { id: "lagoon", group: "Ball colour", title: "Lagoon blue", stars: 15, colour: "#38c6e0" },
    { id: "berry", group: "Ball colour", title: "Berry pink", stars: 27, colour: "#ff5fa2" },
    { id: "gold", group: "Ball colour", title: "Champion gold", stars: 42, colour: "#ffc93c" },
  ],
};
