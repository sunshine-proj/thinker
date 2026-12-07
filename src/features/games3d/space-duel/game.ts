import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/play3d/arcadeTypes";
import { NEW_SEARCH, SKILLS, advanceSearch, aimWithError, considered, searchDone, type Search } from "../../../game-engine/play3d/duel/opponent";
import { isComputer, otherSide, sideName, turnText, type Side } from "../../../game-engine/play3d/duel/turns";
import { POINTER_TAP, type GameDefinition3D, type Input3D, type MatchSetup, type PlanPoint, type Skill, type Sound3D } from "../../../game-engine/play3d/types";
import { bodiesAt, bodyHit, burn, circularSpeed, gravityAt, recoil, stepMover, type Attractor, type Mover } from "../../../physics/astronomy/spaceCombat";
import { ARENAS, arenaOf, type Arena, type ShipStart } from "./arenas";

/**
 * Space Duel (ROADMAP tasks 268–271): two spacecraft fight around planets and moons, turn by turn. While a turn is
 * being planned the clock stands still; thrust taps change the velocity at once, then firing (or coasting) runs the
 * clock. All motion comes from `src/physics/astronomy/spaceCombat.ts`. The play plane is flat: plan (x, y).
 */
export const FIXED_STEP = 1 / 60;
export const ARENA_RADIUS = 60;
export const SHIP_RADIUS = 1.8;
/** Mass of a ship without fuel or shells, kg. */
export const SHIP_MASS = 100;
export const SHELL_MASS = 4;
export const FUEL = 20;
export const FUEL_PER_BURN = 2;
export const EXHAUST_SPEED = 45;
export const FULL_HEALTH = 100;
export const SHELL_DAMAGE = 50;
export const MIN_SPEED = 4;
export const MAX_SPEED = 20;
export const SPEED_STEP = 0.5;
export const TURN_STEP = 2;
export const MAX_FLIGHT = 12;
export const COAST_SECONDS = 3;
export const GRAB_RADIUS = 6;
/** Shell speed (m/s) per metre pulled back. */
export const SPEED_PER_METRE = 1.2;
/** Playback runs at twice real time so long flights don't drag; the physics is unchanged. */
export const PLAYBACK = 2;

export interface Ship extends Mover {
  readonly motion: ShipStart["motion"];
  /** Degrees, 0 = +x. */
  readonly heading: number;
  /** Muzzle speed of the next shell, m/s. */
  readonly speed: number;
  readonly fuel: number;
  readonly shells: number;
  readonly health: number;
}

export interface DuelState {
  readonly match: MatchSetup | null;
  readonly arena: number;
  /** World clock, s: moons move with it. */
  readonly clock: number;
  readonly ships: readonly [Ship, Ship];
  readonly turn: Side;
  readonly phase: "aim" | "running" | "done";
  readonly shot: Mover | null;
  /** Seconds since this turn's clock started. */
  readonly flight: number;
  readonly trail: readonly PlanPoint[];
  readonly blast: { readonly x: number; readonly y: number; readonly age: number } | null;
  readonly aiming: boolean;
  readonly shots: number;
  readonly turns: number;
  readonly winner: Side | null;
  readonly message: string;
  readonly computer: { readonly search: Search; readonly wait: number } | null;
  readonly events: readonly Sound3D[];
}

const degrees = (value: number) => ((Math.round(value) % 360) + 360) % 360;
const radians = (value: number) => (value * Math.PI) / 180;

function startShip(start: ShipStart, bodies: readonly Attractor[], shells: number): Ship {
  let vx = start.vx ?? 0;
  let vy = start.vy ?? 0;
  if (start.motion === "orbit") {
    const center = bodies[0]!;
    const dx = start.x - center.x;
    const dy = start.y - center.y;
    const r = Math.hypot(dx, dy);
    const v = circularSpeed(center.mu, r);
    vx = (-dy / r) * v;
    vy = (dx / r) * v;
  }
  return { x: start.x, y: start.y, vx, vy, motion: start.motion, heading: degrees((start.heading * 180) / Math.PI), speed: 12, fuel: FUEL, shells, health: FULL_HEALTH };
}

