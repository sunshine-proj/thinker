import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/arcade/arcadeTypes";
import { NEW_SEARCH, SKILLS, advanceSearch, aimWithError, considered, searchDone, type Search } from "../../../game-engine/play3d/duel/opponent";
import { isComputer, otherSide, sideName, turnText, type Side } from "../../../game-engine/play3d/duel/turns";
import type { GameDefinition3D, Input3D, MatchSetup, PlanPoint, Skill, Sound3D } from "../../../game-engine/play3d/types";
import { blastDamage, crater, createGround, groundHeight, groundWidth, settleGround, stepShot, type Air, type Ground, type Shot } from "../../../physics/mechanics/artillery";
import { ARENAS, BATTLEFIELDS, WORLDS, battlefieldOf, type Battlefield } from "./fields";

/**
 * Tank Duel (ROADMAP tasks 249–253): turn-based artillery. Pull back from your tank to set the barrel angle and the
 * power, pick a shell and fire. Flight, craters and sliding soil come from `src/physics/mechanics/artillery.ts`.
 * The play plane is upright: plan x runs along the field and plan y is the height.
 */
export const FIXED_STEP = 1 / 60;
export const FIELD_LENGTH = 100;
export const TANK_X: readonly [number, number] = [11, 87];
export const TANK_RADIUS = 1.4;
export const FULL_HEALTH = 100;
export const MIN_ANGLE = 5;
export const MAX_ANGLE = 88;
export const MIN_POWER = 5;
export const MAX_POWER = 45;
export const ANGLE_STEP = 1;
export const POWER_STEP = 0.5;
/** Power (m/s) per metre pulled back. */
export const POWER_PER_METRE = 2.5;
export const GRAB_RADIUS = 6;
/** How close to a practice target a shell must land to count, m. */
export const PRACTICE_HIT = 2.5;

export interface ShellType {
  readonly id: string;
  readonly name: string;
  /** Blast radius, m. */
  readonly radius: number;
  readonly damage: number;
  /** Drag constant in Earth air, 1/m: heavier, slimmer shells have less. */
  readonly drag: number;
  readonly maxPower: number;
  /** Shells of this kind per battle; null = as many as the level allows. */
  readonly stock: number | null;
}

export const SHELLS: readonly ShellType[] = Object.freeze([
  { id: "standard", name: "Standard", radius: 4.5, damage: 55, drag: 0.004, maxPower: MAX_POWER, stock: null },
  { id: "heavy", name: "Heavy", radius: 7, damage: 50, drag: 0.0022, maxPower: 36, stock: 3 },
  { id: "digger", name: "Digger", radius: 8, damage: 20, drag: 0.004, maxPower: MAX_POWER, stock: 2 },
  { id: "dart", name: "Dart", radius: 2.2, damage: 80, drag: 0.0012, maxPower: MAX_POWER, stock: 2 },
]);

export interface Tank {
  readonly x: number;
  readonly y: number;
  readonly health: number;
  /** Barrel elevation in degrees above the horizontal, towards the other tank. */
  readonly angle: number;
  readonly power: number;
  readonly shell: number;
  /** Shells fired of each kind. */
  readonly used: readonly number[];
}

export interface Candidate {
  readonly angle: number;
  readonly power: number;
}

export interface TankState {
  readonly match: MatchSetup | null;
  /** Which battlefield. */
  readonly field: number;
  readonly ground: Ground;
  readonly tanks: readonly [Tank, Tank];
  readonly turn: Side;
  readonly phase: "aim" | "flying" | "settling" | "done";
  readonly shot: Shot | null;
  readonly flight: number;
  readonly trail: readonly PlanPoint[];
  readonly blast: { readonly x: number; readonly y: number; readonly radius: number; readonly age: number } | null;
  readonly aiming: boolean;
  /** Shells fired by both sides. */
  readonly shots: number;
  readonly turns: number;
  readonly winner: Side | null;
  /** Hits on a practice range: targets knocked over, and which kinds of arc have hit. */
  readonly practised: { readonly hits: number; readonly low: boolean; readonly high: boolean };
  readonly message: string;
  readonly computer: { readonly search: Search; readonly wait: number } | null;
  readonly events: readonly Sound3D[];
}

