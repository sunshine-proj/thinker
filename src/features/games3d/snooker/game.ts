import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/play3d/arcadeTypes";
import { NEW_SEARCH, SKILLS, advanceSearch, aimWithError, considered, searchDone, type Search } from "../../../game-engine/play3d/duel/opponent";
import { isComputer, sideName, turnText } from "../../../game-engine/play3d/duel/turns";
import { POINTER_TAP, type GameDefinition3D, type Input3D, type MatchSetup, type PlanPoint, type Sound3D } from "../../../game-engine/play3d/types";
import {
  BALL_RADIUS,
  BALL_RESTITUTION,
  CUSHION_RESTITUTION,
  HALF_LENGTH,
  HALF_WIDTH,
  MAX_CUE_SPEED,
  MAX_TIP_OFFSET,
  POCKETS,
  ROLLING_FRICTION,
  SLIDING_FRICTION,
  isMoving,
  restingBall,
  stepTable,
  strikeBall,
  type Ball,
  type TableEvent,
} from "../../../physics/mechanics/billiards";
import { SNOOKER_LEVELS, levelBalls, snookerLevelOf, targetBalls } from "./levels";
import { BAULK_X, CUE, ballName, ballValue, ballsOn, describeOn, frameBalls, judgeShot, makeOffenderPlay, newFrame, placeInD, shotFacts, type Frame } from "./rules";

/**
 * Snooker (ROADMAP tasks 245–248): drag back from the cue ball to aim and strike, or tap where to aim; choose where
 * the tip meets the ball. All motion comes from `src/physics/mechanics/billiards.ts`; the rules are in rules.ts.
 */
export const FIXED_STEP = 1 / 60;
export const FINE_AIM = Math.PI / 720;
export const COARSE_AIM = Math.PI / 36;
export const SPEED_STEP = 0.05;
export const TIP_STEP = 0.1;
export const DEFAULT_SPEED = 1.5;
/** Cue speed per metre of pull. */
export const SPEED_PER_METRE = 10;
export const GRAB_RADIUS = 0.17;
const PLACE_STEP = 0.025;
/** A shot is stopped if the balls somehow keep moving this long, s. */
const MAX_SHOT_SECONDS = 40;
export const MATCH_ARENAS = ["Short frame: 6 reds", "Full frame: 15 reds"] as const;

export interface Candidate {
  readonly angle: number;
  readonly speed: number;
  /** Where in the D to place a ball in hand. */
  readonly at: PlanPoint | null;
}

export interface Computer {
  readonly candidates: readonly Candidate[];
  readonly search: Search;
  readonly wait: number;
}

export interface SnookerState {
  readonly match: MatchSetup | null;
  readonly frame: Frame | null;
  readonly balls: readonly Ball[];
  readonly phase: "place" | "aim" | "rolling" | "done";
  readonly angle: number;
  readonly speed: number;
  readonly tipX: number;
  readonly tipY: number;
  readonly aiming: boolean;
  readonly viewHeading: number;
  /** Shots struck so far. */
  readonly shots: number;
  readonly rollTicks: number;
  /** What has happened in the current shot. */
  readonly history: readonly TableEvent[];
  /** Positions before the current shot, to restore after a failed trick. */
  readonly before: readonly Ball[];
  readonly won: boolean;
  readonly message: string;
  readonly computer: Computer | null;
  readonly events: readonly Sound3D[];
}

export const cueBall = (balls: readonly Ball[]): Ball => balls.find((ball) => ball.id === CUE)!;

const towards = (from: Ball, to: PlanPoint) => Math.atan2(to.y - from.y, to.x - from.x);

/** The direction a fresh shot points: at the nearest ball that matters. */
export function defaultAim(balls: readonly Ball[], targets: readonly number[]): number {
  const cue = cueBall(balls);
  const list = balls.filter((ball) => !ball.potted && targets.includes(ball.id));
  const nearest = list.sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0];
  return nearest ? towards(cue, nearest) : 0;
}

const targetsOf = (state: Pick<SnookerState, "frame" | "balls">, level: number): readonly number[] => (state.frame ? ballsOn(state.frame.on, state.balls) : targetBalls(snookerLevelOf(level)));