export function createDuel(level: number, match?: MatchSetup): DuelState {
  const index = match ? match.arena : level;
  const arena = arenaOf(index);
  const mine = startShip(arena.ships[0], arena.bodies, match ? 99 : arena.shells);
  const theirs = startShip(arena.ships[1], arena.bodies, 99);
  return { match: match ?? null, arena: index, clock: 0, ships: [mine, theirs], turn: 0, phase: "aim", shot: null, flight: 0, trail: [], blast: null, aiming: false, shots: 0, turns: 0, winner: null, message: match ? turnText(match, 0) : arena.goal, computer: null, events: [] };
}

export const massOf = (ship: Ship): number => SHIP_MASS + ship.fuel + Math.min(ship.shells, 14) * SHELL_MASS;

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], at: PlanPoint, gain = 1, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect, at, gain, vibrate }].slice(-8);
}

const withShip = (state: DuelState, side: Side, ship: Ship): [Ship, Ship] => (side === 0 ? [ship, state.ships[1]] : [state.ships[0], ship]);

/** Whether this ship's owner never fires: the practice drones. */
export const isDrone = (state: Pick<DuelState, "match" | "arena">, side: Side): boolean => side === 1 && !state.match && arenaOf(state.arena).enemy === null;

export function thrust(state: DuelState): DuelState {
  const ship = state.ships[state.turn];
  if (state.phase !== "aim" || ship.fuel < FUEL_PER_BURN) return state;
  const moved = burn(ship, massOf(ship), FUEL_PER_BURN, EXHAUST_SPEED, radians(ship.heading));
  // After a burn the station-keeping is off: the ship is flying freely.
  const next: Ship = { ...ship, vx: moved.vx, vy: moved.vy, fuel: ship.fuel - FUEL_PER_BURN, motion: "drift" };
  return { ...state, ships: withShip(state, state.turn, next), message: `Thrust! Speed is now ${Math.hypot(next.vx, next.vy).toFixed(1)} m/s.`, events: sound(state.events, "pop", ship, 0.7, 20) };
}

export function fire(state: DuelState, heading: number, speed: number): DuelState {
  const ship = state.ships[state.turn];
  if (state.phase !== "aim" || ship.shells < 1) return state;
  const angle = radians(heading);
  const strength = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const result = recoil(ship, massOf(ship), SHELL_MASS, strength, angle);
  // A held station absorbs its own recoil; a free ship is pushed back.
  const after: Ship = { ...ship, heading, speed: strength, shells: ship.shells - 1, ...(ship.motion === "hold" ? {} : { vx: result.ship.vx, vy: result.ship.vy }) };
  const shot: Mover = { ...result.shell, x: ship.x + Math.cos(angle) * (SHIP_RADIUS + 0.4), y: ship.y + Math.sin(angle) * (SHIP_RADIUS + 0.4), ...(ship.motion === "hold" ? { vx: Math.cos(angle) * strength, vy: Math.sin(angle) * strength } : {}) };
  const who = sideName(state.match, state.turn);
  return { ...state, ships: withShip(state, state.turn, after), phase: "running", shot, flight: 0, trail: [{ x: shot.x, y: shot.y }], blast: null, aiming: false, shots: state.shots + 1, computer: null, message: `${who === "You" ? "You fire" : `${who} fires`}!`, events: sound(state.events, "whoosh", ship, 1, 30) };
}

export function coast(state: DuelState): DuelState {
  if (state.phase !== "aim") return state;
  return { ...state, phase: "running", shot: null, flight: 0, trail: [], blast: null, aiming: false, computer: null, message: "Coasting…" };
}

interface World {
  readonly clock: number;
  readonly ships: readonly [Ship, Ship];
  readonly shot: Mover | null;
  readonly flight: number;
}