export const facing = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

export function createTanks(level: number, match?: MatchSetup): TankState {
  const index = match ? match.arena : level;
  const field = battlefieldOf(index);
  const ground = createGround(FIELD_LENGTH, 0.5, field.ground);
  const at = (side: Side) => (side === 1 ? (field.practice?.targets[0] ?? TANK_X[1]) : TANK_X[0]);
  const tank = (side: Side): Tank => ({ x: at(side), y: groundHeight(ground, at(side)), health: FULL_HEALTH, angle: 45, power: 20, shell: 0, used: SHELLS.map(() => 0) });
  return { match: match ?? null, field: index, ground, tanks: [tank(0), tank(1)], turn: 0, phase: "aim", shot: null, flight: 0, trail: [], blast: null, aiming: false, shots: 0, turns: 0, winner: null, practised: { hits: 0, low: false, high: false }, message: match ? turnText(match, 0) : field.goal, computer: null, events: [] };
}

export function airOf(field: Battlefield, shell: ShellType): Air {
  const world = WORLDS[field.world];
  return { gravity: world.gravity, wind: field.wind, drag: shell.drag * world.air };
}

/** Playback is doubled on low-gravity worlds so long flights don't drag; the physics is unchanged. */
export const playbackOf = (field: Battlefield): number => (WORLDS[field.world].gravity < 5 ? 2 : 1);

export function muzzle(tank: Tank, side: Side, angle: number, power: number): Shot {
  const radians = (angle * Math.PI) / 180;
  const dx = facing(side) * Math.cos(radians);
  const dy = Math.sin(radians);
  return { x: tank.x + dx * 2, y: tank.y + 1.3 + dy * 2, vx: dx * power, vy: dy * power };
}

export interface Impact {
  readonly x: number;
  readonly y: number;
  /** Index of a tank struck directly, else null. */
  readonly tank: Side | null;
  /** True when the shell left the battlefield. */
  readonly lost: boolean;
}

/** What the shell has run into, if anything. */
export function impactOf(state: Pick<TankState, "ground" | "tanks" | "turn">, shot: Shot, flight: number): Impact | null {
  for (const side of [0, 1] as const) {
    if (side === state.turn && flight < 0.6) continue;
    const tank = state.tanks[side];
    if (Math.hypot(shot.x - tank.x, shot.y - tank.y - 0.9) <= TANK_RADIUS) return { x: shot.x, y: shot.y, tank: side, lost: false };
  }
  if (shot.x < 0 || shot.x > groundWidth(state.ground) || flight > 90) return { x: shot.x, y: shot.y, tank: null, lost: true };
  const floor = groundHeight(state.ground, shot.x);
  return shot.y <= floor ? { x: shot.x, y: floor, tank: null, lost: false } : null;
}

/** Plays one shot to its end without changing the battlefield (for the computer, the aim line and tests). */
export function simulateShot(state: TankState, angle: number, power: number, shell = SHELLS[state.tanks[state.turn].shell]!): Impact {
  const air = airOf(battlefieldOf(state.field), shell);
  let shot = muzzle(state.tanks[state.turn], state.turn, angle, power);
  for (let flight = FIXED_STEP; ; flight += FIXED_STEP) {
    shot = stepShot(shot, air, FIXED_STEP);
    const impact = impactOf(state, shot, flight);
    if (impact) return impact;
  }
}

export const stockLeft = (tank: Tank, index: number): number => (SHELLS[index]!.stock === null ? Infinity : SHELLS[index]!.stock! - tank.used[index]!);