export function createSnooker(level: number, match?: MatchSetup): SnookerState {
  const frame = match ? newFrame(0) : null;
  const balls = match ? frameBalls(match.arena === 1 ? 15 : 6) : levelBalls(level);
  const angle = match ? 0.16 : defaultAim(balls, targetBalls(snookerLevelOf(level)));
  return {
    match: match ?? null,
    frame,
    balls,
    phase: match ? "place" : "aim",
    angle,
    speed: match ? 3 : DEFAULT_SPEED,
    tipX: 0,
    tipY: 0,
    aiming: false,
    viewHeading: angle,
    shots: 0,
    rollTicks: 0,
    history: [],
    before: balls,
    won: false,
    message: match ? "Break off: move the cue ball in the D, then press Space or Done." : snookerLevelOf(level).goal,
    computer: null,
    events: [],
  };
}

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], at: PlanPoint, gain: number, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect, at: { x: at.x, y: at.y }, gain: Math.min(1, Math.max(0.1, gain)), vibrate }].slice(-12);
}

const withCue = (balls: readonly Ball[], cue: Ball) => balls.map((ball) => (ball.id === CUE ? cue : ball));

export function strike(state: SnookerState, angle: number, speed: number): SnookerState {
  const cue = cueBall(state.balls);
  return {
    ...state,
    phase: "rolling",
    aiming: false,
    angle,
    speed,
    viewHeading: angle,
    shots: state.shots + 1,
    rollTicks: 0,
    history: [],
    before: state.balls,
    balls: withCue(state.balls, strikeBall(cue, angle, speed, state.tipX, state.tipY)),
    computer: null,
    message: "",
    events: sound(state.events, "tap", cue, 0.3 + speed / MAX_CUE_SPEED, 15),
  };
}

/** A place to put the cue ball that no other ball occupies. */
function freeInD(balls: readonly Ball[], wanted: PlanPoint): PlanPoint {
  for (let i = 0; i < 40; i += 1) {
    const spot = placeInD(balls, wanted.x - (i % 4) * 0.03, wanted.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.03);
    if (spot) return spot;
  }
  return { x: BAULK_X, y: 0.15 };
}

const putCue = (balls: readonly Ball[], at: PlanPoint) => withCue(balls, restingBall(CUE, at.x, at.y));

// ---------- the computer ----------

const clearPath = (balls: readonly Ball[], from: PlanPoint, to: PlanPoint, ignore: readonly number[]) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return balls.every((ball) => {
    if (ball.potted || ignore.includes(ball.id)) return true;
    const t = Math.max(0, Math.min(length, ((ball.x - from.x) * dx + (ball.y - from.y) * dy) / length));
    return Math.hypot(ball.x - from.x - (dx * t) / length, ball.y - from.y - (dy * t) / length) >= 2 * BALL_RADIUS - 0.001;
  });
};

/** Shots worth trying: every ball on towards every pocket it could reach, and soft contacts to stay safe. */
export function candidateShots(balls: readonly Ball[], frame: Frame): readonly Candidate[] {
  const places: (PlanPoint | null)[] = frame.ballInHand ? [-0.2, -0.07, 0.07, 0.2].map((y) => freeInD(balls, { x: BAULK_X - 0.08, y })) : [null];
  const on = ballsOn(frame.on, balls);
  const pots: (Candidate & { cut: number })[] = [];
  const safe: Candidate[] = [];
  for (const at of places) {
    const table = at ? putCue(balls, at) : balls;
    const cue = cueBall(table);
    for (const id of on) {
      const ball = table.find((candidate) => candidate.id === id)!;
      if (clearPath(table, cue, ball, [CUE, id])) safe.push({ angle: towards(cue, ball), speed: 1.4, at });
      safe.push({ angle: towards(cue, ball) + (1.4 * BALL_RADIUS) / Math.max(0.2, Math.hypot(ball.x - cue.x, ball.y - cue.y)), speed: 2.2, at });
      for (const pocket of POCKETS) {
        const away = Math.hypot(pocket.x - ball.x, pocket.y - ball.y);
        const ghost = { x: ball.x - ((pocket.x - ball.x) / away) * 2 * BALL_RADIUS, y: ball.y - ((pocket.y - ball.y) / away) * 2 * BALL_RADIUS };
        const reach = Math.hypot(ghost.x - cue.x, ghost.y - cue.y);
        const cut = Math.acos(Math.max(-1, Math.min(1, ((ghost.x - cue.x) * (pocket.x - ball.x) + (ghost.y - cue.y) * (pocket.y - ball.y)) / (reach * away || 1))));
        if (cut > 1.15 || !clearPath(table, cue, ghost, [CUE, id]) || !clearPath(table, ball, pocket, [CUE, id])) continue;
        const speed = Math.min(MAX_CUE_SPEED, 0.8 + (0.55 * (reach + away)) / Math.max(0.35, Math.cos(cut)));
        pots.push({ angle: towards(cue, ghost), speed, at, cut: cut + reach * 0.15 + away * 0.15 });
      }
    }
  }
  // Easiest pots first, then a few safety shots, then something in any direction in case everything is blocked.
  pots.sort((a, b) => a.cut - b.cut);
  const around = Array.from({ length: 12 }, (_, i) => ({ angle: (i * Math.PI) / 6, speed: 2.5, at: places[0]! }));
  return [...pots.slice(0, 36).map(({ angle, speed, at }) => ({ angle, speed, at })), ...safe.slice(0, 16), ...around];
}