export interface Outcome {
  /** Ship struck by the shell. */
  readonly struck: Side | null;
  /** The shell is gone, whatever happened to it. */
  readonly spent: "ship" | "body" | "lost" | "time" | null;
  /** Ships that crashed into a body or drifted out of the arena during this step. */
  readonly wrecked: readonly Side[];
}

/** One step of everything that moves. Used by play, by the computer's search and by the predicted path. */
export function advanceWorld(arena: Arena, world: World, dt: number): World & Outcome {
  const time = world.clock;
  const placed = bodiesAt(arena.bodies, time + dt);
  const wrecked: Side[] = [];
  const ships = world.ships.map((ship, side) => {
    if (ship.motion === "hold" || ship.health === 0) return ship;
    const moved = { ...ship, ...stepMover(ship, arena.bodies, time, dt) };
    if (bodyHit(moved.x, moved.y, placed) >= 0 || Math.hypot(moved.x, moved.y) > ARENA_RADIUS) {
      wrecked.push(side as Side);
      return { ...moved, health: 0 };
    }
    return moved;
  }) as unknown as [Ship, Ship];
  const flight = world.flight + dt;
  let shot = world.shot;
  let struck: Side | null = null;
  let spent: Outcome["spent"] = null;
  if (shot) {
    shot = stepMover(shot, arena.bodies, time, dt);
    for (const side of [0, 1] as const) {
      // A shell cannot hit anything in the first moments after leaving the barrel.
      if (flight > 0.4 && Math.hypot(shot.x - ships[side].x, shot.y - ships[side].y) <= SHIP_RADIUS) struck = side;
    }
    if (struck !== null) spent = "ship";
    else if (bodyHit(shot.x, shot.y, placed) >= 0) spent = "body";
    else if (Math.hypot(shot.x, shot.y) > ARENA_RADIUS) spent = "lost";
    else if (flight >= MAX_FLIGHT) spent = "time";
  }
  return { clock: time + dt, ships, shot, flight, struck, spent, wrecked };
}

/** How close a shot comes to the other ship, without changing the game: negative distance, or +1000 for a hit. */
export function simulateShot(state: DuelState, heading: number, speed: number): { readonly hit: Side | null; readonly closest: number; readonly path: readonly PlanPoint[] } {
  const fired = fire({ ...state, events: [] }, heading, speed);
  if (!fired.shot) return { hit: null, closest: Infinity, path: [] };
  const arena = arenaOf(state.arena);
  const target = otherSide(state.turn);
  let world: World = fired;
  let closest = Infinity;
  const path: PlanPoint[] = [{ x: fired.shot.x, y: fired.shot.y }];
  for (let i = 1; ; i += 1) {
    const next = advanceWorld(arena, world, FIXED_STEP);
    const shot = next.shot!;
    closest = Math.min(closest, Math.hypot(shot.x - next.ships[target].x, shot.y - next.ships[target].y));
    if (i % 4 === 0) path.push({ x: shot.x, y: shot.y });
    if (next.spent) return { hit: next.struck, closest, path };
    world = next;
  }
}

function endTurn(state: DuelState): DuelState {
  const [mine, theirs] = state.ships;
  let winner: Side | null = null;
  let message = state.message;
  if (mine.health === 0 || theirs.health === 0) winner = mine.health === 0 && theirs.health === 0 ? otherSide(state.turn) : mine.health === 0 ? 1 : 0;
  else if (!state.match && state.turn === 0 && mine.shells === 0) {
    winner = 1;
    message = `${message} That was your last shell.`;
  }
  if (winner !== null) return { ...state, phase: "done", winner, message };
  const other = otherSide(state.turn);
  const turn = isDrone(state, other) ? state.turn : other;
  return { ...state, turn, turns: state.turns + 1, phase: "aim", shot: null, message: `${message} ${turnText(state.match, turn)}.` };
}