const withTank = (state: TankState, side: Side, tank: Tank): [Tank, Tank] => (side === 0 ? [tank, state.tanks[1]] : [state.tanks[0], tank]);

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], at: PlanPoint, gain = 1, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  // The play plane is upright, so sounds are placed along the field only.
  return [...events, { id, effect, at: { x: at.x, y: 0 }, gain, vibrate }].slice(-8);
}

export function fire(state: TankState, angle: number, power: number): TankState {
  const tank = state.tanks[state.turn];
  const shell = SHELLS[tank.shell]!;
  const strength = Math.min(shell.maxPower, Math.max(MIN_POWER, power));
  const shot = muzzle(tank, state.turn, angle, strength);
  const used = tank.used.map((count, i) => (i === tank.shell ? count + 1 : count));
  return {
    ...state,
    tanks: withTank(state, state.turn, { ...tank, angle, power: strength, used }),
    phase: "flying",
    shot,
    flight: 0,
    trail: [{ x: shot.x, y: shot.y }],
    blast: null,
    aiming: false,
    shots: state.shots + 1,
    computer: null,
    message: `${sideName(state.match, state.turn) === "You" ? "You fire" : `${sideName(state.match, state.turn)} fires`}!`,
    events: sound(state.events, "whoosh", tank, 1, 30),
  };
}

/** A shell landing on a practice range: nothing is damaged, the hit is counted and the target may move on. */
function practiceShot(state: TankState, impact: Impact, practice: NonNullable<Battlefield["practice"]>): TankState {
  const shell = SHELLS[state.tanks[0].shell]!;
  const target = state.tanks[1];
  const miss = impact.x - target.x;
  const hit = !impact.lost && (impact.tank === 1 || Math.hypot(miss, impact.y - target.y - 0.9) <= PRACTICE_HIT);
  const ground = impact.lost ? state.ground : crater(state.ground, impact.x, impact.y, shell.radius);
  let { hits, low, high } = state.practised;
  let tanks = state.tanks;
  let message = impact.lost ? "The shell flew off the range." : `Missed by ${Math.abs(miss).toFixed(0)} m: ${miss > 0 ? "too far" : "too short"}.`;
  if (hit && practice.bothArcs) {
    const angle = state.tanks[0].angle;
    low ||= angle < 45;
    high ||= angle > 45;
    hits = Number(low) + Number(high);
    message = angle === 45 ? "A hit at exactly 45°! Now find one below it and one above." : `A hit at ${angle.toFixed(0)}°!${low && high ? "" : ` Now hit it ${low ? "above" : "below"} 45°.`}`;
  } else if (hit) {
    hits += 1;
    const next = practice.targets[hits];
    if (next !== undefined) tanks = [state.tanks[0], { ...target, x: next, y: groundHeight(ground, next) }];
    message = next === undefined ? "The last target is down!" : `Hit! The next target stands ${(next - state.tanks[0].x).toFixed(0)} m away.`;
  }
  return { ...state, ground, tanks, practised: { hits, low, high }, phase: "settling", shot: null, blast: impact.lost ? null : { x: impact.x, y: impact.y, radius: shell.radius, age: 0 }, message, events: impact.lost ? state.events : sound(state.events, hit ? "star" : "splash", impact, 1, 80) };
}

/** Hits a practice range asks for. */
export const hitsNeeded = (practice: NonNullable<Battlefield["practice"]>): number => (practice.bothArcs ? 2 : practice.targets.length);