/** Plays a shot to its end with the game's own steps. */
export function playOut(balls: readonly Ball[]): { readonly balls: readonly Ball[]; readonly history: readonly TableEvent[] } {
  let current = balls;
  const history: TableEvent[] = [];
  for (let tick = 0; tick < MAX_SHOT_SECONDS / FIXED_STEP && current.some(isMoving); tick += 1) {
    const step = stepTable(current, FIXED_STEP);
    current = step.balls;
    history.push(...step.events);
  }
  return { balls: current, history };
}

function scoreCandidate(state: SnookerState, candidate: Candidate): number {
  const frame = state.frame!;
  const table = candidate.at ? putCue(state.balls, candidate.at) : state.balls;
  const struck = withCue(table, strikeBall(cueBall(table), candidate.angle, candidate.speed));
  const end = playOut(struck);
  const result = judgeShot(frame, end.balls, shotFacts(end.history));
  if (result.foul) return -100 - (result.frame.scores[1 - frame.turn]! - frame.scores[1 - frame.turn]!);
  if (result.points > 0) return 100 + result.points * 5;
  // A safe shot is better the further it leaves the other player from the nearest ball on.
  const cue = cueBall(result.balls);
  const nearest = Math.min(...ballsOn(result.frame.on, result.balls).map((id) => Math.hypot(result.balls.find((b) => b.id === id)!.x - cue.x, result.balls.find((b) => b.id === id)!.y - cue.y)), 4);
  return nearest * 2;
}

function computerStep(state: SnookerState, dt: number): SnookerState {
  const frame = state.frame!;
  const skill = state.match!.skill;
  const computer = state.computer ?? { candidates: candidateShots(state.balls, frame), search: NEW_SEARCH, wait: 0 };
  const indices = considered(computer.candidates.length, skill);
  const search = advanceSearch(computer.search, indices, (i) => scoreCandidate(state, computer.candidates[i]!), 1);
  const wait = computer.wait + dt;
  if (!searchDone(search, indices) || wait < SKILLS[skill].thinkSeconds) {
    const preview = computer.candidates[search.best] ?? computer.candidates[0]!;
    return { ...state, angle: preview.angle, viewHeading: preview.angle, computer: { ...computer, search, wait }, message: "The computer is looking at the table…" };
  }
  const chosen = computer.candidates[search.best]!;
  const table = chosen.at ? putCue(state.balls, chosen.at) : state.balls;
  const aim = aimWithError(chosen.angle, chosen.speed, skill, frame.visit * 131 + state.shots * 17 + 3);
  return strike({ ...state, balls: table, tipX: 0, tipY: 0, frame: { ...frame, ballInHand: false, mayReplay: false } }, aim.angle, Math.min(MAX_CUE_SPEED, Math.max(0.3, aim.power)));
}

// ---------- the player ----------

function adjustTip(state: SnookerState, input: Input3D): { readonly tipX: number; readonly tipY: number } {
  let { tipX, tipY } = state;
  if (input.pressed.has("tip-up")) tipY += TIP_STEP;
  if (input.pressed.has("tip-down")) tipY -= TIP_STEP;
  if (input.pressed.has("tip-right")) tipX += TIP_STEP;
  if (input.pressed.has("tip-left")) tipX -= TIP_STEP;
  if (input.pressed.has("tip-center")) return { tipX: 0, tipY: 0 };
  if (Math.hypot(tipX, tipY) > MAX_TIP_OFFSET + 1e-9) return { tipX: state.tipX, tipY: state.tipY };
  return { tipX: Math.round(tipX * 10) / 10, tipY: Math.round(tipY * 10) / 10 };
}

