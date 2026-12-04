import { assertNonNegative, assertPositive, clamp } from "../core/numeric";

/**
 * A rocket flying in a plane around a round world (ROADMAP task 257).
 *
 * The rocket is a stack of parts, listed from the bottom up. Forces: thrust along the rocket, Newtonian gravity
 * μ / r² towards the world's centre (so it weakens with height), air drag ½ ρ C_d A v² in an atmosphere whose density
 * falls as ρ₀ e^{−h/H} and ends at a stated height, and a parachute's extra drag area. Propellant burns at
 * ṁ = F / (I_sp g₀), which integrates to the rocket equation Δv = I_sp g₀ ln(m₀ / m₁); the lowest remaining stage
 * burns its own tanks and is dropped at a decoupler.
 *
 * Stability: the centre of mass comes from the parts, the centre of pressure from each part's aerodynamic normal-force
 * slope. Air pushes at the centre of pressure; if that is below the centre of mass the nose swings back into the
 * airflow, otherwise the rocket tries to flip. A flight computer turns the rocket towards the chosen tilt with a
 * limited torque from the gimballed engine and a small reaction wheel, so an unstable rocket tumbles once the airflow
 * overpowers it.
 *
 * Integration: semi-implicit Euler at a step of at most 1/60 s; the tests compare it with the rocket equation and
 * with closed orbits.
 *
 * Limitations: two dimensions, a non-rotating world, rigid rocket, constant specific impulse (only vacuum engines
 * lose thrust in thick air), no heating, lift or wind, instant staging, and worlds shrunk so that flights take
 * minutes rather than hours.
 */
export const G0 = 9.80665;

export interface World {
  readonly id: string;
  readonly name: string;
  /** m */
  readonly radius: number;
  /** m/s² at the surface. */
  readonly gravity: number;
  /** kg/m³ at the surface; 0 for none. */
  readonly airDensity: number;
  /** m */
  readonly scaleHeight: number;
  /** Height at which the atmosphere is taken to end, m. */
  readonly airTop: number;
}

export const HOME: World = Object.freeze({ id: "home", name: "Home world", radius: 200_000, gravity: G0, airDensity: 1.225, scaleHeight: 5000, airTop: 35_000 });
export const MOON: World = Object.freeze({ id: "moon", name: "Moon", radius: 100_000, gravity: 1.62, airDensity: 0, scaleHeight: 1, airTop: 0 });
export const MARS: World = Object.freeze({ id: "mars", name: "Mars", radius: 150_000, gravity: 3.71, airDensity: 0.02, scaleHeight: 11_000, airTop: 60_000 });
export const ASTEROID: World = Object.freeze({ id: "asteroid", name: "Asteroid", radius: 30_000, gravity: 0.25, airDensity: 0, scaleHeight: 1, airTop: 0 });

export const muOf = (world: World): number => world.gravity * world.radius ** 2;
export const gravityAtHeight = (world: World, height: number): number => muOf(world) / (world.radius + Math.max(0, height)) ** 2;
export const airDensityAt = (world: World, height: number): number => (height >= world.airTop ? 0 : world.airDensity * Math.exp(-Math.max(0, height) / world.scaleHeight));

export type PartKind = "engine" | "tank" | "decoupler" | "fins" | "payload" | "chute" | "legs";

export interface Part {
  readonly id: string;
  readonly name: string;
  readonly kind: PartKind;
  /** Mass without propellant, kg. */
  readonly mass: number;
  readonly propellant: number;
  /** Height the part adds to the stack, m. */
  readonly length: number;
  /** Aerodynamic normal-force slope, per radian, referred to the body's cross-section. */
  readonly normal: number;
  readonly thrust?: number;
  readonly isp?: number;
  /** Engines built for space lose thrust in thick air. */
  readonly vacuum?: boolean;
}

const part = (id: string, name: string, kind: PartKind, mass: number, length: number, normal: number, more: Partial<Part> = {}): Part => Object.freeze({ id, name, kind, mass, length, normal, propellant: 0, ...more });

