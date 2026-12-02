import { AIR_DENSITY, STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";
import { calculateDragCoefficient, calculateLiftSlope } from "./aerodynamics";

/**
 * A single-line kite in a side view. The kite flies on its line like a pendulum turned upside down: it can only move
 * round a circle of radius equal to the line length ℓ, and its place on that circle is the elevation angle φ of the
 * line above the ground.
 *
 * Bridle: the bridle fixes the kite's tilt against its line. With tilt γ (the angle between the line and the
 * kite's face, set by where the line is tied), the angle of attack is α = γ − φ + ψ, where ψ is the direction of the
 * apparent wind above the horizontal (negative when the air comes from above, as it does while the kite climbs).
 * So a climbing kite meets the air at a smaller angle and stops climbing: this is what makes a single-line kite
 * steady, and it is why a kite near the ground with a big tilt stalls.
 *
 * Forces: the air flowing past the kite at the apparent wind w_a = wind − kite velocity makes lift
 * L = ½ ρ |w_a|² S C_L at right angles to w_a and drag D = ½ ρ |w_a|² S C_D along it; gravity pulls m g down; the
 * line pulls towards the flyer. Only the part of the forces along the circle moves the kite: m ℓ φ̈ = F · t̂ with
 * t̂ = (−sin φ, cos φ). The line tension is whatever is left along the line, T = F · r̂ + m ℓ φ̇².
 * In a steady wind the kite hangs still where tan φ = (L − m g) / D (with the wind blowing level).
 *
 * Coefficients: below the stall C_L = a α with the finite-wing slope a = 2π AR/(AR + 2), and
 * C_D = C_D0 + C_L²/(π e AR) (src/physics/fluids/aerodynamics.ts). Past the stall angle α_s = C_L,max / a the flow
 * breaks away from the back of the kite: the lift drops to a fixed fraction of C_L,max and the drag jumps to that of
 * a flat plate across the flow, C_D ≈ C_D0 + 1.2 sin α. A negative α gives the same numbers with the lift reversed.
 *
 * Inputs SI (kg, m², m, m/s, rad). Limitations: two dimensions only, a straight weightless line that never goes
 * slack, a sharp stall, wind that is the same at every height, and a kite that turns instantly to its bridle angle
 * (no pitching or looping of its own).
 */
export interface KiteSpec {
  readonly mass: number;
  readonly area: number;
  readonly aspectRatio: number;
  readonly maxLiftCoefficient: number;
  readonly parasiticDrag: number;
  readonly efficiency: number;
  /** Fraction of C_L,max kept after the stall. */
  readonly stallLiftFraction: number;
  readonly lineLength: number;
}

/** A small diamond kite on 40 m of line. */
export const DIAMOND_KITE: KiteSpec = Object.freeze({
  mass: 0.25,
  area: 0.6,
  aspectRatio: 1.2,
  maxLiftCoefficient: 1.0,
  parasiticDrag: 0.06,
  efficiency: 0.8,
  stallLiftFraction: 0.55,
  lineLength: 40,
});

export interface KiteCoefficients {
  readonly lift: number;
  readonly drag: number;
  readonly stalled: boolean;
}

export function calculateStallAngle(spec: KiteSpec): number {
  return spec.maxLiftCoefficient / calculateLiftSlope(spec.aspectRatio);
}

export function calculateKiteCoefficients(spec: KiteSpec, angleOfAttack: number): KiteCoefficients {
  if (!Number.isFinite(angleOfAttack)) throw new RangeError("angleOfAttack must be a finite number.");
  const size = Math.min(Math.PI / 2, Math.abs(angleOfAttack));
  const sign = angleOfAttack < 0 ? -1 : 1;
  const stall = calculateStallAngle(spec);
  if (size <= stall) {
    const lift = calculateLiftSlope(spec.aspectRatio) * size;
    return { lift: sign * lift, drag: calculateDragCoefficient(lift, spec.parasiticDrag, spec.aspectRatio, spec.efficiency), stalled: false };
  }
  return { lift: sign * spec.maxLiftCoefficient * spec.stallLiftFraction, drag: spec.parasiticDrag + 1.2 * Math.sin(size), stalled: true };
}

export interface KiteState {
  /** Elevation of the line above the ground, rad. */
  readonly elevation: number;
  /** dφ/dt, rad/s. */
  readonly rate: number;
}

export interface KiteForces {
  readonly lift: number;
  readonly drag: number;
  /** Force along the circle (positive: climbing), N. */
  readonly along: number;
  readonly tension: number;
  readonly apparentSpeed: number;
  /** Angle of attack α = γ − φ + ψ, rad. */
  readonly angleOfAttack: number;
  readonly stalled: boolean;
}

/** Forces on a kite with bridle tilt γ (`tilt`, rad) at this point of its flight. */
export function calculateKiteForces(spec: KiteSpec, state: KiteState, tilt: number, windSpeed: number): KiteForces {
  assertPositive(spec.mass, "mass");
  assertPositive(spec.area, "area");
  assertPositive(spec.lineLength, "lineLength");
  assertNonNegative(windSpeed, "windSpeed");
  const { elevation: phi, rate } = state;
  const speed = spec.lineLength * rate;
  // Kite velocity is speed · t̂ with t̂ = (−sin φ, cos φ).
  const ax = windSpeed + speed * Math.sin(phi);
  const ay = -speed * Math.cos(phi);
  const apparentSpeed = Math.hypot(ax, ay);
  const angleOfAttack = tilt - phi + (apparentSpeed > 0 ? Math.atan2(ay, ax) : 0);
  const coefficients = calculateKiteCoefficients(spec, angleOfAttack);
  const q = 0.5 * AIR_DENSITY * apparentSpeed ** 2 * spec.area;
  const lift = q * coefficients.lift;
  const drag = q * coefficients.drag;
  let fx = 0;
  let fy = -spec.mass * STANDARD_GRAVITY;
  if (apparentSpeed > 0) {
    // Drag along the apparent wind; lift at right angles to it, turned towards the sky.
    fx += (drag * ax - lift * ay) / apparentSpeed;
    fy += (drag * ay + lift * ax) / apparentSpeed;
  }
  const along = -fx * Math.sin(phi) + fy * Math.cos(phi);
  const outward = fx * Math.cos(phi) + fy * Math.sin(phi);
  return { lift, drag, along, tension: outward + spec.mass * spec.lineLength * rate ** 2, apparentSpeed, angleOfAttack, stalled: coefficients.stalled };
}

/** One RK4 step of the kite on its line. */
export function stepKite(spec: KiteSpec, state: KiteState, tilt: number, windSpeed: number, dt: number): KiteState {
  assertPositive(dt, "dt");
  const accel = (s: KiteState) => calculateKiteForces(spec, s, tilt, windSpeed).along / (spec.mass * spec.lineLength);
  const k1v = accel(state);
  const k1p = state.rate;
  const s2 = { elevation: state.elevation + (k1p * dt) / 2, rate: state.rate + (k1v * dt) / 2 };
  const k2v = accel(s2);
  const k2p = s2.rate;
  const s3 = { elevation: state.elevation + (k2p * dt) / 2, rate: state.rate + (k2v * dt) / 2 };
  const k3v = accel(s3);
  const k3p = s3.rate;
  const s4 = { elevation: state.elevation + k3p * dt, rate: state.rate + k3v * dt };
  const k4v = accel(s4);
  const k4p = s4.rate;
  return {
    elevation: state.elevation + (dt / 6) * (k1p + 2 * k2p + 2 * k3p + k4p),
    rate: state.rate + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}

/**
 * Elevation (rad) where the kite hangs still in a steady level wind: the highest φ in (0, π/2) where the force
 * along the circle changes from pushing up (below) to pushing down (above), so a small nudge brings it back. At
 * that point tan φ = (L − m g) / D with α = γ − φ. Returns null when there is no such point (the kite comes down).
 */
export function calculateKiteEquilibrium(spec: KiteSpec, tilt: number, windSpeed: number): number | null {
  const along = (phi: number) => calculateKiteForces(spec, { elevation: phi, rate: 0 }, tilt, windSpeed).along;
  const steps = 360;
  let upper = Math.PI / 2 - 1e-6;
  let upperForce = along(upper);
  for (let i = steps - 1; i >= 1; i -= 1) {
    const lower = (i / steps) * (Math.PI / 2);
    const lowerForce = along(lower);
    if (lowerForce > 0 && upperForce <= 0) {
      let a = lower;
      let b = upper;
      for (let k = 0; k < 60; k += 1) {
        const middle = (a + b) / 2;
        if (along(middle) > 0) a = middle;
        else b = middle;
      }
      return (a + b) / 2;
    }
    upper = lower;
    upperForce = lowerForce;
  }
  return null;
}

/** Line tension (N) when the kite hangs still at its equilibrium. */
export function calculateKiteEquilibriumTension(spec: KiteSpec, tilt: number, windSpeed: number): number | null {
  const elevation = calculateKiteEquilibrium(spec, tilt, windSpeed);
  return elevation === null ? null : calculateKiteForces(spec, { elevation, rate: 0 }, tilt, windSpeed).tension;
}