function placeStep(state: SnookerState, input: Input3D, level: number): SnookerState {
  let cue = cueBall(state.balls);
  const dx = (input.pressed.has("harder") ? 1 : 0) - (input.pressed.has("softer") ? 1 : 0);
  const dy = (input.pressed.has("right") ? 1 : 0) - (input.pressed.has("left") ? 1 : 0);
  const pointer = input.pointer;
  let wanted: PlanPoint | null = dx || dy ? { x: cue.x + dx * PLACE_STEP, y: cue.y + dy * PLACE_STEP } : null;
  if (pointer?.ground && ((pointer.claimed && pointer.down) || input.pressed.has(POINTER_TAP))) wanted = pointer.ground;
  if (wanted) {
    const spot = placeInD(state.balls, wanted.x, wanted.y);
    if (spot) cue = restingBall(CUE, spot.x, spot.y);
  }
  const balls = withCue(state.balls, cue);
  if (input.pressed.has("strike")) {
    const angle = defaultAim(balls, targetsOf({ frame: state.frame, balls }, level));
    return { ...state, balls, phase: "aim", angle, viewHeading: angle, frame: { ...state.frame!, ballInHand: false }, message: `Aim: you are on ${describeOn(state.frame!)}.` };
  }
  return { ...state, balls };
}

function aimStep(state: SnookerState, input: Input3D): SnookerState {
  let { angle, speed, aiming, viewHeading, frame, events } = state;
  const turn = ((input.pressed.has("right") ? 1 : 0) - (input.pressed.has("left") ? 1 : 0)) * FINE_AIM + ((input.pressed.has("swing-right") ? 1 : 0) - (input.pressed.has("swing-left") ? 1 : 0)) * COARSE_AIM;
  if (turn) {
    angle += turn;
    viewHeading = angle;
  }
  if (input.pressed.has("softer")) speed = Math.max(SPEED_STEP, Math.round((speed - SPEED_STEP) * 100) / 100);
  if (input.pressed.has("harder")) speed = Math.min(MAX_CUE_SPEED, Math.round((speed + SPEED_STEP) * 100) / 100);
  const tip = adjustTip(state, input);
  const cue = cueBall(state.balls);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_TAP) && pointer?.ground) {
    angle = towards(cue, pointer.ground);
    viewHeading = angle;
  }
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed) aiming = true;
  let go = input.pressed.has("strike");
  if (aiming) {
    const pull = pointer?.ground ? Math.hypot(cue.x - pointer.ground.x, cue.y - pointer.ground.y) : 0;
    if (pointer?.ground && pull > 0.04) {
      angle = Math.atan2(cue.y - pointer.ground.y, cue.x - pointer.ground.x);
      speed = Math.round(Math.min(MAX_CUE_SPEED, Math.max(SPEED_STEP, pull * SPEED_PER_METRE)) * 100) / 100;
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      aiming = false;
      if (pull > 0.06) go = true;
    }
  }
  const next: SnookerState = { ...state, ...tip, angle, speed, aiming, viewHeading, frame, events };
  if (input.pressed.has("play-again") && frame?.mayReplay) {
    frame = makeOffenderPlay(frame);
    return { ...next, frame, aiming: false, message: frame.message, phase: frame.ballInHand ? "place" : "aim" };
  }
  if (go) return strike({ ...next, frame: frame ? { ...frame, mayReplay: false } : null }, angle, speed);
  return next;
}