function explode(state: TankState, impact: Impact): TankState {
  const practice = battlefieldOf(state.field).practice;
  if (practice && !state.match) return practiceShot(state, impact, practice);
  const shell = SHELLS[state.tanks[state.turn].shell]!;
  const other = otherSide(state.turn);
  if (impact.lost) return { ...state, phase: "settling", shot: null, message: "The shell flew off the battlefield." };
  const damage = ([0, 1] as const).map((side) => (impact.tank === side ? shell.damage : blastDamage(Math.max(0, Math.hypot(impact.x - state.tanks[side].x, impact.y - state.tanks[side].y - 0.9) - TANK_RADIUS), shell.radius, shell.damage)));
  const tanks = state.tanks.map((tank, side) => ({ ...tank, health: Math.max(0, tank.health - damage[side]!) })) as unknown as [Tank, Tank];
  const miss = (impact.x - state.tanks[other].x) * facing(state.turn);
  const name = sideName(state.match, other);
  const message = damage[other]! > 0 ? `${impact.tank === other ? "Direct hit" : "Hit"}! ${name === "You" ? "You take" : `${name} takes`} ${damage[other]} damage.` : `Missed by ${Math.abs(miss).toFixed(0)} m: ${miss > 0 ? "too far" : "too short"}.`;
  return { ...state, tanks, ground: crater(state.ground, impact.x, impact.y, shell.radius), phase: "settling", shot: null, blast: { x: impact.x, y: impact.y, radius: shell.radius, age: 0 }, message, events: sound(state.events, "splash", impact, 1, 80) };
}

function endTurn(state: TankState): TankState {
  const [mine, theirs] = state.tanks;
  const field = battlefieldOf(state.field);
  let winner: Side | null = null;
  let message = state.message;
  const practice = state.match ? undefined : field.practice;
  if (practice) {
    const done = state.practised.hits >= hitsNeeded(practice);
    const spent = mine.used.reduce((sum, n) => sum + n, 0) >= field.shells;
    if (done || spent) return { ...state, phase: "done", winner: done ? 0 : 1, message: done ? message : `${message} That was your last shell.` };
    return { ...state, tanks: withTank(state, 0, { ...mine, shell: stockLeft(mine, mine.shell) > 0 ? mine.shell : 0 }), turns: state.turns + 1, phase: "aim" };
  }
  if (mine.health === 0 || theirs.health === 0) {
    // If one shell knocks out both, whoever fired it loses.
    winner = mine.health === 0 && theirs.health === 0 ? otherSide(state.turn) : mine.health === 0 ? 1 : 0;
  } else if (!state.match && state.turn === 0 && mine.used.reduce((sum, n) => sum + n, 0) >= field.shells) {
    winner = 1;
    message = `${message} That was your last shell.`;
  }
  if (winner !== null) return { ...state, phase: "done", winner, message };
  const turn = otherSide(state.turn);
  const next = state.tanks[turn];
  const shell = stockLeft(next, next.shell) > 0 ? next.shell : 0;
  return { ...state, tanks: withTank(state, turn, { ...next, shell }), turn, turns: state.turns + 1, phase: "aim", message: `${message} ${turnText(state.match, turn)}.` };
}

// ---------- the computer ----------

export const CANDIDATES: readonly Candidate[] = Object.freeze(
  [45, 55, 35, 65, 75].flatMap((angle) => Array.from({ length: 41 }, (_, i) => ({ angle, power: MIN_POWER + i }))),
);

function scoreCandidate(state: TankState, candidate: Candidate): number {
  const impact = simulateShot(state, candidate.angle, candidate.power);
  const target = state.tanks[otherSide(state.turn)];
  const own = state.tanks[state.turn];
  const selfHarm = Math.hypot(impact.x - own.x, impact.y - own.y) < SHELLS[own.shell]!.radius + 3 ? 200 : 0;
  if (impact.tank === otherSide(state.turn)) return 100;
  return -Math.hypot(impact.x - target.x, impact.y - target.y - 0.9) - (impact.lost ? 40 : 0) - selfHarm;
}

/** A computer's early shots are wilder; it finds its range as the battle goes on. */
const RANGING = [2.4, 1.7, 1.2, 1] as const;

export const skillOf = (state: Pick<TankState, "match" | "field">): Skill => state.match?.skill ?? battlefieldOf(state.field).skill;