function runStep(state: DuelState, dt: number): DuelState {
  const arena = arenaOf(state.arena);
  let next = state;
  for (let i = 0; i < PLAYBACK; i += 1) {
    const result = advanceWorld(arena, next, dt);
    const ships = result.struck === null ? result.ships : (result.ships.map((ship, side) => (side === result.struck ? { ...ship, health: Math.max(0, ship.health - SHELL_DAMAGE) } : ship)) as unknown as [Ship, Ship]);
    const trail = result.shot ? [...next.trail, { x: result.shot.x, y: result.shot.y }].slice(-720) : next.trail;
    next = { ...next, clock: result.clock, ships, flight: result.flight, shot: result.spent ? null : result.shot, trail };
    for (const side of result.wrecked) {
      const who = sideName(state.match, side);
      next = { ...next, message: `${who === "You" ? "Your ship was" : `${who}'s ship was`} lost: it hit a world or drifted away.`, events: sound(next.events, "splash", ships[side], 1, 80), blast: { x: ships[side].x, y: ships[side].y, age: 0 } };
    }
    if (result.spent) {
      const at = result.shot!;
      const target = next.ships[otherSide(state.turn)];
      const text =
        result.struck !== null
          ? `${result.struck === state.turn ? "The shell came round and hit its own ship" : "Hit"}! ${SHELL_DAMAGE} damage.`
          : result.spent === "body"
            ? "The shell crashed into a world."
            : `Missed by ${Math.max(0, Math.hypot(at.x - target.x, at.y - target.y) - SHIP_RADIUS).toFixed(0)} m${result.spent === "lost" ? " and flew away" : ""}.`;
      next = { ...next, message: text, blast: { x: at.x, y: at.y, age: 0 }, events: sound(next.events, result.struck !== null ? "splash" : "bounce", at, 1, result.struck !== null ? 80 : undefined) };
    }
    const shipsLost = next.ships.some((ship) => ship.health === 0);
    const finished = next.shot === null && (next.trail.length > 0 || next.flight >= COAST_SECONDS);
    if (shipsLost || finished) return endTurn(next);
  }
  return next;
}

// ---------- the computer ----------

export const HEADINGS = Array.from({ length: 90 }, (_, i) => i * 4);
export const SPEEDS = [7, 10, 13, 16, 19] as const;
export const CANDIDATES = Object.freeze(SPEEDS.flatMap((speed) => HEADINGS.map((heading) => ({ heading, speed }))));

export const skillOf = (state: Pick<DuelState, "match" | "arena">): Skill => state.match?.skill ?? arenaOf(state.arena).enemy ?? "easy";

function scoreCandidate(state: DuelState, candidate: { heading: number; speed: number }): number {
  const result = simulateShot(state, candidate.heading, candidate.speed);
  if (result.hit === otherSide(state.turn)) return 100;
  return result.hit === state.turn ? -500 : -result.closest;
}

function computerStep(state: DuelState, dt: number): DuelState {
  const skill = skillOf(state);
  const computer = state.computer ?? { search: NEW_SEARCH, wait: 0 };
  const indices = considered(CANDIDATES.length, skill);
  const search = advanceSearch(computer.search, indices, (i) => scoreCandidate(state, CANDIDATES[i]!), 4);
  const wait = computer.wait + dt;
  if (!searchDone(search, indices) || wait < SKILLS[skill].thinkSeconds) return { ...state, computer: { search, wait }, message: "The computer is taking aim…" };
  const chosen = CANDIDATES[search.best]!;
  const noisy = aimWithError(radians(chosen.heading), chosen.speed, skill, state.arena * 131 + state.turns * 17 + 3);
  // Its first shots are wilder; it finds its range as the fight goes on.
  const spread = Math.max(1, 3 - state.turns * 0.5);
  const heading = chosen.heading + ((noisy.angle * 180) / Math.PI - chosen.heading) * spread;
  return fire(state, degrees(heading), chosen.speed + (noisy.power - chosen.speed) * spread);
}

// ---------- the player ----------

function aimStep(state: DuelState, input: Input3D): DuelState {
  const ship = state.ships[state.turn];
  let { heading, speed } = ship;
  let { aiming } = state;
  if (input.pressed.has("turn-left")) heading += TURN_STEP;
  if (input.pressed.has("turn-right")) heading -= TURN_STEP;
  if (input.pressed.has("harder")) speed += SPEED_STEP;
  if (input.pressed.has("softer")) speed -= SPEED_STEP;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_TAP) && pointer?.ground) heading = (Math.atan2(pointer.ground.y - ship.y, pointer.ground.x - ship.x) * 180) / Math.PI;
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed) aiming = true;
  let go = input.pressed.has("fire");
  if (aiming) {
    const dx = pointer?.ground ? ship.x - pointer.ground.x : 0;
    const dy = pointer?.ground ? ship.y - pointer.ground.y : 0;
    const pull = Math.hypot(dx, dy);
    if (pointer?.ground && pull > 2) {
      heading = (Math.atan2(dy, dx) * 180) / Math.PI;
      speed = Math.round((pull * SPEED_PER_METRE) / SPEED_STEP) * SPEED_STEP;
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      aiming = false;
      if (pull > 3) go = true;
    }
  }
  heading = degrees(heading);
  speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const changed = heading !== ship.heading || speed !== ship.speed;
  let next: DuelState = { ...state, aiming, ships: changed ? withShip(state, state.turn, { ...ship, heading, speed }) : state.ships };
  if (input.pressed.has("thrust")) next = thrust(next);
  if (go) return fire(next, heading, speed);
  return input.pressed.has("coast") ? coast(next) : next;
}