/** What a finished shot means in a practice or trick level. */
function judgeLevel(state: SnookerState, balls: readonly Ball[], history: readonly TableEvent[], level: number): SnookerState {
  const spec = snookerLevelOf(level);
  const facts = shotFacts(history);
  const cueIn = facts.potted.includes(CUE);
  let cushions = 0;
  for (const event of history) {
    if (event.kind === "ball" && (event.a === CUE || event.b === CUE)) break;
    if (event.kind === "cushion" && event.a === CUE) cushions += 1;
  }
  const down = spec.pot.filter((id) => balls.find((ball) => ball.id === id)!.potted);
  const cue = cueBall(balls);
  const parked = spec.park ? balls.find((ball) => ball.id === spec.park!.ball)! : null;
  const onSpot = !spec.park || (!parked!.potted && Math.hypot(parked!.x - spec.park.x, parked!.y - spec.park.y) <= spec.park.radius);
  const finishes = down.length === spec.pot.length && onSpot;
  let problem: string | null = null;
  if (cueIn) problem = "The cue ball went in.";
  else if (spec.cueOffCushions && facts.potted.length > 0 && history.some((event) => event.kind === "cushion" && event.a === CUE)) problem = "The cue ball touched a cushion.";
  else if (facts.potted.length > 0 && spec.cushionsFirst && cushions < spec.cushionsFirst) problem = `The cue ball must touch ${spec.cushionsFirst} cushion${spec.cushionsFirst > 1 ? "s" : ""} first.`;
  else if (spec.together && facts.potted.length > 0 && !finishes) problem = "Both balls must go down in the same shot.";
  else if (spec.park && !onSpot) problem = parked!.potted ? `The ${ballName(spec.park.ball)} went in.` : `The ${ballName(spec.park.ball)} stopped outside the ring: ${parked!.x > spec.park.x ? "too much" : "too little"} momentum.`;
  else if (finishes && spec.leave && Math.hypot(cue.x - spec.leave.x, cue.y - spec.leave.y) > spec.leave.radius) problem = "Potted, but the cue ball missed the ring.";
  const failed = problem !== null;
  // A failed trick puts the balls back as they were before the shot.
  const table = failed || (spec.leave !== undefined && !finishes) || (spec.together === true && !finishes) || (spec.park !== undefined && !finishes) ? state.before : balls;
  const won = !failed && finishes;
  const outOfShots = !won && state.shots >= spec.shots;
  const angle = defaultAim(table, targetBalls(spec).filter((id) => !table.find((ball) => ball.id === id)!.potted));
  return {
    ...state,
    balls: table,
    phase: won || outOfShots ? "done" : "aim",
    won,
    angle,
    viewHeading: angle,
    message: won ? `Done in ${state.shots} shot${state.shots === 1 ? "" : "s"}!` : (problem ?? (down.length > 0 ? "Potted! Now the rest." : "No pot this time.")) + (outOfShots ? " That was the last shot." : ""),
  };
}

function judgeMatch(state: SnookerState, balls: readonly Ball[], history: readonly TableEvent[]): SnookerState {
  const result = judgeShot(state.frame!, balls, shotFacts(history));
  const frame = result.frame;
  let table = result.balls;
  if (frame.ballInHand && frame.winner === null) table = putCue(table, freeInD(table, { x: BAULK_X - 0.1, y: -0.1 }));
  const angle = defaultAim(table, ballsOn(frame.on, table));
  return { ...state, frame, balls: table, phase: frame.winner !== null ? "done" : frame.ballInHand ? "place" : "aim", won: frame.winner === 0, angle, viewHeading: angle, tipX: 0, tipY: 0, speed: 2, computer: null, message: frame.message };
}

export function stepSnooker(state: SnookerState, input: Input3D, dt: number, level: number): SnookerState {
  if (state.phase === "done") return state;
  if (state.phase !== "rolling") {
    if (state.frame && isComputer(state.match, state.frame.turn)) return computerStep(state, dt);
    return state.phase === "place" ? placeStep(state, input, level) : aimStep(state, input);
  }
  const step = stepTable(state.balls, dt);
  let events = state.events;
  // The loudest of each kind of contact in this step.
  for (const kind of ["ball", "cushion", "pot"] as const) {
    const found = step.events.filter((event) => event.kind === kind).sort((a, b) => ("speed" in b ? b.speed : 1) - ("speed" in a ? a.speed : 1))[0];
    if (!found) continue;
    if (found.kind === "ball" && found.speed > 0.05) events = sound(events, "tap", found, found.speed / 2.5, 10);
    if (found.kind === "cushion") events = sound(events, "bounce", found, found.speed / 3);
    if (found.kind === "pot") events = sound(events, "pop", found, 1, 40);
  }
  const history = [...state.history, ...step.events];
  const rollTicks = state.rollTicks + 1;
  const next = { ...state, balls: step.balls, history, rollTicks, events };
  if (step.balls.some(isMoving) && rollTicks * FIXED_STEP < MAX_SHOT_SECONDS) return next;
  const stopped = step.balls.map((ball) => (isMoving(ball) ? restingBall(ball.id, ball.x, ball.y) : ball));
  return state.frame ? judgeMatch(next, stopped, history) : judgeLevel(next, stopped, history, level);
}