function computerStep(state: TankState, dt: number): TankState {
  const skill = skillOf(state);
  const computer = state.computer ?? { search: NEW_SEARCH, wait: 0 };
  const indices = considered(CANDIDATES.length, skill);
  const search = advanceSearch(computer.search, indices, (i) => scoreCandidate(state, CANDIDATES[i]!), 6);
  const wait = computer.wait + dt;
  if (!searchDone(search, indices) || wait < SKILLS[skill].thinkSeconds) return { ...state, computer: { search, wait }, message: "The computer is taking aim…" };
  const chosen = CANDIDATES[search.best]!;
  const fired = state.tanks[state.turn].used.reduce((sum, n) => sum + n, 0);
  const noisy = aimWithError((chosen.angle * Math.PI) / 180, chosen.power, skill, state.field * 101 + state.turns * 13 + 5);
  const spread = RANGING[Math.min(fired, RANGING.length - 1)]!;
  const angle = chosen.angle + ((noisy.angle * 180) / Math.PI - chosen.angle) * spread;
  const power = chosen.power + (noisy.power - chosen.power) * spread;
  return fire(state, Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle)), power);
}

// ---------- the player ----------

const round = (value: number, step: number) => Math.round(value / step) * step;

function aimStep(state: TankState, input: Input3D): TankState {
  const tank = state.tanks[state.turn];
  const limit = SHELLS[tank.shell]!.maxPower;
  let { angle, power, shell } = tank;
  let { aiming } = state;
  if (input.pressed.has("angle-up")) angle += ANGLE_STEP;
  if (input.pressed.has("angle-down")) angle -= ANGLE_STEP;
  if (input.pressed.has("harder")) power += POWER_STEP;
  if (input.pressed.has("softer")) power -= POWER_STEP;
  if (input.pressed.has("shell")) {
    do shell = (shell + 1) % SHELLS.length;
    while (stockLeft(tank, shell) <= 0);
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed) aiming = true;
  let go = input.pressed.has("fire");
  if (aiming) {
    const dx = pointer?.ground ? (tank.x - pointer.ground.x) * facing(state.turn) : 0;
    const dy = pointer?.ground ? tank.y + 1.3 - pointer.ground.y : 0;
    const pull = Math.hypot(dx, dy);
    if (pointer?.ground && pull > 1) {
      angle = round((Math.atan2(dy, dx) * 180) / Math.PI, ANGLE_STEP);
      power = round(pull * POWER_PER_METRE, POWER_STEP);
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      aiming = false;
      if (pull > 2) go = true;
    }
  }
  angle = Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle));
  power = Math.min(Math.min(limit, SHELLS[shell]!.maxPower), Math.max(MIN_POWER, power));
  const changed = angle !== tank.angle || power !== tank.power || shell !== tank.shell;
  const next = { ...state, aiming, tanks: changed ? withTank(state, state.turn, { ...tank, angle, power, shell }) : state.tanks };
  return go ? fire(next, angle, power) : next;
}

export function stepTanks(state: TankState, input: Input3D, dt: number): TankState {
  if (state.phase === "done") return state;
  const blast = state.blast && state.blast.age < 1.5 ? { ...state.blast, age: state.blast.age + dt } : state.blast;
  if (state.phase === "aim") {
    const current = blast === state.blast ? state : { ...state, blast };
    return isComputer(state.match, state.turn) ? computerStep(current, dt) : aimStep(current, input);
  }
  if (state.phase === "flying") {
    const field = battlefieldOf(state.field);
    const air = airOf(field, SHELLS[state.tanks[state.turn].shell]!);
    let shot = state.shot!;
    let flight = state.flight;
    for (let i = 0; i < playbackOf(field); i += 1) {
      shot = stepShot(shot, air, dt);
      flight += dt;
      const impact = impactOf(state, shot, flight);
      if (impact) return explode({ ...state, flight, trail: [...state.trail, { x: impact.x, y: impact.y }] }, impact);
    }
    return { ...state, shot, flight, trail: [...state.trail, { x: shot.x, y: shot.y }].slice(-600) };
  }
  // Loose soil slides and the tanks drop with it.
  let ground = state.ground;
  let settled = false;
  for (let i = 0; i < 3 && !settled; i += 1) ({ ground, settled } = settleGround(ground));
  const tanks = state.tanks.map((tank) => ({ ...tank, y: groundHeight(ground, tank.x) })) as unknown as [Tank, Tank];
  const next = { ...state, ground, tanks, blast };
  return settled && (!blast || blast.age >= 0.8) ? endTurn(next) : next;
}