export function stepDuel(state: DuelState, input: Input3D, dt: number): DuelState {
  if (state.phase === "done") return state;
  const blast = state.blast && state.blast.age < 1.5 ? { ...state.blast, age: state.blast.age + dt } : state.blast;
  const current = blast === state.blast ? state : { ...state, blast };
  if (current.phase === "running") return runStep(current, dt);
  return isComputer(current.match, current.turn) ? computerStep(current, dt) : aimStep(current, input);
}

export function duelVerdict(state: DuelState) {
  if (state.phase !== "done") return { status: "playing" as const, message: state.message };
  const winner = state.winner ?? 1;
  const name = sideName(state.match, winner);
  const headline = name === "You" ? "You win the duel!" : `${name === "Computer" ? "The red ship" : name} wins the duel.`;
  return { status: winner === 0 || state.match?.opponent === "player" ? ("won" as const) : ("lost" as const), message: `${headline} ${state.message}` };
}

/** Seconds of the shot shown by the predicted path: shorter on later levels. */
export const previewSeconds = (level: number, match: boolean): number => (match ? 1.2 : Math.max(0.8, 4 - level * 0.35));

export function aimPath(state: DuelState, level: number): readonly PlanPoint[] {
  if (state.phase !== "aim" || isComputer(state.match, state.turn)) return [];
  const ship = state.ships[state.turn];
  if (ship.shells < 1) return [];
  const { path } = simulateShot(state, ship.heading, ship.speed);
  return path.slice(0, Math.ceil(previewSeconds(level, state.match !== null) / (4 * FIXED_STEP)));
}

const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);

export function restoreDuel(data: unknown): DuelState | null {
  const state = data as Partial<DuelState> | null;
  if (!state?.match || !finite(state.arena) || !finite(state.clock) || state.phase !== "aim" || (state.turn !== 0 && state.turn !== 1)) return null;
  if (!Array.isArray(state.ships) || state.ships.length !== 2 || !Array.isArray(state.events)) return null;
  if (!state.ships.every((ship) => [ship?.x, ship?.y, ship?.vx, ship?.vy, ship?.heading, ship?.speed, ship?.fuel, ship?.shells, ship?.health].every(finite))) return null;
  return { ...(state as DuelState), computer: null, aiming: false, blast: null, shot: null, trail: [] };
}

