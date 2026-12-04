import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  SOLAR_MASS,
  calculateHoleCircularSpeed,
  calculateHoleEscapeSpeed,
  calculateHolePull,
  calculateMassFromSchwarzschildRadius,
  calculateRelativisticEscapeSpeed,
  calculateShipClockRate,
  stepShip,
  type HoleSpec,
  type ShipState,
} from "../../../physics/astronomy";
import { OBSERVATIONS, OBSERVATION_LEVELS, createObservatory, explainObservatory, formatSetting, stepObservatory, type Observation, type ObservatoryState } from "./observatory";

/**
 * Black Hole Courier (ROADMAP task 198). Fly parcels from the base to beacons near a black hole and back. Gravity
 * follows the pseudo-Newtonian potential Φ = −GM/(r − r_s) (src/physics/astronomy/blackHoleFlight.ts), so the
 * last stable orbit is at 3 r_s and nothing comes back from inside r_s. Every clock near the hole ticks slower,
 * by √(1 − r_s/r), and a fast ship's clock slower again by √(1 − v²/c²): beacons' clocks fall behind the base clock,
 * and so does yours. Deadlines are on the base clock, the one the customers watch.
 *
 * The last three levels, taken over from Black Hole Explorer (ROADMAP task 302), measure a real black hole
 * (`observatory.ts`).
 *
 * Game units on the flying levels: stage pixels and seconds, with r_s = 40 px and c = 200 px/s. Time is not sped up, so this hole behaves
 * like a real one of about 20 000 Suns; only the rocket is impossibly strong.
 */

export const HOLE: HoleSpec = Object.freeze({ rs: 40, c: 200 });
export const CENTRE = Object.freeze({ x: 560, y: 280 });
export const BASE = Object.freeze({ x: -440, y: 0 });
export const THRUST = 280;
/** The engine can't push the ship faster than this (0.3 c); falling can. */
export const ENGINE_MAX_SPEED = 0.3 * HOLE.c;
export const TOUCH = 22;
/**
 * The base is 11 r_s from the hole, not infinitely far, so its own clock ticks at √(1 − 1/11) ≈ 0.95 of a clock far
 * away. Deadlines and "younger" are measured on the base's clock; `time` in the state is far-away time.
 */
export const BASE_RATE = calculateShipClockRate(HOLE, Math.hypot(BASE.x, BASE.y), 0);
export const baseClock = (time: number): number => BASE_RATE * time;
export const DOCK = 30;

export interface Beacon {
  readonly name: string;
  /** Where it is, in units of r_s from the hole, and its angle (degrees, anticlockwise from the right). */
  readonly r: number;
  readonly angle: number;
  /** Beacons on a circular orbit move anticlockwise; the rest are held still by their rockets. */
  readonly orbiting?: boolean;
}

export interface CourierLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly beacons: readonly Beacon[];
  /** Base-clock seconds to deliver everything and dock back at base. */
  readonly deadline: number;
  readonly fuel: number;
  /** Seconds the ship's clock must fall behind the base clock by the time you dock. */
  readonly younger?: number;
}

export const COURIER_LEVELS: readonly CourierLevel[] = Object.freeze([
  { id: "first-parcel", title: "First parcel", goal: "Fly the parcel to the beacon and come back to base. Don't fall in!", beacons: [{ name: "Beacon A", r: 6, angle: 180 }], deadline: 30, fuel: 1200 },
  { id: "clock-tower", title: "Clock tower", goal: "The clock tower beacon sits close to the hole. Watch its clock tick slowly!", beacons: [{ name: "Clock tower", r: 3.5, angle: 90 }], deadline: 40, fuel: 2000 },
  { id: "two-stops", title: "Two stops", goal: "Two parcels: first the lower beacon, then the upper one, then home.", beacons: [{ name: "Low beacon", r: 5, angle: 250 }, { name: "High beacon", r: 3.25, angle: 110 }], deadline: 55, fuel: 2600 },
  { id: "come-back-younger", title: "Come back younger", goal: "Deliver to the deep beacon, stay docked a while, and come home with your clock 3 seconds behind the base clock.", beacons: [{ name: "Deep beacon", r: 2.6, angle: 180 }], deadline: 60, fuel: 2400, younger: 3 },
  { id: "moving-station", title: "Moving station", goal: "This station orbits the hole faster than your engine can go. Wait on its path and let it come to you!", beacons: [{ name: "Orbit station", r: 4, angle: 120, orbiting: true }], deadline: 45, fuel: 2600 },
  { id: "far-side", title: "Far side", goal: "The beacon is behind the black hole. Fly round it, not through it!", beacons: [{ name: "Far beacon", r: 3.75, angle: 0 }], deadline: 50, fuel: 3000 },
  { id: "low-fuel", title: "Low fuel", goal: "Hardly any fuel! Let gravity pull you in, and only brake at the end.", beacons: [{ name: "Beacon L", r: 3, angle: 180 }], deadline: 40, fuel: 800 },
  { id: "grand-tour", title: "Grand tour", goal: "Three parcels, then home at least 3.5 seconds younger than the base crew. Where do clocks tick slowest?", beacons: [{ name: "Beacon 1", r: 4.5, angle: 210 }, { name: "Beacon 2", r: 2.6, angle: 270 }, { name: "Beacon 3", r: 3.5, angle: 60 }], deadline: 75, fuel: 4500, younger: 3.5 },
]);