export function tankVerdict(state: TankState) {
  if (state.phase !== "done") return { status: "playing" as const, message: state.message };
  const winner = state.winner ?? 1;
  const name = sideName(state.match, winner);
  const practice = !state.match && battlefieldOf(state.field).practice !== undefined;
  const headline = practice ? (winner === 0 ? "Range cleared!" : "Out of shells.") : name === "You" ? "You win the duel!" : `${name === "Computer" ? "The red tank" : name} wins the duel.`;
  return { status: winner === 0 || state.match?.opponent === "player" ? ("won" as const) : ("lost" as const), message: `${headline} ${state.message}` };
}

export const aimLineLength = (level: number, match: boolean): number => (match ? 18 : Math.max(8, 40 - 3.6 * level));

export function aimPath(state: TankState, level: number): readonly PlanPoint[] {
  if (state.phase !== "aim" || isComputer(state.match, state.turn)) return [];
  const tank = state.tanks[state.turn];
  const air = airOf(battlefieldOf(state.field), SHELLS[tank.shell]!);
  const limit = aimLineLength(level, state.match !== null);
  let shot = muzzle(tank, state.turn, tank.angle, tank.power);
  const points: PlanPoint[] = [{ x: shot.x, y: shot.y }];
  let travelled = 0;
  for (let flight = FIXED_STEP * 3; travelled < limit && flight < 20; flight += FIXED_STEP * 3) {
    const next = stepShot(shot, air, FIXED_STEP * 3);
    travelled += Math.hypot(next.x - shot.x, next.y - shot.y);
    shot = next;
    points.push({ x: shot.x, y: shot.y });
    if (impactOf(state, shot, flight)) break;
  }
  return points;
}

export const windText = (field: Battlefield): string => (WORLDS[field.world].air === 0 ? "no air" : field.wind === 0 ? "calm" : `wind ${Math.abs(field.wind)} m/s ${field.wind > 0 ? "→" : "←"}`);

const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);

export function restoreTanks(data: unknown): TankState | null {
  const state = data as Partial<TankState> | null;
  if (!state?.match || !finite(state.field) || state.phase !== "aim" || (state.turn !== 0 && state.turn !== 1)) return null;
  if (!Array.isArray(state.ground?.heights) || !state.ground.heights.every(finite) || !finite(state.ground.spacing)) return null;
  if (!Array.isArray(state.tanks) || state.tanks.length !== 2 || !state.tanks.every((tank) => finite(tank?.x) && finite(tank.health) && finite(tank.angle) && finite(tank.power) && Array.isArray(tank.used) && SHELLS[tank.shell])) return null;
  if (!Array.isArray(state.events)) return null;
  return { ...(state as TankState), computer: null, aiming: false, blast: null, shot: null };
}