export function snookerVerdict(state: SnookerState) {
  if (state.phase !== "done") return { status: "playing" as const, message: state.message || (state.phase === "rolling" ? "The balls are rolling." : "Your shot.") };
  if (state.frame) {
    const winner = state.frame.winner ?? 0;
    const name = sideName(state.match, winner);
    return { status: winner === 0 || state.match?.opponent === "player" ? ("won" as const) : ("lost" as const), message: `${name === "You" ? "You win" : `${name} wins`} the frame, ${state.frame.scores[0]} to ${state.frame.scores[1]}.` };
  }
  return { status: state.won ? ("won" as const) : ("lost" as const), message: state.message };
}

/** How far the aim line reaches before and after contact: shorter as the levels get harder. */
export const aimLineLength = (level: number, match: boolean): number => (match ? 1.4 : Math.max(0.35, 2.2 - 0.16 * level));

/** The predicted straight path: cue ball to its first contact, and the first part of the struck ball's line. */
export function aimPath(state: SnookerState, level: number): readonly PlanPoint[] {
  if (state.phase !== "aim" || (state.frame && isComputer(state.match, state.frame.turn))) return [];
  const cue = cueBall(state.balls);
  const dx = Math.cos(state.angle);
  const dy = Math.sin(state.angle);
  let reach = Infinity;
  let struck: Ball | null = null;
  for (const ball of state.balls) {
    if (ball.potted || ball.id === CUE) continue;
    const along = (ball.x - cue.x) * dx + (ball.y - cue.y) * dy;
    const off = (ball.x - cue.x) ** 2 + (ball.y - cue.y) ** 2 - along ** 2;
    if (along <= 0 || off >= (2 * BALL_RADIUS) ** 2) continue;
    const t = along - Math.sqrt((2 * BALL_RADIUS) ** 2 - off);
    if (t < reach) {
      reach = t;
      struck = ball;
    }
  }
  const wall = Math.min(dx ? ((dx > 0 ? HALF_LENGTH - BALL_RADIUS : BALL_RADIUS - HALF_LENGTH) - cue.x) / dx : Infinity, dy ? ((dy > 0 ? HALF_WIDTH - BALL_RADIUS : BALL_RADIUS - HALF_WIDTH) - cue.y) / dy : Infinity);
  if (wall < reach) {
    reach = wall;
    struck = null;
  }
  const limit = aimLineLength(level, state.match !== null);
  const shown = Math.min(reach, limit);
  const path: PlanPoint[] = [{ x: cue.x, y: cue.y }, { x: cue.x + dx * shown, y: cue.y + dy * shown }];
  if (struck && reach <= limit) {
    const nx = (struck.x - path[1]!.x) / (2 * BALL_RADIUS);
    const ny = (struck.y - path[1]!.y) / (2 * BALL_RADIUS);
    const length = Math.min(0.4, limit / 4);
    path.push({ x: struck.x, y: struck.y }, { x: struck.x + nx * length, y: struck.y + ny * length });
  }
  return path;
}

const tipText = (x: number, y: number) => (x === 0 && y === 0 ? "centre ball" : [y > 0 ? "follow" : y < 0 ? "draw" : "", x > 0 ? "right side" : x < 0 ? "left side" : ""].filter(Boolean).join(", "));

const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);

export function restoreSnooker(data: unknown): SnookerState | null {
  const state = data as Partial<SnookerState> | null;
  if (!state?.match || !state.frame || !Array.isArray(state.balls) || state.balls.length < 8) return null;
  if (!state.balls.every((ball) => finite(ball?.id) && finite(ball.x) && finite(ball.y) && finite(ball.vx))) return null;
  if (!["place", "aim"].includes(state.phase ?? "") || !finite(state.angle) || !finite(state.speed) || !Array.isArray(state.events) || !Array.isArray(state.frame.scores)) return null;
  return { ...(state as SnookerState), computer: null, aiming: false };
}