export const PARTS: Readonly<Record<string, Part>> = Object.freeze({
  spark: part("spark", "Spark engine", "engine", 150, 0.8, 0.2, { thrust: 18_000, isp: 230 }),
  boost: part("boost", "Booster engine", "engine", 450, 1.2, 0.2, { thrust: 62_000, isp: 250 }),
  vacuum: part("vacuum", "Space engine", "engine", 180, 1, 0.2, { thrust: 14_000, isp: 320, vacuum: true }),
  small: part("small", "Small tank", "tank", 80, 1.6, 0.3, { propellant: 500 }),
  large: part("large", "Large tank", "tank", 220, 3.4, 0.6, { propellant: 1800 }),
  decoupler: part("decoupler", "Stage separator", "decoupler", 40, 0.4, 0),
  fins: part("fins", "Fins", "fins", 30, 0, 6),
  "big-fins": part("big-fins", "Big fins", "fins", 70, 0, 14),
  nose: part("nose", "Nose cone", "payload", 60, 1.2, 2),
  capsule: part("capsule", "Capsule", "payload", 260, 1.4, 2),
  chute: part("chute", "Parachute", "chute", 40, 0.4, 0),
  legs: part("legs", "Landing legs", "legs", 50, 0, 0.2),
});

export const BODY_AREA = 1.2;
export const DRAG_COEFFICIENT = 0.45;
/** Canopy drag coefficient times area, m². */
export const CHUTE_DRAG_AREA = 140;
export const CHUTE_RIP_SPEED = 300;
export const GIMBAL_ANGLE = (6 * Math.PI) / 180;
export const WHEEL_TORQUE = 2500;

export interface Stack {
  /** Part ids from the bottom up. */
  readonly parts: readonly string[];
  /** Propellant left in each part, kg. */
  readonly fuel: readonly number[];
}

export function createStack(parts: readonly string[], fuelShare = 1): Stack {
  assertNonNegative(fuelShare, "fuelShare");
  for (const id of parts) if (!PARTS[id]) throw new RangeError(`Unknown rocket part: ${id}.`);
  return { parts, fuel: parts.map((id) => PARTS[id]!.propellant * Math.min(1, fuelShare)) };
}

/** Index just above the lowest stage: its decoupler's index, or the length of the stack. */
export function stageEnd(stack: Stack): number {
  const index = stack.parts.findIndex((id) => PARTS[id]!.kind === "decoupler");
  return index < 0 ? stack.parts.length : index;
}

export const stageCount = (parts: readonly string[]): number => parts.filter((id) => PARTS[id]!.kind === "decoupler").length + 1;

export interface MassProperties {
  readonly mass: number;
  /** Height of the centre of mass above the bottom of the stack, m. */
  readonly centreOfMass: number;
  readonly centreOfPressure: number;
  readonly length: number;
  /** Moment of inertia about the centre of mass, kg·m². */
  readonly inertia: number;
  readonly normal: number;
}

export function massProperties(stack: Stack): MassProperties {
  let height = 0;
  const items = stack.parts.map((id, i) => {
    const p = PARTS[id]!;
    // Fins and legs hang beside the bottom of the part above which they are fitted.
    const middle = p.length > 0 ? height + p.length / 2 : Math.max(0, height - 1.2);
    height += p.length;
    return { mass: p.mass + stack.fuel[i]!, middle, length: p.length, normal: p.normal, pressure: p.kind === "payload" ? middle + p.length / 4 : middle };
  });
  const mass = items.reduce((sum, item) => sum + item.mass, 0);
  if (mass === 0) return { mass: 0, centreOfMass: 0, centreOfPressure: 0, length: 0, inertia: 0, normal: 0 };
  const centreOfMass = items.reduce((sum, item) => sum + item.mass * item.middle, 0) / mass;
  const normal = items.reduce((sum, item) => sum + item.normal, 0);
  const centreOfPressure = normal > 0 ? items.reduce((sum, item) => sum + item.normal * item.pressure, 0) / normal : centreOfMass;
  const inertia = items.reduce((sum, item) => sum + item.mass * ((item.middle - centreOfMass) ** 2 + item.length ** 2 / 12 + 0.15), 0);
  return { mass, centreOfMass, centreOfPressure, length: height, inertia, normal };
}

export const isStable = (properties: MassProperties): boolean => properties.centreOfPressure < properties.centreOfMass;

