import { AIR_ADIABATIC_INDEX, AIR_DENSITY, ATMOSPHERIC_PRESSURE, FRESH_WATER_DENSITY, STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * A bottle water rocket: compressed air pushes water out of the nozzle, and the water pushed backwards pushes the
 * rocket forwards (Newton's third law).
 *
 * Pumping: each stroke pushes `strokeVolume` of outside air (at atmospheric pressure) into the air space above the
 * water. If the air has time to cool back to the outside temperature (isothermal), the absolute pressure becomes
 * P₀ = P_atm (V_air + n V_stroke) / V_air.
 *
 * Water phase: the air expands quickly, so adiabatically, P = P₀ (V₀ / V)^γ. Bernoulli from the air–water surface to
 * the nozzle (quasi-steady, nozzle much narrower than the bottle) gives the exhaust speed u = √(2 (P − P_atm) / ρ_w).
 * The thrust is the momentum flow of the water, T = ρ_w A u² = 2 A (P − P_atm), and the air grows at dV/dt = A u.
 * The water phase ends when the bottle is empty or when the air has expanded back to outside pressure (then the
 * leftover water is just extra weight). Afterwards the rocket coasts as a projectile with quadratic air drag
 * D = ½ ρ_air C_d S v². The rocket always points along its flight path (its fins keep it straight); while it is
 * still slower than 1 m/s it points along the launch rail.
 *
 * Inputs SI (m³, m, kg, Pa, rad). Integration: classical fourth-order Runge–Kutta with a fixed step.
 *
 * Limitations: the short puff of air thrust after the water runs out is left out (real rockets get a few per cent
 * more), as are the weight of the water column and the rocket's acceleration acting on the water (both small next
 * to the air pressure), the launch tube, nozzle losses, wind, and the bottle's stretching.
 */
export interface WaterRocketSpec {
  /** Inside volume of the bottle, m³. */
  readonly bottleVolume: number;
  readonly nozzleDiameter: number;
  /** Bottle, fins and nose cone, kg. */
  readonly dryMass: number;
  readonly bodyDiameter: number;
  readonly dragCoefficient: number;
}

/** A 2-litre soda bottle with a standard 21.5 mm neck. */
export const SODA_BOTTLE_ROCKET: WaterRocketSpec = Object.freeze({
  bottleVolume: 0.002,
  nozzleDiameter: 0.0215,
  dryMass: 0.12,
  bodyDiameter: 0.1,
  dragCoefficient: 0.4,
});

export interface WaterRocketLaunch {
  readonly waterVolume: number;
  /** Absolute air pressure at lift-off, Pa. */
  readonly pressure: number;
  /** Launch rail angle above the horizontal, rad. */
  readonly angle: number;
}

export interface WaterRocketState {
  readonly time: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Volume of air in the bottle, m³. */
  readonly airVolume: number;
  readonly phase: "water" | "coast" | "landed";
}

const RAIL_SPEED = 1;

/** Absolute pressure after `strokes` pump strokes into `airVolume` of air at outside pressure (isothermal). */
export function calculatePumpedPressure(airVolume: number, strokeVolume: number, strokes: number, outsidePressure = ATMOSPHERIC_PRESSURE): number {
  assertPositive(airVolume, "airVolume");
  assertPositive(strokeVolume, "strokeVolume");
  assertNonNegative(strokes, "strokes");
  return (outsidePressure * (airVolume + strokes * strokeVolume)) / airVolume;
}

/** Strokes needed (rounded up) to reach an absolute pressure. */
export function calculateStrokesForPressure(airVolume: number, strokeVolume: number, pressure: number, outsidePressure = ATMOSPHERIC_PRESSURE): number {
  assertPositive(airVolume, "airVolume");
  assertPositive(strokeVolume, "strokeVolume");
  return Math.max(0, Math.ceil(((pressure / outsidePressure - 1) * airVolume) / strokeVolume - 1e-9));
}

const nozzleArea = (spec: WaterRocketSpec) => (Math.PI * spec.nozzleDiameter ** 2) / 4;

function validate(spec: WaterRocketSpec, launch: WaterRocketLaunch): void {
  assertPositive(spec.bottleVolume, "bottleVolume");
  assertPositive(spec.nozzleDiameter, "nozzleDiameter");
  assertPositive(spec.dryMass, "dryMass");
  assertPositive(spec.bodyDiameter, "bodyDiameter");
  assertNonNegative(spec.dragCoefficient, "dragCoefficient");
  assertNonNegative(launch.waterVolume, "waterVolume");
  assertPositive(launch.pressure, "pressure");
  if (launch.waterVolume >= spec.bottleVolume) {
    throw new RangeError("Leave some room for air in the bottle.");
  }
}

/** Air pressure (absolute, Pa) when the air has grown to `airVolume`. */
export function calculateAirPressure(launch: WaterRocketLaunch, spec: WaterRocketSpec, airVolume: number): number {
  const startAir = spec.bottleVolume - launch.waterVolume;
  return launch.pressure * (startAir / airVolume) ** AIR_ADIABATIC_INDEX;
}

/** Thrust (N) at gauge pressure `gauge`: T = 2 A (P − P_atm). */
export function calculateWaterThrust(spec: WaterRocketSpec, gauge: number): number {
  return gauge > 0 ? 2 * nozzleArea(spec) * gauge : 0;
}

export function createWaterRocket(spec: WaterRocketSpec, launch: WaterRocketLaunch): WaterRocketState {
  validate(spec, launch);
  const airVolume = spec.bottleVolume - launch.waterVolume;
  const canPush = launch.waterVolume > 0 && launch.pressure > ATMOSPHERIC_PRESSURE;
  return { time: 0, x: 0, y: 0, vx: 0, vy: 0, airVolume, phase: canPush ? "water" : "landed" };
}

interface Rates {
  readonly dx: number;
  readonly dy: number;
  readonly dvx: number;
  readonly dvy: number;
  readonly dAir: number;
}

function rates(spec: WaterRocketSpec, launch: WaterRocketLaunch, s: { x: number; y: number; vx: number; vy: number; airVolume: number }, water: boolean): Rates {
  const area = nozzleArea(spec);
  const air = Math.min(spec.bottleVolume, s.airVolume);
  const mass = spec.dryMass + FRESH_WATER_DENSITY * (spec.bottleVolume - air);
  const speed = Math.hypot(s.vx, s.vy);
  const hx = speed > RAIL_SPEED ? s.vx / speed : Math.cos(launch.angle);
  const hy = speed > RAIL_SPEED ? s.vy / speed : Math.sin(launch.angle);
  let thrust = 0;
  let dAir = 0;
  if (water) {
    const gauge = calculateAirPressure(launch, spec, air) - ATMOSPHERIC_PRESSURE;
    if (gauge > 0) {
      thrust = calculateWaterThrust(spec, gauge);
      dAir = area * Math.sqrt((2 * gauge) / FRESH_WATER_DENSITY);
    }
  }
  const drag = 0.5 * AIR_DENSITY * spec.dragCoefficient * ((Math.PI * spec.bodyDiameter ** 2) / 4) * speed;
  return {
    dx: s.vx,
    dy: s.vy,
    dvx: (thrust * hx - drag * s.vx) / mass,
    dvy: (thrust * hy - drag * s.vy) / mass - STANDARD_GRAVITY,
    dAir,
  };
}

/** Mass of the rocket now, kg. */
export function waterRocketMass(spec: WaterRocketSpec, state: WaterRocketState): number {
  return spec.dryMass + FRESH_WATER_DENSITY * Math.max(0, spec.bottleVolume - state.airVolume);
}

/** Advances by one RK4 step of `dt` seconds (keep dt ≤ 0.5 ms while water is flowing). */
export function stepWaterRocket(spec: WaterRocketSpec, launch: WaterRocketLaunch, state: WaterRocketState, dt: number): WaterRocketState {
  assertPositive(dt, "dt");
  if (state.phase === "landed") return state;
  const water = state.phase === "water";
  const at = (base: WaterRocketState, k: Rates, h: number) => ({ x: base.x + k.dx * h, y: base.y + k.dy * h, vx: base.vx + k.dvx * h, vy: base.vy + k.dvy * h, airVolume: base.airVolume + k.dAir * h });
  const k1 = rates(spec, launch, state, water);
  const k2 = rates(spec, launch, at(state, k1, dt / 2), water);
  const k3 = rates(spec, launch, at(state, k2, dt / 2), water);
  const k4 = rates(spec, launch, at(state, k3, dt), water);
  const mix = (a: number, b: number, c: number, d: number) => (dt / 6) * (a + 2 * b + 2 * c + d);
  let next: WaterRocketState = {
    time: state.time + dt,
    x: state.x + mix(k1.dx, k2.dx, k3.dx, k4.dx),
    y: state.y + mix(k1.dy, k2.dy, k3.dy, k4.dy),
    vx: state.vx + mix(k1.dvx, k2.dvx, k3.dvx, k4.dvx),
    vy: state.vy + mix(k1.dvy, k2.dvy, k3.dvy, k4.dvy),
    airVolume: Math.min(spec.bottleVolume, state.airVolume + mix(k1.dAir, k2.dAir, k3.dAir, k4.dAir)),
    phase: state.phase,
  };
  if (water && (next.airVolume >= spec.bottleVolume || calculateAirPressure(launch, spec, next.airVolume) <= ATMOSPHERIC_PRESSURE)) {
    next = { ...next, phase: "coast" };
  }
  // The rail holds the rocket up until it is moving.
  if (next.y < 0 && next.time < 0.05 && next.phase === "water") {
    next = { ...next, y: 0, vy: Math.max(0, next.vy) };
  }
  if (next.y < 0 && next.vy < 0) {
    // Back on the ground: interpolate to y = 0.
    const f = state.y / (state.y - next.y);
    next = { ...next, x: state.x + (next.x - state.x) * f, y: 0, phase: "landed" };
  }
  return next;
}

/** Step size the solver uses in each phase. */
export const waterRocketStepSize = (state: WaterRocketState): number => (state.phase === "water" ? 2e-4 : 2e-3);

/** Advances by `dt` seconds with the solver's own sub-steps. */
export function advanceWaterRocket(spec: WaterRocketSpec, launch: WaterRocketLaunch, state: WaterRocketState, dt: number): WaterRocketState {
  let next = state;
  let left = dt;
  while (left > 1e-12 && next.phase !== "landed") {
    const h = Math.min(left, waterRocketStepSize(next));
    next = stepWaterRocket(spec, launch, next, h);
    left -= h;
  }
  return next;
}

export interface WaterRocketFlight {
  readonly range: number;
  readonly peak: number;
  readonly burnTime: number;
  readonly burnoutSpeed: number;
  readonly flightTime: number;
  /** Water left in the bottle when the push stopped, m³. */
  readonly leftoverWater: number;
}

/** Flies a whole launch and reports the result. */
export function simulateWaterRocket(spec: WaterRocketSpec, launch: WaterRocketLaunch, maxSeconds = 30): WaterRocketFlight {
  let state = createWaterRocket(spec, launch);
  let peak = 0;
  let burnTime = 0;
  let burnoutSpeed = 0;
  let leftover = launch.waterVolume;
  while (state.phase !== "landed" && state.time < maxSeconds) {
    const before = state.phase;
    state = stepWaterRocket(spec, launch, state, waterRocketStepSize(state));
    peak = Math.max(peak, state.y);
    if (before === "water" && state.phase !== "water") {
      burnTime = state.time;
      burnoutSpeed = Math.hypot(state.vx, state.vy);
      leftover = Math.max(0, spec.bottleVolume - state.airVolume);
    }
  }
  return { range: state.x, peak, burnTime, burnoutSpeed, flightTime: state.time, leftoverWater: leftover };
}