export const tankDuel: GameDefinition3D<TankState> = {
  id: "tank-duel",
  title: "Tank Duel",
  worldId: "mechanics",
  host: "pip",
  music: "sunny",
  howToPlay: "Press on your tank and pull back to aim: the direction sets the barrel angle and the distance sets the power. Let go to fire. Keys: Up and Down set the angle, Left and Right the power, T changes shell, Space fires.",
  levels: BATTLEFIELDS.map((field) => ({ id: field.id, title: field.title, goal: field.goal })),
  match: { summary: "Take turns firing until one tank is knocked out. The ground craters as you go.", arenas: ARENAS.map((field) => `${field.title} (${WORLDS[field.world].name}, ${windText(field)})`) },
  actions: [
    { id: "angle-down", label: "▼ Barrel", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "angle-up", label: "▲ Barrel", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "softer", label: "− Power", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "harder", label: "+ Power", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "shell", label: "Change shell", keys: ["t", "T"], touchButton: true },
    { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true },
  ],
  available: (state) => state.phase === "aim" && !isComputer(state.match, state.turn),
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createTanks,
  step: stepTanks,
  verdict: tankVerdict,
  stars: (state) => {
    const practice = state.match ? undefined : battlefieldOf(state.field).practice;
    if (!practice) return state.tanks[0].health >= 75 ? 3 : state.tanks[0].health >= 35 ? 2 : 1;
    const spare = state.shots - hitsNeeded(practice);
    return spare <= 3 ? 3 : spare <= 6 ? 2 : 1;
  },
  hud: (state) => {
    const tank = state.tanks[state.turn];
    return { meter: { label: "Power", value: tank.power / MAX_POWER, text: `${tank.angle.toFixed(0)}° · ${tank.power.toFixed(1)}` } };
  },
  pills: (state) => {
    const field = battlefieldOf(state.field);
    const tank = state.tanks[state.turn];
    const shell = SHELLS[tank.shell]!;
    const left = stockLeft(tank, tank.shell);
    return [
      !state.match && field.practice ? `Hits ${state.practised.hits} of ${hitsNeeded(field.practice)} · target ${(state.tanks[1].x - state.tanks[0].x).toFixed(0)} m away` : `${sideName(state.match, 0)} ♥${state.tanks[0].health} · ${sideName(state.match, 1)} ♥${state.tanks[1].health}`,
      `${turnText(state.match, state.turn)} · ${shell.name} shell${left === Infinity ? "" : ` ×${left}`}${state.match ? "" : ` · ${field.shells - state.tanks[0].used.reduce((sum, n) => sum + n, 0)} left`}`,
      `${WORLDS[field.world].name}: ${windText(field)}`,
    ];
  },
  describe: (state) => {
    const field = battlefieldOf(state.field);
    const [mine, theirs] = state.tanks;
    const tank = state.tanks[state.turn];
    return `${field.title}, ${WORLDS[field.world].name}, ${windText(field)}. The tanks are ${Math.abs(theirs.x - mine.x).toFixed(0)} metres apart; the red tank stands ${(theirs.y - mine.y).toFixed(0)} metres higher. ${sideName(state.match, 0)}: health ${mine.health}. ${sideName(state.match, 1)}: health ${theirs.health}. Barrel ${tank.angle.toFixed(0)} degrees, power ${tank.power.toFixed(1)} metres per second, ${SHELLS[tank.shell]!.name} shell.`;
  },
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => {
    if (state.phase !== "aim" || isComputer(state.match, state.turn)) return false;
    const tank = state.tanks[state.turn];
    return Math.hypot(ground.x - tank.x, ground.y - tank.y - 1) <= GRAB_RADIUS;
  },
  focus: (state) => {
    const side = { heading: -Math.PI / 2, pitch: 0.14, range: 9.5 };
    // Following a shell, stay far enough back that the ground below it is always in view.
    if (state.shot) {
      const above = Math.max(0, state.shot.y - groundHeight(state.ground, state.shot.x));
      return { ...side, target: { x: state.shot.x, y: 0, height: state.shot.y - above / 2 + 3 }, range: Math.max(side.range, (above / 2 + 9) / 1.3), moving: true };
    }
    if (state.phase === "settling" && state.blast) return { ...side, target: { x: state.blast.x, y: 0, height: state.blast.y + 2 }, moving: true };
    const tank = state.tanks[state.turn];
    return { ...side, target: { x: tank.x + facing(state.turn) * 11, y: 0, height: tank.y + 6 }, moving: false };
  },
  framing: () => ({ center: { x: FIELD_LENGTH / 2, y: 0, height: 14 }, radius: 34, heading: -Math.PI / 2, pitch: 0.12 }),
  overviewLabel: "Whole field",
  controlHint: (state, level) => {
    if (level !== 0 || state.match || state.shots > 0 || state.aiming) return null;
    const tank = state.tanks[0];
    const radians = (tank.angle * Math.PI) / 180;
    const length = tank.power / POWER_PER_METRE;
    return { text: "Press your tank, pull back, let go!", from: { x: tank.x, y: tank.y + 1.3 }, to: { x: tank.x - Math.cos(radians) * length, y: tank.y + 1.3 - Math.sin(radians) * length } };
  },
  aimPreview: aimPath,
  hint: (level) => battlefieldOf(level).hint,
  scienceView: (state) => {
    const field = battlefieldOf(state.field);
    const tank = state.tanks[state.turn];
    const shot = state.shot;
    return [
      { label: "Barrel", value: `${tank.angle.toFixed(0)}°, ${tank.power.toFixed(1)} m/s` },
      { label: "Gravity", value: `${WORLDS[field.world].gravity.toFixed(2)} m/s²` },
      { label: "Wind", value: windText(field) },
      { label: "Shell speed", value: shot ? `${Math.hypot(shot.vx, shot.vy).toFixed(1)} m/s` : "—" },
      { label: "Shell height", value: shot ? `${shot.y.toFixed(1)} m` : "—" },
      { label: "Flight time", value: `${state.flight.toFixed(1)} s` },
    ];
  },
  worthReplaying: (state) => state.match === null && state.winner === 0,
  replayKey: (state) => state.shots,
  checkpoint: (state) => (state.phase === "aim" ? state.turns : state.turns - 1),
  restore: restoreTanks,
  science: {
    idea: "Once fired, a shell keeps its sideways speed while gravity pulls it down, tracing a curve. Air slows it and the wind drags it along. Where there is no air, as on the Moon, wind does nothing and the curve is a perfect parabola.",
    formula: "a = −g (down) − k |v − wind| (v − wind).  Without air on level ground: range = v² sin 2θ / g.",
    explain: (state) => {
      const field = battlefieldOf(state.field);
      const tank = state.tanks[0];
      const radians = (tank.angle * Math.PI) / 180;
      return [
        { label: "Your last setting", value: `${tank.angle.toFixed(0)}° at ${tank.power.toFixed(1)} m/s` },
        { label: "Level-ground range with no air", value: `${((tank.power ** 2 * Math.sin(2 * radians)) / WORLDS[field.world].gravity).toFixed(0)} m` },
        { label: "Gravity", value: `${WORLDS[field.world].gravity.toFixed(2)} m/s²` },
        { label: "Air and wind", value: windText(field) },
        { label: "Last flight time", value: state.flight ? `${state.flight.toFixed(1)} s` : "—" },
        { label: "Shells fired", value: `${state.shots}` },
      ];
    },
    assumptions: "The battle is flat, in one upright plane (the depth you see is scenery). The wind is steady and the same everywhere, shells don't spin or bounce, a blast removes a circle of soil and pushes no tank, and damage falls off evenly with distance. Tanks and shells are drawn larger than life, and flights on low-gravity worlds play at double speed.",
  },
  cosmetics: [
    { id: "blue", group: "Tank paint", title: "Blue", stars: 0, colour: "#2f6fe0" },
    { id: "green", group: "Tank paint", title: "Forest", stars: 8, colour: "#2f9457" },
    { id: "violet", group: "Tank paint", title: "Violet", stars: 18, colour: "#8056d6" },
    { id: "gold", group: "Tank paint", title: "Gold", stars: 27, colour: "#e0a91b" },
  ],
};