/** The engine that would fire now: the lowest engine of the lowest stage. */
export function activeEngine(stack: Stack): Part | null {
  const end = stageEnd(stack);
  for (let i = 0; i < end; i += 1) {
    const p = PARTS[stack.parts[i]!]!;
    if (p.kind === "engine") return p;
  }
  return null;
}

export const stageFuel = (stack: Stack): number => stack.fuel.slice(0, stageEnd(stack)).reduce((sum, value) => sum + value, 0);

export function thrustOf(stack: Stack, world: World, height: number, throttle: number): number {
  const engine = activeEngine(stack);
  if (!engine || stageFuel(stack) <= 0) return 0;
  const thick = world.airDensity > 0 ? airDensityAt(world, height) / 1.225 : 0;
  return engine.thrust! * clamp(throttle, 0, 1) * (engine.vacuum ? 1 - 0.7 * Math.min(1, thick) : 1);
}

function drain(stack: Stack, amount: number): Stack {
  let left = amount;
  const fuel = [...stack.fuel];
  // Upper tanks empty first.
  for (let i = stageEnd(stack) - 1; i >= 0 && left > 0; i -= 1) {
    const used = Math.min(fuel[i]!, left);
    fuel[i] = fuel[i]! - used;
    left -= used;
  }
  return { ...stack, fuel };
}

/** Drops the lowest stage and its separator. Returns the same stack if there is nothing to drop. */
export function separate(stack: Stack): Stack {
  const end = stageEnd(stack);
  return end >= stack.parts.length ? stack : { parts: stack.parts.slice(end + 1), fuel: stack.fuel.slice(end + 1) };
}

/** Δv of each stage in turn if burned completely in empty space, m/s. */
export function stageDeltaV(parts: readonly string[]): readonly number[] {
  let stack = createStack(parts);
  const result: number[] = [];
  for (;;) {
    const engine = activeEngine(stack);
    const m0 = massProperties(stack).mass;
    const burned = stageFuel(stack);
    result.push(engine && burned > 0 ? engine.isp! * G0 * Math.log(m0 / (m0 - burned)) : 0);
    const next = separate(stack);
    if (next === stack) return result;
    stack = next;
  }
}

/** Thrust-to-weight ratio on the pad. */
export function thrustToWeight(stack: Stack, world: World): number {
  const { mass } = massProperties(stack);
  return mass > 0 ? thrustOf(stack, world, 0, 1) / (mass * world.gravity) : 0;
}

export interface Craft {
  /** Position from the world's centre, m; the launch site is on the +y axis. */
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Lean from straight up, radians; positive leans downrange (clockwise). */
  readonly tilt: number;
  /** Rate of change of the attitude angle, rad/s, counter-clockwise. */
  readonly spin: number;
  readonly chute: boolean;
  readonly stack: Stack;
}

export const heightOf = (world: World, craft: Pick<Craft, "x" | "y">): number => Math.hypot(craft.x, craft.y) - world.radius;
/** Distance along the ground from the launch site, positive downrange, m. */
export const downrangeOf = (world: World, craft: Pick<Craft, "x" | "y">): number => world.radius * Math.atan2(craft.x, craft.y);

/** Speed up and speed along the ground, m/s. */
export function localVelocity(craft: Pick<Craft, "x" | "y" | "vx" | "vy">): { readonly up: number; readonly along: number } {
  const r = Math.hypot(craft.x, craft.y);
  return { up: (craft.vx * craft.x + craft.vy * craft.y) / r, along: (craft.vx * craft.y - craft.vy * craft.x) / r };
}

export function craftAt(world: World, stack: Stack, height: number, downrange = 0, up = 0, along = 0, tilt = 0): Craft {
  assertNonNegative(height, "height");
  const angle = downrange / world.radius;
  const ux = Math.sin(angle);
  const uy = Math.cos(angle);
  const r = world.radius + height;
  return { x: ux * r, y: uy * r, vx: ux * up + uy * along, vy: uy * up - ux * along, tilt, spin: 0, chute: false, stack };
}

export interface Orbit {
  /** Lowest and highest heights above the surface, m; apoapsis is Infinity on an escape path. */
  readonly periapsis: number;
  readonly apoapsis: number;
  /** Energy per kilogram, J/kg: 0 or more means escape. */
  readonly energy: number;
  readonly eccentricity: number;
  /** Argument of periapsis: direction of the lowest point, radians. */
  readonly argument: number;
  /** Semi-latus rectum, m. */
  readonly latus: number;
}

