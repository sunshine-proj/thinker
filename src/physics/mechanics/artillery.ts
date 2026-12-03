import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Shells over a battlefield seen from the side, and the ground they crater.
 *
 * Flight: gravity downwards plus quadratic drag relative to the moving air, a = −g ĵ − k |v − w| (v − w), where w is the
 * wind velocity and k (1/m) = ρ C_d A / (2m). In vacuum (k = 0) wind has no effect and the path is an exact parabola;
 * with air, a shell dropped from far up approaches the terminal speed √(g/k). Integrated with fourth-order Runge–Kutta.
 * Ground: heights at evenly spaced columns. A blast removes the soil inside a circle; soil above the hole drops into it.
 * Loose soil then slides until no neighbouring columns differ by more than the angle of repose, keeping its volume.
 * Damage: falls linearly from its full value at the centre of the blast to nothing at the blast radius.
 *
 * Limitations: the battlefield is a vertical plane (the 3D picture adds depth only for looks), the wind is uniform and
 * steady, shells do not spin or bounce, the blast does not push tanks, and soil moves column by column.
 */
export interface Shot {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface Air {
  readonly gravity: number;
  /** Wind velocity along x, m/s. */
  readonly wind: number;
  /** Drag constant k of the shell in this air, 1/m. 0 in vacuum. */
  readonly drag: number;
}

export function stepShot(shot: Shot, air: Air, dt: number): Shot {
  assertPositive(dt, "dt");
  assertPositive(air.gravity, "gravity");
  assertNonNegative(air.drag, "drag");
  assertFiniteNumber(air.wind, "wind");
  const slope = (s: Shot): Shot => {
    const rx = s.vx - air.wind;
    const speed = Math.hypot(rx, s.vy);
    return { x: s.vx, y: s.vy, vx: -air.drag * speed * rx, vy: -air.gravity - air.drag * speed * s.vy };
  };
  const add = (s: Shot, d: Shot, h: number): Shot => ({ x: s.x + d.x * h, y: s.y + d.y * h, vx: s.vx + d.vx * h, vy: s.vy + d.vy * h });
  const k1 = slope(shot);
  const k2 = slope(add(shot, k1, dt / 2));
  const k3 = slope(add(shot, k2, dt / 2));
  const k4 = slope(add(shot, k3, dt));
  const mix = (key: keyof Shot) => shot[key] + (dt / 6) * (k1[key] + 2 * k2[key] + 2 * k3[key] + k4[key]);
  return { x: mix("x"), y: mix("y"), vx: mix("vx"), vy: mix("vy") };
}

export interface Ground {
  /** Distance between columns, m. */
  readonly spacing: number;
  /** Height of each column, m. */
  readonly heights: readonly number[];
}

export function createGround(width: number, spacing: number, height: (x: number) => number): Ground {
  assertPositive(width, "width");
  assertPositive(spacing, "spacing");
  return { spacing, heights: Array.from({ length: Math.round(width / spacing) + 1 }, (_, i) => Math.max(0, height(i * spacing))) };
}

export const groundWidth = (ground: Ground): number => (ground.heights.length - 1) * ground.spacing;

export function groundHeight(ground: Ground, x: number): number {
  const at = Math.min(ground.heights.length - 1, Math.max(0, x / ground.spacing));
  const i = Math.min(ground.heights.length - 2, Math.floor(at));
  return ground.heights[i]! + (ground.heights[i + 1]! - ground.heights[i]!) * (at - i);
}

/** Total soil, m² of cross-section. */
export const soilVolume = (ground: Ground): number => ground.heights.reduce((sum, h) => sum + h, 0) * ground.spacing;

export function crater(ground: Ground, x: number, y: number, radius: number): Ground {
  assertPositive(radius, "radius");
  const heights = ground.heights.map((h, i) => {
    const dx = i * ground.spacing - x;
    if (Math.abs(dx) >= radius) return h;
    const half = Math.sqrt(radius * radius - dx * dx);
    const removed = Math.max(0, Math.min(h, y + half) - Math.max(0, y - half));
    return h - removed;
  });
  return { ...ground, heights };
}

/** The steepest slope loose soil holds, as rise over run (about 40°). */
export const REPOSE_SLOPE = 0.84;

/** One relaxation pass of loose soil. `settled` is true when nothing needed to move. */
export function settleGround(ground: Ground, slope = REPOSE_SLOPE): { readonly ground: Ground; readonly settled: boolean } {
  const limit = slope * ground.spacing;
  const heights = [...ground.heights];
  let settled = true;
  for (let i = 0; i < heights.length - 1; i += 1) {
    const difference = heights[i]! - heights[i + 1]!;
    const excess = Math.abs(difference) - limit;
    if (excess <= 0.01) continue;
    const move = (Math.sign(difference) * excess) / 2;
    heights[i]! -= move;
    heights[i + 1]! += move;
    settled = false;
  }
  return { ground: settled ? ground : { ...ground, heights }, settled };
}

export function blastDamage(distance: number, radius: number, fullDamage: number): number {
  assertNonNegative(distance, "distance");
  assertPositive(radius, "radius");
  assertNonNegative(fullDamage, "fullDamage");
  return Math.round(fullDamage * Math.max(0, 1 - distance / radius));
}
