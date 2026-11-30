import { STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * A toy spinning top: a thin rim (ring) on a small hub disc, spinning on a point.
 *
 * Moments of inertia: about the spin axis I₃ = m_rim R² + ½ m_hub r_hub²; about a
 * horizontal axis through the tip I₁ = ½ m_rim R² + ¼ m_hub r_hub² + m h², with h the height
 * of the centre of mass above the tip (parallel-axis theorem).
 *
 * Spin-up: a cord wound on the axle (radius r_a) and pulled with force F turns the top with
 * angular acceleration α = F r_a / I₃. A full pull of length L does work W = F L, so
 * ω = √(2 F L / I₃).
 *
 * Spin-down: friction at the tip gives a constant torque τ_f = μ m g r_tip and air drag a
 * torque c ω² with c = C_air ρ R⁵. So I₃ dω/dt = −(τ_f + c ω²), solved exactly:
 * with A = τ_f/I₃ and B = c/I₃, ω(t) = √(A/B) tan(atan(ω₀ √(B/A)) − √(AB) t).
 *
 * Standing up: a top "sleeps" upright only while I₃² ω² > 4 m g h I₁ (the stability
 * condition of a heavy symmetric top), so it falls once ω < 2 √(m g h I₁) / I₃.
 *
 * SI units. Assumptions: rigid top, point tip with constant friction coefficient, drag
 * torque ∝ ω² with an order-of-magnitude coefficient, no precession energy losses.
 * Limitations: once the top falls below the stability limit it wobbles and topples within
 * moments; that last wobble is not modelled.
 */
export interface TopDesign {
  readonly rimMass: number;
  readonly rimRadius: number;
  readonly hubMass: number;
  readonly hubRadius: number;
  readonly axleRadius: number;
  readonly tipRadius: number;
  /** Height of the centre of mass above the tip, m. */
  readonly centreHeight: number;
}

/** Air-drag torque coefficient: τ = AIR_DRAG_COEFFICIENT · ρ · R⁵ · ω². An order-of-magnitude value. */
export const TOP_AIR_DRAG_COEFFICIENT = 0.05;
export const AIR_DENSITY = 1.2;

function validate(top: TopDesign): void {
  for (const [value, name] of [
    [top.rimMass, "rimMass"], [top.rimRadius, "rimRadius"], [top.hubMass, "hubMass"], [top.hubRadius, "hubRadius"],
    [top.axleRadius, "axleRadius"], [top.tipRadius, "tipRadius"], [top.centreHeight, "centreHeight"],
  ] as const) {
    assertPositive(value, name);
  }
}

export const topMass = (top: TopDesign): number => top.rimMass + top.hubMass;

export function calculateSpinInertia(top: TopDesign): number {
  validate(top);
  return top.rimMass * top.rimRadius ** 2 + 0.5 * top.hubMass * top.hubRadius ** 2;
}

export function calculateTiltInertia(top: TopDesign): number {
  validate(top);
  return 0.5 * top.rimMass * top.rimRadius ** 2 + 0.25 * top.hubMass * top.hubRadius ** 2 + topMass(top) * top.centreHeight ** 2;
}

/** Slowest spin (rad/s) at which the top still stands up: 2√(m g h I₁)/I₃. */
export function calculateSleepingSpin(top: TopDesign, gravity = STANDARD_GRAVITY): number {
  assertPositive(gravity, "gravity");
  return (2 * Math.sqrt(topMass(top) * gravity * top.centreHeight * calculateTiltInertia(top))) / calculateSpinInertia(top);
}

/** Spin after pulling the cord a length `pulled` with force F (from rest): √(2 F s / I₃). */
export function calculateSpinFromCord(top: TopDesign, force: number, pulled: number): number {
  assertNonNegative(force, "force");
  assertNonNegative(pulled, "pulled");
  return Math.sqrt((2 * force * pulled) / calculateSpinInertia(top));
}

/** Angular acceleration while the cord is pulled: F r_a / I₃. */
export function calculateCordAngularAcceleration(top: TopDesign, force: number): number {
  assertNonNegative(force, "force");
  return (force * top.axleRadius) / calculateSpinInertia(top);
}

function decayRates(top: TopDesign, tipFriction: number, gravity: number): { readonly a: number; readonly b: number } {
  assertPositive(tipFriction, "tipFriction");
  const inertia = calculateSpinInertia(top);
  return {
    a: (tipFriction * topMass(top) * gravity * top.tipRadius) / inertia,
    b: (TOP_AIR_DRAG_COEFFICIENT * AIR_DENSITY * top.rimRadius ** 5) / inertia,
  };
}

/** Spin after `seconds` of free spinning (exact solution of I₃ ω' = −(τ_f + c ω²)); never below 0. */
export function spinDown(top: TopDesign, spin: number, seconds: number, tipFriction: number, gravity = STANDARD_GRAVITY): number {
  assertNonNegative(spin, "spin");
  assertNonNegative(seconds, "seconds");
  const { a, b } = decayRates(top, tipFriction, gravity);
  const scale = Math.sqrt(a / b);
  const phase = Math.atan(spin / scale) - Math.sqrt(a * b) * seconds;
  return phase <= 0 ? 0 : scale * Math.tan(phase);
}

/** Seconds of free spinning from `spin` until the top can no longer stand (exact). */
export function calculateStandingTime(top: TopDesign, spin: number, tipFriction: number, gravity = STANDARD_GRAVITY): number {
  assertNonNegative(spin, "spin");
  const limit = calculateSleepingSpin(top, gravity);
  if (spin <= limit) {
    return 0;
  }
  const { a, b } = decayRates(top, tipFriction, gravity);
  const scale = Math.sqrt(a / b);
  return (Math.atan(spin / scale) - Math.atan(limit / scale)) / Math.sqrt(a * b);
}