export const courierLevelOf = (level: number): CourierLevel => COURIER_LEVELS[Math.min(COURIER_LEVELS.length - 1, Math.max(0, level))] as CourierLevel;

/** The observatory level at this index, or null on the flying levels. */
export const observationOf = (level: number): Observation | null => OBSERVATION_LEVELS[level - COURIER_LEVELS.length] ?? null;

const DEG = Math.PI / 180;
export const toStage = (x: number, y: number) => ({ x: CENTRE.x + x, y: CENTRE.y - y });
const fromStage = (x: number, y: number) => ({ x: x - CENTRE.x, y: CENTRE.y - y });

/** A beacon's position, velocity and clock rate at base time t. */
export function beaconAt(beacon: Beacon, time: number) {
  const r = beacon.r * HOLE.rs;
  const speed = beacon.orbiting ? calculateHoleCircularSpeed(HOLE, r) : 0;
  const angle = beacon.angle * DEG + (speed / r) * time;
  return { x: r * Math.cos(angle), y: r * Math.sin(angle), vx: -speed * Math.sin(angle), vy: speed * Math.cos(angle), rate: calculateShipClockRate(HOLE, r, speed) };
}

export interface CourierState {
  readonly observatory: ObservatoryState | null;
  /** Observatory tests used. */
  readonly tests: number;
  readonly observed: boolean;
  readonly ship: ShipState;
  readonly time: number;
  readonly delivered: number;
  readonly fuelUsed: number;
  readonly thrusting: { readonly ax: number; readonly ay: number } | null;
  /** The beacon holding the ship (a beacon catches a coasting ship; firing the engines lets go). */
  readonly dockedAt: number | null;
  /** The beacon just left: it can't catch the ship again until the ship has flown out of its reach. */
  readonly leaving: number | null;
  readonly fellIn: boolean;
  readonly lost: boolean;
  readonly docked: boolean;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createCourier(level: number): CourierState {
  const observation = observationOf(level);
  return { observatory: observation && createObservatory(observation), tests: 0, observed: false, ship: { x: BASE.x + 26, y: BASE.y, vx: 0, vy: 0, tau: 0 }, time: 0, delivered: 0, fuelUsed: 0, thrusting: null, dockedAt: null, leaving: null, fellIn: false, lost: false, docked: false, trail: [], message: observation ? observation.goal : courierLevelOf(level).goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: CourierState["events"], effect: SoundEffect): CourierState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** The thrust the controls ask for: towards a held finger, or the arrow keys' directions. */
function wantedThrust(input: ArcadeInput, ship: ShipState): { ax: number; ay: number } | null {
  let dx = (input.held.has("right") ? 1 : 0) - (input.held.has("left") ? 1 : 0);
  let dy = (input.held.has("up") ? 1 : 0) - (input.held.has("down") ? 1 : 0);
  if (dx === 0 && dy === 0 && input.pointer?.down) {
    const at = fromStage(input.pointer.x, input.pointer.y);
    dx = at.x - ship.x;
    dy = at.y - ship.y;
    if (Math.hypot(dx, dy) < 6) return null;
  }
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  return { ax: (THRUST * dx) / length, ay: (THRUST * dy) / length };
}

function stepLab(state: CourierState, observation: Observation, input: ArcadeInput, dt: number): CourierState {
  const step = stepObservatory(observation, state.observatory!, input, dt, state.tests < OBSERVATIONS);
  let { tests, observed, message, events, fx, emissions } = state;
  if (step.tested) {
    tests += 1;
    observed = step.tested.ok;
    message = step.tested.message;
    events = addEvent(events, observed ? "win" : "lose");
    if (observed) {
      emissions += 1;
      fx = emitParticles(fx, { x: 480, y: 220, count: 30, speed: 170, life: 1.4, size: 7, colours: ["#ffd23f", "#ffffff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919));
    }
  }
  return { ...state, observatory: step.observatory, tests, observed, message, events, time: state.time + dt, fx: stepParticles(fx, dt, 0, 1.2), emissions };
}

export function stepCourier(state: CourierState, input: ArcadeInput, dt: number, level: number): CourierState {
  const observation = observationOf(level);
  if (observation) return stepLab(state, observation, input, dt);
  const entry = courierLevelOf(level);
  if (state.fellIn || state.lost || state.docked || baseClock(state.time) >= entry.deadline) return { ...state, time: state.time + dt, fx: stepParticles(state.fx, dt, 0, 1.2) };
  let { delivered, fuelUsed, message, events, fx, emissions, dockedAt, leaving } = state;
  let thrust = fuelUsed < entry.fuel ? wantedThrust(input, state.ship) : null;
  const time = state.time + dt;
  // Held by a beacon: the ship moves with it and its clock ticks at the beacon's rate, until the engines fire.
  if (dockedAt !== null && !thrust) {
    const spot = beaconAt(entry.beacons[dockedAt] as Beacon, time);
    const ship = { x: spot.x, y: spot.y, vx: spot.vx, vy: spot.vy, tau: state.ship.tau + spot.rate * dt };
    return { ...state, ship, time, thrusting: null, fx: stepParticles(fx, dt, 0, 1.2) };
  }
  if (dockedAt !== null) leaving = dockedAt;
  dockedAt = null;
  // The engine stops pushing forwards at its top speed (it can still brake or turn).
  if (thrust) {
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    const forward = (thrust.ax * state.ship.vx + thrust.ay * state.ship.vy) / Math.max(speed, 1e-9);
    if (speed >= ENGINE_MAX_SPEED && forward > 0) {
      thrust = { ax: thrust.ax - (forward * state.ship.vx) / speed, ay: thrust.ay - (forward * state.ship.vy) / speed };
    }
    fuelUsed = Math.min(entry.fuel, fuelUsed + Math.hypot(thrust.ax, thrust.ay) * dt);
  }
  const step = stepShip(HOLE, state.ship, thrust ?? { ax: 0, ay: 0 }, dt);
  let ship = step.ship;
  let fellIn = false;
  let lost = false;
  let docked = false;
  if (step.fellIn) {
    fellIn = true;
    message = "Fell through the event horizon! Nothing comes back out, not even light.";
    events = addEvent(events, "lose");
  } else {
    const at = toStage(ship.x, ship.y);
    if (at.x < -30 || at.x > STAGE_WIDTH + 30 || at.y < -30 || at.y > STAGE_HEIGHT + 30) {
      lost = true;
      message = "Lost in deep space! Keep the ship on the map.";
      events = addEvent(events, "lose");
    }
  }
  const beacon = entry.beacons[delivered];
  if (!fellIn && !lost && beacon) {
    const spot = beaconAt(beacon, time);
    if (Math.hypot(ship.x - spot.x, ship.y - spot.y) <= TOUCH) {
      delivered += 1;
      events = addEvent(events, "catch");
      emissions += 1;
      const stage = toStage(spot.x, spot.y);
      fx = emitParticles(fx, { x: stage.x, y: stage.y, count: 16, speed: 120, life: 1, size: 6, colours: ["#3ed6a5", "#ffd23f", "#ffffff"], shape: "star" }, createRandom(emissions * 7919 + level));
      message = delivered < entry.beacons.length ? `Delivered to ${beacon.name}! Its clock reads ${(spot.rate * time).toFixed(1)} s; the base clock ${baseClock(time).toFixed(1)} s.` : `Delivered! Its clock reads ${(spot.rate * time).toFixed(1)} s while the base clock reads ${baseClock(time).toFixed(1)} s. Now home!`;
    }
  }
  const touching = entry.beacons.map((candidate) => {
    const spot = beaconAt(candidate, time);
    return Math.hypot(ship.x - spot.x, ship.y - spot.y) <= TOUCH;
  });
  if (leaving !== null && !touching[leaving]) leaving = null;
  if (!fellIn && !lost && !thrust) {
    const catcher = touching.findIndex((touch, index) => touch && index !== leaving);
    if (catcher >= 0) {
      const spot = beaconAt(entry.beacons[catcher] as Beacon, time);
      dockedAt = catcher;
      ship = { ...ship, x: spot.x, y: spot.y, vx: spot.vx, vy: spot.vy };
      if (catcher !== state.dockedAt) message = `${message.startsWith("Delivered") ? `${message} ` : ""}Docked: the beacon holds you. Fire the engines to leave.`;
    }
  }
  if (!fellIn && !lost && delivered >= entry.beacons.length && Math.hypot(ship.x - BASE.x, ship.y - BASE.y) <= DOCK) {
    const behind = baseClock(time) - ship.tau;
    if (entry.younger === undefined || behind >= entry.younger) {
      docked = true;
      events = addEvent(events, "win");
    } else message = `Home, but your clock is only ${behind.toFixed(1)} s behind the base clock. Go deeper, and stay a while!`;
  }
  const trail = [...state.trail, { x: ship.x, y: ship.y }].slice(-120);
  return { observatory: null, tests: 0, observed: false, ship, time, delivered, fuelUsed, thrusting: thrust, dockedAt, leaving, fellIn, lost, docked, trail, message, fx: stepParticles(fx, dt, 0, 1.2), emissions, events };
}

function verdict(state: CourierState, level: number) {
  if (state.observatory) {
    if (state.observed) return { status: "won" as const, message: state.message };
    if (state.tests >= OBSERVATIONS) return { status: "lost" as const, message: `Out of tests. ${state.message}` };
    return { status: "playing" as const, message: state.message };
  }
  const entry = courierLevelOf(level);
  const behind = clockLag(state);
  if (state.docked) return { status: "won" as const, message: `Home with ${entry.beacons.length > 1 ? "every parcel" : "the parcel"} delivered at ${baseClock(state.time).toFixed(1)} s on the base clock. Your clock says ${state.ship.tau.toFixed(1)} s: you are ${behind.toFixed(1)} s younger!` };
  if (state.fellIn || state.lost) return { status: "lost" as const, message: state.message };
  if (baseClock(state.time) >= entry.deadline) return { status: "lost" as const, message: `Too late! The base clock reached ${entry.deadline} s. (Your own clock said only ${state.ship.tau.toFixed(1)} s, but the customers watch the base clock.)` };
  return { status: "playing" as const, message: state.message };
}

/** How far the ship's clock has fallen behind the base clock, s. */
export const clockLag = (state: CourierState): number => baseClock(state.time) - state.ship.tau;

/** The deepest beacon on the route: where a clock ticks slowest. */
export function deepestBeacon(level: number): Beacon {
  return [...courierLevelOf(level).beacons].sort((a, b) => a.r - b.r)[0] as Beacon;
}

export const blackHoleCourier: ArcadeRules<CourierState> = {
  id: "black-hole-courier",
  title: "Black Hole Courier",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Hold your finger (or the mouse) where you want to push the rocket, or hold the arrow keys to fire the engines that way. Touch each beacon in order (a beacon holds you until you fire again), then fly home to the base before the base clock runs out. On the observatory levels drag on the stage to change your value (← → finely, ↑ ↓ faster), then press Test it! (Space).",
  levels: [...COURIER_LEVELS, ...OBSERVATION_LEVELS].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "left", label: "Fire left", keys: ["ArrowLeft", "a"], hold: true },
    { id: "right", label: "Fire right", keys: ["ArrowRight", "d"], hold: true },
    { id: "up", label: "Fire up", keys: ["ArrowUp", "w"], hold: true },
    { id: "down", label: "Fire down", keys: ["ArrowDown", "s"], hold: true },
    { id: "test", label: "Test it!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Which clock on your route will tick the slowest? Tap that beacon.",
    start: { x: 300, y: 270 },
    goodWithin: 30,
    answer: (_state, level) => {
      const spot = beaconAt(deepestBeacon(level), 0);
      return toStage(spot.x, spot.y);
    },
    applies: (level) => !observationOf(level),
  },
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createCourier,
  step: stepCourier,
  verdict,
  stars: (state, level, goodGuess) => Math.min(3, ((state.observatory ? state.tests === 1 : state.fuelUsed <= 0.75 * courierLevelOf(level).fuel) ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    if (state.observatory) return { lives: OBSERVATIONS - state.tests, maxLives: OBSERVATIONS };
    const entry = courierLevelOf(level);
    const left = Math.max(0, 1 - state.fuelUsed / entry.fuel);
    // Only the fuel, so the HUD stays on one row on a phone; each beacon shows "1." or "✓" for the parcels.
    return { meter: { label: "Fuel", value: left, text: `${Math.round(left * 100)}%` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const observation = observationOf(level);
    if (observation) return `${observation.goal} Your setting is ${formatSetting(observation, state.observatory!.value)}. ${OBSERVATIONS - state.tests} tests left. ${state.message}`;
    const entry = courierLevelOf(level);
    const r = Math.hypot(state.ship.x, state.ship.y) / HOLE.rs;
    const angle = Math.round(((Math.atan2(state.ship.y, state.ship.x) / DEG) % 360 + 360) % 360);
    const next = entry.beacons[state.delivered];
    const target = next ? `Next: ${next.name}, ${next.r} horizon-radii from the hole at ${next.angle} degrees${next.orbiting ? ", orbiting" : ""}.` : "All delivered: fly home to the base on the left.";
    return `The ship is ${r.toFixed(1)} horizon-radii from the black hole, at ${angle} degrees, moving at ${(Math.hypot(state.ship.vx, state.ship.vy) / HOLE.c).toFixed(2)} of light speed. ${target} Base clock ${baseClock(state.time).toFixed(1)} of ${entry.deadline} seconds; your clock ${state.ship.tau.toFixed(1)}. Fuel ${Math.round((1 - state.fuelUsed / entry.fuel) * 100)} percent.`;
  },
  science: {
    idea: "A black hole's gravity is so strong that inside the event horizon even light can't get out. Outside, gravity slows time: a clock close to the hole ticks slower than one far away, and a fast-moving clock ticks slower too. So when you fly deep and come back, less time has passed for you than for the base crew.",
    formula: "Horizon r_s = 2GM / c².  Clock rate = √(1 − r_s / r) × √(1 − v² / c²).  Motion: pull = GM / (r − r_s)² (pseudo-Newtonian: last stable orbit at 3 r_s).  Circular orbits: none inside 1.5 r_s, stable only from 3 r_s.",
    explain: (state, level) => {
      const observation = observationOf(level);
      if (observation) return explainObservatory(observation, state.observatory!);
      const r = Math.max(HOLE.rs * 1.01, Math.hypot(state.ship.x, state.ship.y));
      const realRs = (HOLE.rs / HOLE.c) * 299_792_458;
      return [
        { label: "Your distance", value: `${(r / HOLE.rs).toFixed(2)} r_s` },
        { label: "Your clock rate now", value: `×${calculateShipClockRate(HOLE, r, Math.hypot(state.ship.vx, state.ship.vy)).toFixed(3)} of a far-away clock; the base's is ×${BASE_RATE.toFixed(3)}` },
        { label: "Behind the base clock", value: `${clockLag(state).toFixed(2)} s` },
        { label: "Pull of the hole here", value: `${calculateHolePull(HOLE, r).toFixed(0)} px/s² (engine ${THRUST})` },
        { label: "Escape speed here", value: `${(calculateHoleEscapeSpeed(HOLE, r) / HOLE.c).toFixed(2)} c in the game's gravity; ${(calculateRelativisticEscapeSpeed(HOLE, r) / HOLE.c).toFixed(2)} c by general relativity` },
        { label: "This hole is like", value: `a real black hole of ${Math.round(calculateMassFromSchwarzschildRadius(realRs) / SOLAR_MASS / 1000) * 1000} Suns (horizon ${Math.round(realRs / 1000).toLocaleString("en-GB")} km), at real speed` },
      ];
    },
    assumptions: "Gravity uses the Paczyński–Wiita potential, an approximation that gets the last stable orbit (3 r_s) and the horizon right but not every orbit shape. The clock rate multiplies the exact factor for a clock held still, √(1 − r_s/r), by the special-relativity factor for the ship's speed (capped at 0.99 c). Light bending, tidal stretching and the hole's spin are left out. For a hole this size the rocket would have to push tens of millions of times harder than Earth's gravity, which no real rocket could, and its engine stops adding speed at 0.3 c. The beacons and the base are held in place by their own rockets (except the orbiting station). The base is 11 r_s out, so even its clock runs about 5 % slow compared with one very far away; all the game's clocks are compared with the base clock. The observatory levels use the exact results for a non-rotating, uncharged hole in empty space; distances are the Schwarzschild radius coordinate, not a tape-measure length.",
  },
};