export const snooker: GameDefinition3D<SnookerState> = {
  id: "snooker",
  title: "Snooker",
  worldId: "mechanics",
  host: "pip",
  music: "night",
  howToPlay: "Press on the cue ball and pull back to aim and set the power, then let go. Tap the table to aim at a spot, and use the tip pad for follow, draw and side. Keys: Left and Right fine aim, A and D swing, Up and Down power, I J K L tip, Space strikes.",
  levels: SNOOKER_LEVELS.map((level) => ({ id: level.id, title: level.title, goal: level.goal })),
  match: { summary: "A frame of snooker. Pot a red, then a colour, and so on; when the reds are gone, the colours in order. The higher score wins.", arenas: MATCH_ARENAS },
  actions: [
    { id: "left", label: "◀ Aim", keys: ["ArrowLeft"], touchButton: true },
    { id: "right", label: "Aim ▶", keys: ["ArrowRight"], touchButton: true },
    { id: "swing-left", label: "⏮ Swing", keys: ["a", "A"] },
    { id: "swing-right", label: "Swing ⏭", keys: ["d", "D"] },
    { id: "softer", label: "− Power", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "harder", label: "+ Power", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "tip-up", label: "Follow", keys: ["i", "I"] },
    { id: "tip-down", label: "Draw", keys: ["k", "K"] },
    { id: "tip-left", label: "Left side", keys: ["j", "J"] },
    { id: "tip-right", label: "Right side", keys: ["l", "L"] },
    { id: "tip-center", label: "Centre ball", keys: ["u", "U"] },
    { id: "play-again", label: "Make them play again", keys: ["o", "O"], touchButton: true },
    { id: "strike", label: "Strike / Done", keys: [" ", "Enter"], touchButton: true },
  ],
  available: (state, action) => {
    if (state.phase === "rolling" || (state.frame !== null && isComputer(state.match, state.frame.turn))) return false;
    return action !== "play-again" || state.frame?.mayReplay === true;
  },
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createSnooker,
  step: stepSnooker,
  verdict: snookerVerdict,
  stars: (state, level) => {
    const needed = snookerLevelOf(level).together ? 1 : Math.max(1, snookerLevelOf(level).pot.length);
    return state.shots <= needed ? 3 : state.shots <= needed + 1 ? 2 : 1;
  },
  hud: (state, level) => ({
    goal: state.frame ? undefined : { done: state.shots, total: snookerLevelOf(level).shots, label: "Shots" },
    meter: { label: "Power", value: state.speed / MAX_CUE_SPEED, text: state.speed < 1.2 ? "soft" : state.speed < 3 ? "medium" : "hard" },
  }),
  pills: (state) => {
    const frame = state.frame;
    if (!frame) return [];
    return [`${sideName(state.match, 0)} ${frame.scores[0]} · ${sideName(state.match, 1)} ${frame.scores[1]}`, `${turnText(state.match, frame.turn)}: ${describeOn(frame)}`];
  },
  pad: (state) =>
    state.phase === "aim" && !(state.frame && isComputer(state.match, state.frame.turn))
      ? { label: "Cue tip", x: state.tipX / MAX_TIP_OFFSET, y: state.tipY / MAX_TIP_OFFSET, text: tipText(state.tipX, state.tipY), actions: { up: "tip-up", down: "tip-down", left: "tip-left", right: "tip-right", center: "tip-center" } }
      : null,
  describe: (state, level) => {
    const cue = cueBall(state.balls);
    const left = state.balls.filter((ball) => !ball.potted && ball.id !== CUE);
    const names = left.length > 6 ? `${left.filter((ball) => ballValue(ball.id) === 1).length} reds and ${left.filter((ball) => ballValue(ball.id) > 1).length} colours` : left.map((ball) => `${ballName(ball.id)} ${Math.hypot(ball.x - cue.x, ball.y - cue.y).toFixed(1)} metres away`).join(", ");
    const what = state.frame ? `You are on ${describeOn(state.frame)}.` : snookerLevelOf(level).goal;
    return `${what} On the table: ${names}. Aiming ${Math.round((((state.angle * 180) / Math.PI) % 360) * 10) / 10} degrees at ${state.speed.toFixed(2)} metres per second, ${tipText(state.tipX, state.tipY)}.`;
  },
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => {
    if (state.phase !== "aim" && state.phase !== "place") return false;
    const cue = cueBall(state.balls);
    return Math.hypot(ground.x - cue.x, ground.y - cue.y) <= GRAB_RADIUS;
  },
  focus: (state) => {
    const cue = cueBall(state.balls);
    // The whole table while balls roll, while the computer plays and while the cue ball is being placed.
    if (state.phase !== "aim" || (state.frame && isComputer(state.match, state.frame.turn))) return { target: { x: 0, y: 0, height: 0 }, heading: state.viewHeading, moving: state.phase === "rolling", whole: state.phase !== "done", range: 0.95 };
    return { target: { x: cue.potted ? 0 : cue.x, y: cue.potted ? 0 : cue.y, height: BALL_RADIUS }, heading: state.viewHeading, moving: false, range: 0.45 };
  },
  framing: () => ({ center: { x: 0, y: 0, height: 0 }, radius: 1.6 }),
  overviewLabel: "Whole table",
  // The momentum drills ask for a ball to stop in a ring far up the table.
  startsWide: (level) => Boolean(snookerLevelOf(level).park),
  controlHint: (state, level) => {
    if (level !== 0 || state.match || state.shots > 0 || state.aiming) return null;
    const cue = cueBall(state.balls);
    return { text: "Press the cue ball, drag back, let go!", from: cue, to: { x: cue.x - 0.3 * Math.cos(state.angle), y: cue.y - 0.3 * Math.sin(state.angle) } };
  },
  aimPreview: aimPath,
  hint: (level) => snookerLevelOf(level).hint,
  scienceView: (state) => {
    const cue = cueBall(state.balls);
    const moving = state.balls.filter((ball) => !ball.potted);
    const momentum = moving.reduce((sum, ball) => ({ x: sum.x + 0.142 * ball.vx, y: sum.y + 0.142 * ball.vy }), { x: 0, y: 0 });
    return [
      { label: "Cue ball speed", value: `${Math.hypot(cue.vx, cue.vy).toFixed(2)} m/s` },
      { label: "Cue ball spin", value: `${Math.hypot(cue.wx, cue.wy, cue.wz).toFixed(0)} rad/s` },
      { label: "Total momentum", value: `${Math.hypot(momentum.x, momentum.y).toFixed(3)} kg·m/s` },
      { label: "Strike speed", value: `${state.speed.toFixed(2)} m/s` },
      { label: "Tip", value: `${state.tipX.toFixed(1)} R side, ${state.tipY.toFixed(1)} R high` },
    ];
  },
  worthReplaying: (state) => state.match === null && state.won,
  replayKey: (state) => state.shots,
  checkpoint: (state) => (state.phase === "rolling" ? state.shots - 1 : state.shots),
  restore: restoreSnooker,
  science: {
    idea: "When balls collide, momentum passes along the line joining their centres. A struck ball first slides, and cloth friction turns that into rolling. Spin you put on with the tip survives the collision and then drives the cue ball forward or back.",
    formula: "Momentum m₁v₁ + m₂v₂ is the same before and after.  Sliding ends after t = 2u/(7μg).  Rolling slows at μ_r g.",
    explain: (state) => {
      const first = state.history.find((event) => event.kind === "ball");
      return [
        { label: "Last strike", value: state.shots ? `${state.speed.toFixed(2)} m/s, ${tipText(state.tipX, state.tipY)}` : "not yet" },
        { label: "First contact closing speed", value: first && first.kind === "ball" ? `${first.speed.toFixed(2)} m/s` : "—" },
        { label: "Bounciness: ball on ball, ball on cushion", value: `${BALL_RESTITUTION}, ${CUSHION_RESTITUTION}` },
        { label: "Cloth friction: sliding, rolling", value: `${SLIDING_FRICTION}, ${ROLLING_FRICTION}` },
        { label: "Shots", value: `${state.shots}` },
      ];
    },
    assumptions: "There is no friction between balls, so spin is not passed on; side spin does not curve the path on the cloth, only off cushions; the cue stays level; cushions and pocket jaws are simplified. The rules leave out the foul-and-a-miss, touching-ball and push-shot rules, and the colour or free ball you hit first counts as nominated.",
  },
  cosmetics: [
    { id: "green", group: "Cloth", title: "Match green", stars: 0, colour: "#1f7a4a" },
    { id: "blue", group: "Cloth", title: "Tournament blue", stars: 9, colour: "#1e6a9e" },
    { id: "wine", group: "Cloth", title: "Club red", stars: 24, colour: "#7e2740" },
    { id: "ash", group: "Cue", title: "Ash cue", stars: 0, colour: "#d9b57a" },
    { id: "ebony", group: "Cue", title: "Ebony cue", stars: 15, colour: "#4a3428" },
    { id: "champion", group: "Cue", title: "Champion cue", stars: 36, colour: "#c9a227" },
  ],
};
