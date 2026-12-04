import { STANDARD_GRAVITY } from "../core/constants";
import { assertNonNegative, assertPositive, clamp } from "../core/numeric";

/**
 * A small magnetic object moving among switchable electromagnets (ROADMAP task 263), in an upright plane.
 *
 * Force model: each energised magnet and the object are treated as coaxial dipoles whose finite size is described by a
 * softening length a. The potential energy is U(r) = ∓ K I / (r² + a²)^{3/2} (− when pulling), so the force along
 * the line between them is |F| = 3 K I r / (r² + a²)^{5/2}. Far away it falls as 1/r⁴, like the force between two
 * dipoles (`magnetForce.ts`); close in it stays finite and vanishes at the centre. It is conservative, so with the
 * magnets held steady the energy is constant apart from the stated losses.
 *
 * A permanent magnet shows the electromagnets its north pole: a south face pulls it and a north face pushes it.
 * Unmagnetised steel is magnetised by whatever field is there, so it is always pulled, whichever way the current
 * flows. Other materials feel no useful force.
 *
 * Coils heat with the power I²R and cool towards the room in proportion to how warm they are (Newton cooling). A coil
 * that reaches its limit cuts out until it has half cooled.
 *
 * Limitations: forces between two dipoles only (no eddy currents, saturation or magnets disturbing each other), the
 * object cannot turn its poles away, the current switches instantly, the plane is upright and two-dimensional, and
 * rolling, air and impact losses are single constants.
 */
export type Material = "magnet" | "steel" | "aluminium";
export type Pole = "N" | "S";

export interface Coil {
  readonly x: number;
  readonly y: number;
  /** Which pole faces the object. */
  readonly pole: Pole;
  /** Current when energised, as a multiple of the rated current. */
  readonly current: number;
}

export interface Body2 {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** Rolling resistance coefficient. */
  readonly friction: number;
}

/** Strength K of a magnet at rated current acting on the object, N·m⁴ (per kilogram of the standard object). */
export const COUPLING = 4200;
/** Softening length a, m: the size of the magnets. */
export const SOFTENING = 3;
export const BALL_RADIUS = 0.35;
export const MAGNET_RADIUS = 0.45;
/** Share of the normal speed kept after a bounce. */
export const RESTITUTION = 0.35;
/** Linear air damping, 1/s. */
export const AIR_DAMPING = 0.08;

/** +1 pulls, −1 pushes, 0 nothing. */
export function forceSign(material: Material, pole: Pole): -1 | 0 | 1 {
  if (material === "aluminium") return 0;
  if (material === "steel") return 1;
  return pole === "S" ? 1 : -1;
}

/** Size of the force (N) at distance r from a coil carrying `current`. */
export function magnetPullForce(r: number, current: number): number {
  assertNonNegative(r, "r");
  assertNonNegative(current, "current");
  return (3 * COUPLING * current * r) / (r * r + SOFTENING * SOFTENING) ** 2.5;
}

export function magnetPotential(r: number, current: number, sign: -1 | 0 | 1): number {
  return (-sign * COUPLING * current) / (r * r + SOFTENING * SOFTENING) ** 1.5;
}

/** Force on the object from the energised coils, N. */
export function magneticForce(body: Pick<Body2, "x" | "y">, material: Material, coils: readonly Coil[]): { readonly fx: number; readonly fy: number } {
  let fx = 0;
  let fy = 0;
  for (const coil of coils) {
    const dx = coil.x - body.x;
    const dy = coil.y - body.y;
    const r = Math.hypot(dx, dy);
    if (r === 0) continue;
    const f = forceSign(material, coil.pole) * magnetPullForce(r, coil.current);
    fx += (f * dx) / r;
    fy += (f * dy) / r;
  }
  return { fx, fy };
}

/** The field direction and relative strength of the energised coils at a point, for drawing field lines. */
export function fieldAt(x: number, y: number, coils: readonly Coil[]): { readonly bx: number; readonly by: number } {
  let bx = 0;
  let by = 0;
  for (const coil of coils) {
    const dx = x - coil.x;
    const dy = y - coil.y;
    const r = Math.max(Math.hypot(dx, dy), MAGNET_RADIUS);
    // Seen from outside, field leaves a north face and enters a south face.
    const strength = ((coil.pole === "N" ? 1 : -1) * coil.current) / r ** 3;
    bx += (strength * dx) / r;
    by += (strength * dy) / r;
  }
  return { bx, by };
}