export function orbitOf(world: World, craft: Pick<Craft, "x" | "y" | "vx" | "vy">): Orbit {
  const mu = muOf(world);
  const r = Math.hypot(craft.x, craft.y);
  const speed2 = craft.vx ** 2 + craft.vy ** 2;
  const energy = speed2 / 2 - mu / r;
  const momentum = craft.x * craft.vy - craft.y * craft.vx;
  const radial = craft.x * craft.vx + craft.y * craft.vy;
  const ex = ((speed2 - mu / r) * craft.x - radial * craft.vx) / mu;
  const ey = ((speed2 - mu / r) * craft.y - radial * craft.vy) / mu;
  const eccentricity = Math.hypot(ex, ey);
  const latus = momentum ** 2 / mu;
  return {
    energy,
    eccentricity,
    latus,
    argument: Math.atan2(ey, ex),
    periapsis: latus / (1 + eccentricity) - world.radius,
    apoapsis: energy >= 0 ? Infinity : latus / Math.max(1e-12, 1 - eccentricity) - world.radius,
  };
}

export interface Command {
  /** 0–1. */
  readonly throttle: number;
  /** Wanted lean from straight up, radians. */
  readonly tilt: number;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** One time step of free flight. The caller handles touching the ground. */
export function stepCraft(world: World, craft: Craft, command: Command, dt: number): Craft {
  assertPositive(dt, "dt");
  const r = Math.hypot(craft.x, craft.y);
  const height = r - world.radius;
  const properties = massProperties(craft.stack);
  const thrust = thrustOf(craft.stack, world, height, command.throttle);
  const up = Math.atan2(craft.y, craft.x);
  const attitude = up - craft.tilt;
  const rho = airDensityAt(world, height);
  const speed = Math.hypot(craft.vx, craft.vy);
  const dragArea = DRAG_COEFFICIENT * BODY_AREA + (craft.chute ? CHUTE_DRAG_AREA : 0);
  const drag = (0.5 * rho * dragArea * speed) / properties.mass;
  // Drag is applied implicitly, so a parachute opening at speed cannot overshoot.
  const damp = 1 / (1 + drag * dt);
  const pull = muOf(world) / (r * r * r);
  const vx = (craft.vx + ((thrust / properties.mass) * Math.cos(attitude) - pull * craft.x) * dt) * damp;
  const vy = (craft.vy + ((thrust / properties.mass) * Math.sin(attitude) - pull * craft.y) * dt) * damp;
  const x = craft.x + vx * dt;
  const y = craft.y + vy * dt;

  const flow = speed > 1 ? wrap(Math.atan2(craft.vy, craft.vx) - attitude) : 0;
  const normal = 0.5 * rho * speed * speed * BODY_AREA * properties.normal * Math.sin(flow);
  const aero = normal * (properties.centreOfMass - properties.centreOfPressure);
  const damping = -0.5 * rho * speed * BODY_AREA * (properties.normal + 1) * 2 * craft.spin;
  const limit = thrust * Math.sin(GIMBAL_ANGLE) * Math.max(0.5, properties.centreOfMass) + WHEEL_TORQUE;
  const error = wrap(up - command.tilt - attitude);
  let control = properties.inertia * (6 * error - 4.5 * craft.spin);
  // Under a canopy the rocket hangs from its nose.
  if (craft.chute && rho > 0) control = 0;
  control = clamp(control, -limit, limit);
  let spin = craft.spin + ((aero + damping + control) / properties.inertia) * dt;
  let nextAttitude = attitude + spin * dt;
  if (craft.chute && rho > 0 && speed > 0) {
    nextAttitude = attitude + wrap(up - attitude) * Math.min(1, 3 * dt);
    spin = 0;
  }
  const burned = thrust > 0 ? (thrust / (activeEngine(craft.stack)!.isp! * G0)) * dt : 0;
  return { x, y, vx, vy, spin, tilt: wrap(Math.atan2(y, x) - nextAttitude), chute: craft.chute, stack: burned > 0 ? drain(craft.stack, burned) : craft.stack };
}