const pull = (state: DuelState, side: Side) => {
  const ship = state.ships[side];
  const { ax, ay } = gravityAt(ship.x, ship.y, bodiesAt(arenaOf(state.arena).bodies, state.clock));
  return Math.hypot(ax, ay);
};

export const spaceDuel: GameDefinition3D<DuelState> = {
  id: "space-duel",
  title: "Space Duel",
  worldId: "astronomy",
  host: "nova",
  music: "space",
  howToPlay: "Press on your ship and pull back to aim and fire, or tap anywhere to turn towards it. Thrust changes your speed; Coast lets time run without firing. Keys: Left and Right turn, Up and Down set the shell speed, T thrusts, W coasts, Space fires.",
  levels: ARENAS.map((arena) => ({ id: arena.id, title: arena.title, goal: arena.goal })),
  match: { summary: "Take turns firing until one ship is disabled. Shells curve under gravity.", arenas: ARENAS.map((arena) => arena.title) },
  actions: [
    { id: "turn-left", label: "⟲ Turn", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "turn-right", label: "⟳ Turn", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "softer", label: "− Speed", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "harder", label: "+ Speed", keys: ["ArrowUp"], touchButton: true },
    { id: "thrust", label: "Thrust", keys: ["t", "T"], touchButton: true },
    { id: "coast", label: "Coast", keys: ["w", "W"], touchButton: true },
    { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true },
  ],
  available: (state, action) => state.phase === "aim" && !isComputer(state.match, state.turn) && (action !== "thrust" || state.ships[state.turn].fuel >= FUEL_PER_BURN),
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createDuel,
  step: stepDuel,
  verdict: duelVerdict,
  stars: (state) => (state.ships[0].health === FULL_HEALTH && state.shots <= 6 ? 3 : state.ships[0].health >= SHELL_DAMAGE ? 2 : 1),
  hud: (state) => {
    const ship = state.ships[state.turn];
    return { meter: { label: "Fuel", value: ship.fuel / FUEL, text: `${ship.fuel} kg` } };
  },
  pills: (state) => {
    const ship = state.ships[state.turn];
    return [
      `${sideName(state.match, 0)} ♥${state.ships[0].health} · ${sideName(state.match, 1)} ♥${state.ships[1].health}`,
      `${turnText(state.match, state.turn)}${state.match ? "" : ` · ${state.ships[0].shells} shells left`}`,
      `Heading ${ship.heading}° · shell ${ship.speed.toFixed(1)} m/s`,
    ];
  },
  describe: (state) => {
    const arena = arenaOf(state.arena);
    const [mine, theirs] = state.ships;
    const worlds = bodiesAt(arena.bodies, state.clock);
    const bearing = (Math.atan2(theirs.y - mine.y, theirs.x - mine.x) * 180) / Math.PI;
    return `${arena.title}. ${worlds.length === 0 ? "Empty space." : `${worlds.length} ${worlds.length === 1 ? "world" : "worlds"}: ${worlds.map((body) => `radius ${body.radius} metres at ${body.x.toFixed(0)}, ${body.y.toFixed(0)}`).join("; ")}.`} Your ship at ${mine.x.toFixed(0)}, ${mine.y.toFixed(0)}, health ${mine.health}. The other ship is ${Math.hypot(theirs.x - mine.x, theirs.y - mine.y).toFixed(0)} metres away at bearing ${degrees(bearing)} degrees, health ${theirs.health}. Heading ${state.ships[state.turn].heading} degrees.`;
  },
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => {
    if (state.phase !== "aim" || isComputer(state.match, state.turn)) return false;
    const ship = state.ships[state.turn];
    return Math.hypot(ground.x - ship.x, ground.y - ship.y) <= GRAB_RADIUS;
  },
  // Both ships stay in view: the camera frames the point between them and backs off as they separate.
  focus: (state) => {
    const [a, b] = state.ships;
    const points = state.shot ? [a, b, state.shot] : [a, b];
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 1.6, 30);
    return { target: { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, height: 0 }, heading: Math.PI / 2, pitch: 1.25, range: span / 2.4, moving: state.phase === "running" };
  },
  framing: () => ({ center: { x: 0, y: 0, height: 0 }, radius: 38, heading: Math.PI / 2, pitch: 1.35 }),
  overviewLabel: "Whole arena",
  controlHint: (state, level) => {
    if (level !== 0 || state.match || state.shots > 0 || state.aiming) return null;
    const ship = state.ships[0];
    return { text: "Press your ship, pull back, let go!", from: { x: ship.x, y: ship.y }, to: { x: ship.x - 9 * Math.cos(radians(ship.heading)), y: ship.y - 9 * Math.sin(radians(ship.heading)) } };
  },
  aimPreview: aimPath,
  hint: (level) => arenaOf(level).hint,
  scienceView: (state) => {
    const ship = state.ships[state.turn];
    const shot = state.shot;
    return [
      { label: "Ship speed", value: `${Math.hypot(ship.vx, ship.vy).toFixed(2)} m/s` },
      { label: "Pull on ship", value: `${pull(state, state.turn).toFixed(2)} m/s²` },
      { label: "Ship mass", value: `${massOf(ship)} kg` },
      { label: "Shell speed", value: shot ? `${Math.hypot(shot.vx, shot.vy).toFixed(2)} m/s` : "—" },
      { label: "Clock", value: `${state.clock.toFixed(1)} s` },
    ];
  },
  // Lost levels replay the last shot too, to show what went wrong.
  worthReplaying: (state) => state.match === null && state.shots > 0 && duelVerdict(state).status !== "playing",
  replayKey: (state) => state.shots,
  checkpoint: (state) => (state.phase === "aim" ? state.turns : state.turns - 1),
  restore: restoreDuel,
  science: {
    idea: "In space nothing slows you down: a ship or shell keeps moving unless something pushes or pulls it. Gravity bends every path towards each world. Go fast enough sideways and you keep falling around the world: that is an orbit. A close pass swings a path round: a gravity slingshot.",
    formula: "a = Σ G M / r² (towards each world).  Orbit speed v = √(GM / r).  Thrust Δv = v_e ln(m₀ / m₁).  Recoil: m_ship Δv_ship = −m_shell Δv_shell.",
    explain: (state) => {
      const ship = state.ships[0];
      const kick = (SHELL_MASS / massOf(ship)) * ship.speed;
      return [
        { label: "Shells fired", value: `${state.shots}` },
        { label: "Your last shell speed", value: `${ship.speed.toFixed(1)} m/s` },
        { label: "Recoil of a free ship", value: `${kick.toFixed(2)} m/s` },
        { label: "One thrust burn", value: `${(EXHAUST_SPEED * Math.log(massOf(ship) / (massOf(ship) - FUEL_PER_BURN))).toFixed(2)} m/s` },
        { label: "Fuel left", value: `${ship.fuel} kg` },
        { label: "Time flown", value: `${state.clock.toFixed(1)} s` },
      ];
    },
    assumptions: "A miniature, flat solar system: worlds are small but pull strongly enough that orbits take seconds. Planets stand still and moons circle on fixed orbits, because ships are too light to move them. Burns and shots are instant, the clock stops while a turn is planned, held stations absorb their own recoil until their first burn, and flights play at double speed. A hit removes health; nobody is hurt.",
  },
  cosmetics: [
    { id: "teal", group: "Ship paint", title: "Teal", stars: 0, colour: "#19b5b0" },
    { id: "violet", group: "Ship paint", title: "Violet", stars: 8, colour: "#8056d6" },
    { id: "lime", group: "Ship paint", title: "Lime", stars: 18, colour: "#7cc43a" },
    { id: "gold", group: "Ship paint", title: "Gold", stars: 27, colour: "#e0a91b" },
  ],
};
