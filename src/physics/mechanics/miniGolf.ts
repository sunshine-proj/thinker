import { STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * A golf ball rolling on a mini-golf course, seen from above.
 *
 * Rolling resistance: the turf, ice or sand slows a rolling ball with a nearly constant deceleration μ_r g, so a ball
 * putted at speed v on a flat surface stops after v²/(2 μ_r g). (Putting greens are measured this way with a
 * "stimpmeter": a ball released at 1.83 m/s rolls 2–4 m, so μ_r ≈ 0.05–0.08.)
 * Slopes: a solid ball rolling without slipping speeds up downhill at (5/7) g sin θ, not g sin θ, because part of the
 * energy goes into spinning it.
 * Walls: the speed along the wall is kept and the speed into the wall is reversed and multiplied by the coefficient of
 * restitution e. With e = 1 the ball leaves at the angle it came in at; with e < 1 it leaves at a flatter angle.
 * The hole: a ball whose centre passes over the cup is captured if it is slow enough; faster balls skip over the hole
 * (about 1.3 m/s for a straight putt, after Holmes, 1991).
 *
 * Units: metres, seconds. Integration: fixed small steps (semi-implicit Euler).
 *
 * Limitations: the ball always rolls (no skidding just after the putt, no sliding on steep ice), spin does not curve
 * the path, walls are straight and rigid, and capture is all-or-nothing at one speed.
 */
export const GOLF_BALL_RADIUS = 0.02135;
export const HOLE_RADIUS = 0.054;
/** Fastest ball the cup can catch, m/s. */
export const CAPTURE_SPEED = 1.3;
/** Factor for a rolling solid sphere on a slope: a = (5/7) g sin θ. */
export const ROLLING_SPHERE_FACTOR = 5 / 7;

export type GolfSurfaceId = "green" | "ice" | "sand" | "water";

export const GOLF_SURFACES: Readonly<Record<GolfSurfaceId, { readonly name: string; readonly rollingResistance: number }>> = Object.freeze({
  green: { name: "Green", rollingResistance: 0.065 },
  ice: { name: "Ice", rollingResistance: 0.012 },
  sand: { name: "Sand", rollingResistance: 0.45 },
  water: { name: "Water", rollingResistance: Infinity },
});

export interface Vector {
  readonly x: number;
  readonly y: number;
}

export interface GolfWall {
  readonly a: Vector;
  readonly b: Vector;
  readonly restitution: number;
}

export interface GolfZone {
  readonly surface: GolfSurfaceId;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface GolfSlope {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Slope angle, degrees. */
  readonly angle: number;
  /** Downhill direction (any length). */
  readonly downhill: Vector;
}

export interface GolfCourse {
  readonly walls: readonly GolfWall[];
  readonly zones: readonly GolfZone[];
  readonly slopes: readonly GolfSlope[];
  readonly hole: Vector;
  readonly gravity: number;
}

export interface GolfBall {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export type GolfEvent = "wall" | "holed" | "water" | "lip";

const inside = (box: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;

/** Surface under a point: the last zone that covers it, or green. */
export function surfaceAt(course: GolfCourse, x: number, y: number): GolfSurfaceId {
  let surface: GolfSurfaceId = "green";
  for (const zone of course.zones) if (inside(zone, x, y)) surface = zone.surface;
  return surface;
}

/** Downhill acceleration vector at a point, m/s². */
export function slopeAcceleration(course: GolfCourse, x: number, y: number): Vector {
  let ax = 0;
  let ay = 0;
  for (const slope of course.slopes) {
    if (!inside(slope, x, y)) continue;
    const length = Math.hypot(slope.downhill.x, slope.downhill.y);
    const magnitude = ROLLING_SPHERE_FACTOR * course.gravity * Math.sin((slope.angle * Math.PI) / 180);
    ax += (magnitude * slope.downhill.x) / length;
    ay += (magnitude * slope.downhill.y) / length;
  }
  return { x: ax, y: ay };
}

/** Distance a ball putted at `speed` rolls on flat ground of this surface: v² / (2 μ_r g). */
export function calculateRollDistance(speed: number, rollingResistance: number, gravity = STANDARD_GRAVITY): number {
  assertNonNegative(speed, "speed");
  assertPositive(rollingResistance, "rollingResistance");
  assertPositive(gravity, "gravity");
  return speed ** 2 / (2 * rollingResistance * gravity);
}

/** Putt speed needed to roll `distance` on flat ground. */
export function calculatePuttSpeed(distance: number, rollingResistance: number, gravity = STANDARD_GRAVITY): number {
  assertNonNegative(distance, "distance");
  assertPositive(rollingResistance, "rollingResistance");
  return Math.sqrt(2 * rollingResistance * gravity * distance);
}

/** Velocity after hitting a wall with unit normal n (pointing back towards the ball). */
export function reflectOffWall(velocity: Vector, normal: Vector, restitution: number): Vector {
  if (restitution < 0 || restitution > 1) throw new RangeError("Restitution must be between 0 and 1.");
  const length = Math.hypot(normal.x, normal.y);
  assertPositive(length, "normal length");
  const nx = normal.x / length;
  const ny = normal.y / length;
  const into = velocity.x * nx + velocity.y * ny;
  if (into >= 0) return velocity;
  const tx = velocity.x - into * nx;
  const ty = velocity.y - into * ny;
  return { x: tx - restitution * into * nx, y: ty - restitution * into * ny };
}

/** Closest point on segment ab to p. */
function closestOnSegment(a: Vector, b: Vector, p: Vector): Vector {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** True when the ball would stay put here: too slow to move and the slope can't overcome rolling resistance. */
export function isAtRest(course: GolfCourse, ball: GolfBall): boolean {
  const surface = surfaceAt(course, ball.x, ball.y);
  const slope = slopeAcceleration(course, ball.x, ball.y);
  return Math.hypot(ball.vx, ball.vy) < 0.005 && Math.hypot(slope.x, slope.y) <= GOLF_SURFACES[surface].rollingResistance * course.gravity;
}

/** One small step (dt ≤ ~5 ms). Returns the new ball and what happened. */
export function stepGolfBall(course: GolfCourse, ball: GolfBall, dt: number): { readonly ball: GolfBall; readonly events: readonly GolfEvent[] } {
  assertPositive(dt, "dt");
  const events: GolfEvent[] = [];
  const surface = surfaceAt(course, ball.x, ball.y);
  if (surface === "water") return { ball: { ...ball, vx: 0, vy: 0 }, events: ["water"] };
  const resistance = GOLF_SURFACES[surface].rollingResistance * course.gravity;
  const slope = slopeAcceleration(course, ball.x, ball.y);
  let vx = ball.vx + slope.x * dt;
  let vy = ball.vy + slope.y * dt;
  const speed = Math.hypot(vx, vy);
  // Rolling resistance slows the ball but never pushes it backwards.
  if (speed <= resistance * dt) {
    vx = 0;
    vy = 0;
  } else {
    vx -= (resistance * dt * vx) / speed;
    vy -= (resistance * dt * vy) / speed;
  }
  let x = ball.x + vx * dt;
  let y = ball.y + vy * dt;
  for (const wall of course.walls) {
    const near = closestOnSegment(wall.a, wall.b, { x, y });
    const gap = Math.hypot(x - near.x, y - near.y);
    if (gap >= GOLF_BALL_RADIUS || gap === 0) continue;
    const normal = { x: (x - near.x) / gap, y: (y - near.y) / gap };
    const reflected = reflectOffWall({ x: vx, y: vy }, normal, wall.restitution);
    if (reflected.x !== vx || reflected.y !== vy) events.push("wall");
    vx = reflected.x;
    vy = reflected.y;
    x = near.x + normal.x * GOLF_BALL_RADIUS;
    y = near.y + normal.y * GOLF_BALL_RADIUS;
  }
  if (Math.hypot(x - course.hole.x, y - course.hole.y) < HOLE_RADIUS) {
    if (Math.hypot(vx, vy) <= CAPTURE_SPEED) return { ball: { x: course.hole.x, y: course.hole.y, vx: 0, vy: 0 }, events: [...events, "holed"] };
    events.push("lip");
  }
  return { ball: { x, y, vx, vy }, events };
}
