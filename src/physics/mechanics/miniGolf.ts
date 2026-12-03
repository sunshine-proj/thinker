import { STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * A golf ball rolling on a three-dimensional mini-golf course.
 *
 * The course is a height field z = h(x, y) over plan coordinates x and y (metres), made of smooth ramps and
 * mounds, with straight walls, patches of different surfaces, moving obstacles and one cup.
 *
 * Slopes and banks: for a solid ball rolling without slipping on the surface, Lagrange's equations in plan
 * coordinates give a = −∇h ((5/7) g + vᵀHv) / (1 + |∇h|²), where H is the matrix of second derivatives. On a flat
 * incline this is (5/7) g sin θ along the slope (part of the energy goes into spinning the ball); the vᵀHv term is
 * what lets a fast ball swing up a bank or dip through a bowl. Total energy is conserved when there is no resistance.
 * Rolling resistance: the surface slows a rolling ball with a nearly constant deceleration μ_r g cos θ, so a ball
 * putted at speed v on flat ground stops after v²/(2 μ_r g). (Putting greens are measured this way with a
 * "stimpmeter": a ball released at 1.83 m/s rolls 2–4 m, so μ_r ≈ 0.05–0.08.)
 * Walls: the speed along the wall is kept and the speed into the wall is reversed and multiplied by the coefficient of
 * restitution e. A moving obstacle is far heavier than the ball: the same rule applies in the obstacle's own frame.
 * The cup: a ball whose centre passes over it is captured if it is slow enough; faster balls skip over
 * (about 1.3 m/s for a straight putt, after Holmes, 1991).
 *
 * Units: metres, seconds, radians. Integration: fixed small steps (semi-implicit Euler, dt ≤ 5 ms).
 *
 * Limitations: the ball always rolls (no skidding after the putt, no sliding on steep ice) and never leaves the
 * ground; its radius is taken to be small compared with the curvature of the surface; spin does not curve the path;
 * walls are straight, upright and taller than the ball; capture is all-or-nothing at one speed.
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

export type TerrainFeature =
  /**
   * A straight slope across the whole course: the height rises by `rise` (negative: falls) as `axis` goes from
   * `from` to `to`, and stays level outside. Both ends are rounded over `RAMP_BLEND` so the ball never meets a kink.
   */
  | { readonly kind: "ramp"; readonly axis: "x" | "y"; readonly from: number; readonly to: number; readonly rise: number }
  /** A smooth Gaussian hill (positive height) or hollow (negative) of width `radius` (its standard deviation). */
  | { readonly kind: "mound"; readonly x: number; readonly y: number; readonly height: number; readonly radius: number };

export type GolfObstacle =
  /** Blades turning about a pivot, like a windmill lying flat. */
  | { readonly kind: "spinner"; readonly x: number; readonly y: number; readonly length: number; readonly blades: number; readonly angularSpeed: number; readonly phase: number; readonly restitution: number }
  /** A wall sliding to and fro: its centre line `a`–`b` moves by `travel` × sin(2πt/period + phase). */
  | { readonly kind: "slider"; readonly a: Vector; readonly b: Vector; readonly travel: Vector; readonly period: number; readonly phase: number; readonly restitution: number };

export interface GolfCourse {
  readonly walls: readonly GolfWall[];
  readonly zones: readonly GolfZone[];
  readonly terrain: readonly TerrainFeature[];
  readonly obstacles: readonly GolfObstacle[];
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

/** Length over which each end of a ramp is rounded, m. */
export const RAMP_BLEND = 0.2;

export interface TerrainSample {
  readonly height: number;
  /** First derivatives of the height. */
  readonly dx: number;
  readonly dy: number;
  /** Second derivatives of the height, 1/m. */
  readonly dxx: number;
  readonly dxy: number;
  readonly dyy: number;
}

/** Height, slope and curvature of a rounded ramp at position u along its axis. */
function rampProfile(u: number, from: number, to: number, rise: number): { readonly height: number; readonly slope: number; readonly curvature: number } {
  const length = to - from;
  const blend = Math.min(RAMP_BLEND, length / 2);
  const middle = rise / (length - blend);
  const t = u - from;
  if (t <= 0) return { height: 0, slope: 0, curvature: 0 };
  if (t >= length) return { height: rise, slope: 0, curvature: 0 };
  if (t < blend) return { height: (middle * t * t) / (2 * blend), slope: (middle * t) / blend, curvature: middle / blend };
  if (t > length - blend) {
    const left = length - t;
    return { height: rise - (middle * left * left) / (2 * blend), slope: (middle * left) / blend, curvature: -middle / blend };
  }
  return { height: middle * (t - blend / 2), slope: middle, curvature: 0 };
}

export function sampleTerrain(course: Pick<GolfCourse, "terrain">, x: number, y: number): TerrainSample {
  let height = 0;
  let dx = 0;
  let dy = 0;
  let dxx = 0;
  let dxy = 0;
  let dyy = 0;
  for (const feature of course.terrain) {
    if (feature.kind === "ramp") {
      if (!(feature.to > feature.from)) throw new RangeError("A ramp needs to > from.");
      const profile = rampProfile(feature.axis === "x" ? x : y, feature.from, feature.to, feature.rise);
      height += profile.height;
      if (feature.axis === "x") {
        dx += profile.slope;
        dxx += profile.curvature;
      } else {
        dy += profile.slope;
        dyy += profile.curvature;
      }
    } else {
      assertPositive(feature.radius, "mound radius");
      const px = x - feature.x;
      const py = y - feature.y;
      const variance = feature.radius ** 2;
      const value = feature.height * Math.exp(-(px * px + py * py) / (2 * variance));
      height += value;
      dx += (-px / variance) * value;
      dy += (-py / variance) * value;
      dxx += ((px * px) / variance - 1) * (value / variance);
      dyy += ((py * py) / variance - 1) * (value / variance);
      dxy += ((px * py) / variance ** 2) * value;
    }
  }
  return { height, dx, dy, dxx, dxy, dyy };
}

/** Plan-view acceleration of a ball rolling on the surface with velocity v, without rolling resistance, m/s². */
export function surfaceAcceleration(sample: TerrainSample, velocity: Vector, gravity: number): Vector {
  const curvature = sample.dxx * velocity.x ** 2 + 2 * sample.dxy * velocity.x * velocity.y + sample.dyy * velocity.y ** 2;
  const factor = -(ROLLING_SPHERE_FACTOR * gravity + curvature) / (1 + sample.dx ** 2 + sample.dy ** 2);
  return { x: factor * sample.dx, y: factor * sample.dy };
}

/** Deceleration from rolling resistance on this patch of the course, μ_r g cos θ. */
export function resistanceAt(course: GolfCourse, x: number, y: number): number {
  const { dx, dy } = sampleTerrain(course, x, y);
  return (GOLF_SURFACES[surfaceAt(course, x, y)].rollingResistance * course.gravity) / Math.sqrt(1 + dx * dx + dy * dy);
}

export interface MovingWall extends GolfWall {
  /** Velocity of the obstacle at a point on it, m/s. */
  velocityAt(point: Vector): Vector;
}

/** The walls of the moving obstacles at time t (seconds since the hole began). */
export function obstacleWalls(course: Pick<GolfCourse, "obstacles">, t: number): MovingWall[] {
  return course.obstacles.flatMap((obstacle): MovingWall[] => {
    if (obstacle.kind === "spinner") {
      const pivot = { x: obstacle.x, y: obstacle.y };
      const velocityAt = (p: Vector) => ({ x: -obstacle.angularSpeed * (p.y - pivot.y), y: obstacle.angularSpeed * (p.x - pivot.x) });
      return Array.from({ length: obstacle.blades }, (_, blade) => {
        const angle = obstacle.phase + obstacle.angularSpeed * t + (2 * Math.PI * blade) / obstacle.blades;
        return { a: pivot, b: { x: pivot.x + obstacle.length * Math.cos(angle), y: pivot.y + obstacle.length * Math.sin(angle) }, restitution: obstacle.restitution, velocityAt };
      });
    }
    assertPositive(obstacle.period, "slider period");
    const rate = (2 * Math.PI) / obstacle.period;
    const offset = Math.sin(rate * t + obstacle.phase);
    const speed = rate * Math.cos(rate * t + obstacle.phase);
    const velocity = { x: obstacle.travel.x * speed, y: obstacle.travel.y * speed };
    const move = (p: Vector) => ({ x: p.x + obstacle.travel.x * offset, y: p.y + obstacle.travel.y * offset });
    return [{ a: move(obstacle.a), b: move(obstacle.b), restitution: obstacle.restitution, velocityAt: () => velocity }];
  });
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
  if (Math.hypot(ball.vx, ball.vy) >= 0.005) return false;
  const slope = surfaceAcceleration(sampleTerrain(course, ball.x, ball.y), { x: 0, y: 0 }, course.gravity);
  return Math.hypot(slope.x, slope.y) <= resistanceAt(course, ball.x, ball.y);
}

/** One small step (dt ≤ 5 ms) starting at time t. Returns the new ball and what happened. */
export function stepGolfBall(course: GolfCourse, ball: GolfBall, dt: number, t = 0): { readonly ball: GolfBall; readonly events: readonly GolfEvent[] } {
  assertPositive(dt, "dt");
  const events: GolfEvent[] = [];
  if (surfaceAt(course, ball.x, ball.y) === "water") return { ball: { ...ball, vx: 0, vy: 0 }, events: ["water"] };
  const resistance = resistanceAt(course, ball.x, ball.y);
  const slope = surfaceAcceleration(sampleTerrain(course, ball.x, ball.y), { x: ball.vx, y: ball.vy }, course.gravity);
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
  const still = () => ({ x: 0, y: 0 });
  const walls: readonly MovingWall[] = [...obstacleWalls(course, t + dt), ...course.walls.map((wall) => ({ ...wall, velocityAt: still }))];
  for (const wall of walls) {
    const near = closestOnSegment(wall.a, wall.b, { x, y });
    const gap = Math.hypot(x - near.x, y - near.y);
    if (gap >= GOLF_BALL_RADIUS || gap === 0) continue;
    const normal = { x: (x - near.x) / gap, y: (y - near.y) / gap };
    const moving = wall.velocityAt(near);
    const relative = { x: vx - moving.x, y: vy - moving.y };
    const reflected = reflectOffWall(relative, normal, wall.restitution);
    if (reflected !== relative) {
      events.push("wall");
      vx = reflected.x + moving.x;
      vy = reflected.y + moving.y;
    }
    x = near.x + normal.x * GOLF_BALL_RADIUS;
    y = near.y + normal.y * GOLF_BALL_RADIUS;
  }
  if (Math.hypot(x - course.hole.x, y - course.hole.y) < HOLE_RADIUS) {
    if (Math.hypot(vx, vy) <= CAPTURE_SPEED) return { ball: { x: course.hole.x, y: course.hole.y, vx: 0, vy: 0 }, events: [...events, "holed"] };
    events.push("lip");
  }
  return { ball: { x, y, vx, vy }, events };
}
