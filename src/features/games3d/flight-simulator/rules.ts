import type { ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { LIGHT_PLANE, calculateFlightForces, calculateLevelFlightSpeed, stepFlight, type FlightControls, type FlightState } from "../../../physics/fluids";

/**
 * Flight Simulator (ROADMAP task 308). Fly a light aircraft seen from the side: drag up or down to raise or lower the
 * nose and across for the engine. Take off, fly through the rings and land softly. The plane moves under thrust,
 * lift, drag and weight (src/physics/fluids/flight.ts).
 */
export const STALL_SPEED = calculateLevelFlightSpeed(LIGHT_PLANE.mass, LIGHT_PLANE.wingArea, LIGHT_PLANE.maximumLift);
/** Faster than this downwards at touchdown breaks the wheels, m/s. */
export const SOFT_LANDING = 3;
const TIME_LIMIT = 150;
const DEG = Math.PI / 180;

export interface Ring {
  /** Distance along the course and height of the middle, m. */
  readonly x: number;
  readonly height: number;
  /** Half the opening, m. */
  readonly half: number;
  /** Fly through no faster than this, m/s. */
  readonly slow?: number;
}

export interface Flight {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Starts rolling at rest when null, else already flying at this height and speed. */
  readonly airborne: { readonly height: number; readonly speed: number; readonly pitch: number; readonly throttle: number } | null;
  readonly rings: readonly Ring[];
  /** Runway to land on after the rings, m, or null to finish at the last ring. */
  readonly landing: readonly [number, number] | null;
  readonly engine: boolean;
}

const cruise = (height: number) => ({ height, speed: 36, pitch: 8, throttle: 0.25 });
const ring = (x: number, height: number, half: number, slow?: number): Ring => ({ x, height, half, slow });

export const FLIGHTS: readonly Flight[] = Object.freeze([
  { id: "lift-off", title: "Lift-off", goal: "Give full engine, let the plane gather speed, then raise the nose and fly through the ring.", airborne: null, rings: [ring(520, 30, 15)], landing: null, engine: true },
  { id: "climb", title: "Climb", goal: "Climb through both rings. More engine and a little more nose.", airborne: cruise(25), rings: [ring(400, 48, 12), ring(850, 72, 12)], landing: null, engine: true },
  { id: "hold-level", title: "Hold it level", goal: "Three narrow rings at the same height. Find the nose angle that holds you level.", airborne: { ...cruise(50), pitch: 5 }, rings: [ring(350, 50, 7), ring(750, 50, 7), ring(1150, 50, 7)], landing: null, engine: true },
  { id: "up-and-over", title: "Up and over", goal: "High, low, then high again.", airborne: cruise(40), rings: [ring(400, 68, 11), ring(900, 30, 11), ring(1400, 60, 11)], landing: null, engine: true },
  { id: "slow-flight", title: "Slow flight", goal: "Pass these rings slower than 31 m/s. Slow wings need the nose higher, but too high and they stall.", airborne: cruise(45), rings: [ring(600, 45, 10, 31), ring(1000, 45, 10, 31)], landing: null, engine: true },
  { id: "dead-engine", title: "Engine failure", goal: "The engine has stopped. Glide to the far runway and land softly. Neither too fast nor too slow glides farthest.", airborne: { height: 95, speed: 36, pitch: 0, throttle: 0 }, rings: [], landing: [950, 1500], engine: false },
  { id: "first-landing", title: "First landing", goal: "Ease off the engine, glide down and touch the runway gently.", airborne: cruise(40), rings: [], landing: [700, 1100], engine: true },
  { id: "short-runway", title: "Short runway", goal: "A short runway beyond a ring. Come down gently.", airborne: cruise(60), rings: [ring(400, 52, 10)], landing: [1100, 1350], engine: true },
  { id: "over-the-trees", title: "Over the trees", goal: "A short take-off: clear the tall trees through the ring.", airborne: null, rings: [ring(330, 24, 10), ring(700, 55, 10)], landing: null, engine: true },
  { id: "round-trip", title: "The round trip", goal: "Take off, fly both rings and land on the far runway.", airborne: null, rings: [ring(550, 40, 12), ring(1100, 55, 10)], landing: [2100, 2600], engine: true },
]);

export const flightOf = (level: number): Flight => FLIGHTS[Math.min(FLIGHTS.length - 1, Math.max(0, level))] as Flight;

export const KNOBS: Knobs<"pitch" | "throttle"> = {
  pitch: { minimum: -10, maximum: 20, step: 0.5, drag: { y: 0.1 }, keys: [["nose-down", "nose-up", 0.5]] },
  throttle: { minimum: 0, maximum: 100, step: 5, drag: { x: 0.5 }, keys: [["less-engine", "more-engine", 5]] },
};

export interface FlyState {
  readonly plane: FlightState;
  readonly tune: Tuning<"pitch" | "throttle">;
  readonly ring: number;
  /** How far off the middle each ring was passed, as a part of its opening. */
  readonly misses: readonly number[];
  readonly stalls: number;
  readonly stalled: boolean;
  readonly flown: boolean;
  readonly touchdown: number | null;
  readonly ended: "won" | "missed" | "fast" | "crash" | "off-runway" | "time" | null;
  readonly time: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createFlight(level: number): FlyState {
  const flight = flightOf(level);
  const air = flight.airborne;
  return {
    plane: { x: 0, height: air?.height ?? 0, vx: air?.speed ?? 0, vy: 0, onGround: !air },
    tune: createTuning({ pitch: air?.pitch ?? 0, throttle: (air?.throttle ?? 0) * 100 }),
    ring: 0, misses: [], stalls: 0, stalled: false, flown: !!air, touchdown: null, ended: null, time: 0, events: [],
  };
}

export const controlsOf = (state: FlyState, level: number): FlightControls => ({ pitch: state.tune.values.pitch * DEG, throttle: flightOf(level).engine ? state.tune.values.throttle / 100 : 0 });

export function stepFly(state: FlyState, input: ArcadeInput, dt: number, level: number): FlyState {
  if (state.ended) return state;
  const flight = flightOf(level);
  const tune = stepTuning(KNOBS, state.tune, input, dt);
  const controls = controlsOf({ ...state, tune }, level);
  const plane = stepFlight(LIGHT_PLANE, state.plane, controls, dt);
  const time = state.time + dt;
  const forces = calculateFlightForces(LIGHT_PLANE, plane, controls);
  const stalled = !plane.onGround && forces.stalled;
  let { ring: next, misses, events, flown, touchdown } = state;
  const stalls = state.stalls + (stalled && !state.stalled ? 1 : 0);
  if (stalled && !state.stalled) events = addSound(events, "lose");
  let ended: FlyState["ended"] = null;
  const target = flight.rings[next];
  if (target && state.plane.x < target.x && plane.x >= target.x) {
    const off = Math.abs(plane.height - target.height) / target.half;
    if (off > 1) ended = "missed";
    else if (target.slow !== undefined && forces.speed > target.slow) ended = "fast";
    else {
      next += 1;
      misses = [...misses, off];
      events = addSound(events, "catch");
      if (next >= flight.rings.length && !flight.landing) ended = "won";
    }
  }
  if (!plane.onGround && plane.height > 3) flown = true;
  if (plane.onGround && !state.plane.onGround && flown) {
    touchdown = -state.plane.vy;
    const runway = flight.landing;
    if (touchdown > SOFT_LANDING) ended = "crash";
    else if (!runway || next < flight.rings.length || plane.x < runway[0] || plane.x > runway[1]) ended = "off-runway";
    else ended = "won";
  }
  const limit = flight.landing ? flight.landing[1] + 100 : Number.POSITIVE_INFINITY;
  if (!ended && (time >= TIME_LIMIT || plane.x > limit)) ended = plane.x > limit ? "off-runway" : "time";
  if (ended) events = addSound(events, ended === "won" ? "win" : ended === "crash" ? "bounce" : "lose");
  return { plane, tune, ring: next, misses, stalls, stalled, flown, touchdown, ended, time, events };
}

function verdict(state: FlyState, level: number) {
  const flight = flightOf(level);
  if (state.ended === "won") return { status: "won" as const, message: state.touchdown === null ? "Through every ring!" : `A gentle landing at ${state.touchdown.toFixed(1)} m/s!` };
  if (state.ended === "missed") return { status: "lost" as const, message: `You flew ${state.plane.height > flight.rings[state.ring]!.height ? "over" : "under"} the ring.` };
  if (state.ended === "fast") return { status: "lost" as const, message: "Too fast through the ring. Less engine, nose a little higher." };
  if (state.ended === "crash") return { status: "lost" as const, message: `Crunch! You came down at ${(state.touchdown ?? 0).toFixed(1)} m/s. ${state.stalls ? "The wings had stalled." : "Raise the nose just before the ground."}` };
  if (state.ended === "off-runway") return { status: "lost" as const, message: "That was not the runway." };
  if (state.ended === "time") return { status: "lost" as const, message: "Out of fuel for today." };
  if (state.stalled) return { status: "playing" as const, message: "STALL! Lower the nose." };
  if (state.plane.onGround && !state.flown) return { status: "playing" as const, message: state.plane.vx < STALL_SPEED ? "Gather speed on the runway." : "Fast enough: raise the nose!" };
  return { status: "playing" as const, message: state.ring < flight.rings.length ? "Fly through the next ring." : "Glide down to the runway." };
}

export const flightSimulator: ArcadeRules<FlyState> = {
  id: "flight-simulator",
  title: "Flight Simulator",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag up or down to raise or lower the nose, and across to change the engine. Keys: ↑ ↓ nose, ← → engine.",
  levels: FLIGHTS.map((flight) => ({ id: flight.id, title: flight.title, goal: flight.goal })),
  actions: [
    { id: "nose-up", label: "Nose up", keys: ["ArrowUp", "w", "W"], hold: true, touchButton: true },
    { id: "nose-down", label: "Nose down", keys: ["ArrowDown", "s", "S"], hold: true, touchButton: true },
    { id: "more-engine", label: "Engine +", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "less-engine", label: "Engine −", keys: ["ArrowLeft", "a", "A"], hold: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createFlight,
  step: stepFly,
  verdict,
  stars: (state) => {
    const neat = state.touchdown !== null ? state.touchdown <= 1.5 : state.misses.every((off) => off <= 0.6);
    return Math.min(3, 1 + (state.stalls === 0 ? 1 : 0) + (neat ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const flight = flightOf(level);
    return {
      goal: flight.rings.length ? { done: state.ring, total: flight.rings.length, label: "Rings" } : undefined,
      meter: { label: "Engine", value: controlsOf(state, level).throttle, text: flight.engine ? `${state.tune.values.throttle}%` : "stopped" },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const target = flightOf(level).rings[state.ring];
    const runway = flightOf(level).landing;
    return `Speed ${Math.hypot(state.plane.vx, state.plane.vy).toFixed(0)} metres per second, height ${state.plane.height.toFixed(0)} metres, nose ${state.tune.values.pitch} degrees, engine ${state.tune.values.throttle} percent${state.stalled ? ", stalled" : ""}. ${target ? `Next ring ${(target.x - state.plane.x).toFixed(0)} metres ahead at ${target.height} metres up.` : runway ? `Runway from ${(runway[0] - state.plane.x).toFixed(0)} to ${(runway[1] - state.plane.x).toFixed(0)} metres ahead.` : ""}`;
  },
  science: {
    idea: "The wings lift the plane by turning the air downwards. Lift grows with speed and with the angle the wing meets the air, until the air breaks away: the stall. Drag holds the plane back, and the engine's thrust has to beat it.",
    formula: "Lift ½ρv²S·C_L,  C_L = a·α up to the stall.  Drag ½ρv²S·(C_D0 + C_L²/πeAR).",
    explain: (state, level) => {
      const forces = calculateFlightForces(LIGHT_PLANE, state.plane, controlsOf(state, level));
      return [
        { label: "Speed", value: `${forces.speed.toFixed(1)} m/s (stalls below ${STALL_SPEED.toFixed(1)} m/s in level flight)` },
        { label: "Angle of attack", value: `${(forces.angleOfAttack / DEG).toFixed(1)}°${forces.stalled ? " (stalled)" : ""}` },
        { label: "Lift and weight", value: `${(forces.lift / 1000).toFixed(1)} kN against ${(LIGHT_PLANE.mass * 9.80665 / 1000).toFixed(1)} kN` },
        { label: "Drag and thrust", value: `${(forces.drag / 1000).toFixed(2)} kN against ${((controlsOf(state, level).throttle * LIGHT_PLANE.maximumThrust) / 1000).toFixed(2)} kN` },
      ];
    },
    assumptions: "A 1000 kg plane with 16 m² of wing, seen from the side, in still air of sea-level density. The nose goes where you put it, lift rises in a straight line up to a sharp stall, and the engine's push does not change with speed. No wind, flaps or ground effect. Heights are drawn twice as stretched as distances.",
  },
};