export interface Rope {
  readonly x: number;
  readonly y: number;
  readonly length: number;
}

export interface Surroundings {
  readonly mass: number;
  readonly material: Material;
  /** Energised coils only. */
  readonly coils: readonly Coil[];
  /** Solid magnet bodies, energised or not. */
  readonly solids: readonly { readonly x: number; readonly y: number }[];
  readonly segments: readonly Segment[];
  readonly rope?: Rope;
}

export interface BodyStep extends Body2 {
  /** Fastest speed at which something was struck during this step, m/s. */
  readonly impact: number;
}

function bounce(state: { x: number; y: number; vx: number; vy: number }, px: number, py: number, reach: number, friction: number, dt: number): number {
  const dx = state.x - px;
  const dy = state.y - py;
  const distance = Math.hypot(dx, dy);
  if (distance >= reach || distance === 0) return 0;
  const nx = dx / distance;
  const ny = dy / distance;
  state.x = px + nx * reach;
  state.y = py + ny * reach;
  const normal = state.vx * nx + state.vy * ny;
  if (normal >= 0) return 0;
  const hit = -normal;
  // A very soft touch is resting contact: no bounce.
  const keep = hit > 0.6 ? RESTITUTION : 0;
  let tx = state.vx - normal * nx;
  let ty = state.vy - normal * ny;
  const along = Math.hypot(tx, ty);
  const loss = friction * Math.max(hit * (1 + keep), STANDARD_GRAVITY * Math.max(0, ny) * dt);
  const scale = along > 0 ? Math.max(0, along - loss) / along : 0;
  tx *= scale;
  ty *= scale;
  state.vx = tx + hit * keep * nx;
  state.vy = ty + hit * keep * ny;
  return hit;
}

/** Advances the object with semi-implicit Euler in four substeps. */
export function stepMagneticBody(body: Body2, surroundings: Surroundings, dt: number): BodyStep {
  assertPositive(dt, "dt");
  assertPositive(surroundings.mass, "mass");
  const state = { x: body.x, y: body.y, vx: body.vx, vy: body.vy };
  const h = dt / 4;
  let impact = 0;
  for (let i = 0; i < 4; i += 1) {
    const { fx, fy } = magneticForce(state, surroundings.material, surroundings.coils);
    state.vx += (fx / surroundings.mass - AIR_DAMPING * state.vx) * h;
    state.vy += (fy / surroundings.mass - STANDARD_GRAVITY - AIR_DAMPING * state.vy) * h;
    state.x += state.vx * h;
    state.y += state.vy * h;
    for (const segment of surroundings.segments) {
      const sx = segment.x2 - segment.x1;
      const sy = segment.y2 - segment.y1;
      const t = clamp(((state.x - segment.x1) * sx + (state.y - segment.y1) * sy) / (sx * sx + sy * sy || 1), 0, 1);
      impact = Math.max(impact, bounce(state, segment.x1 + t * sx, segment.y1 + t * sy, BALL_RADIUS, segment.friction, h));
    }
    for (const solid of surroundings.solids) impact = Math.max(impact, bounce(state, solid.x, solid.y, BALL_RADIUS + MAGNET_RADIUS, 0.2, h));
    const rope = surroundings.rope;
    if (rope) {
      const dx = state.x - rope.x;
      const dy = state.y - rope.y;
      const distance = Math.hypot(dx, dy);
      if (distance > rope.length) {
        // A taut string stops outward motion without pushing back.
        const nx = dx / distance;
        const ny = dy / distance;
        state.x = rope.x + nx * rope.length;
        state.y = rope.y + ny * rope.length;
        const out = state.vx * nx + state.vy * ny;
        if (out > 0) {
          state.vx -= out * nx;
          state.vy -= out * ny;
        }
      }
    }
  }
  return { ...state, impact };
}

/** Coil temperature as a share of its limit. */
export const HEAT_PER_SECOND = 0.22;
export const COOL_RATE = 0.12;

export function stepCoilHeat(heat: number, current: number, energised: boolean, dt: number): number {
  assertNonNegative(heat, "heat");
  const heating = energised ? HEAT_PER_SECOND * current * current : 0;
  return Math.max(0, heat + (heating - COOL_RATE * heat) * dt);
}
