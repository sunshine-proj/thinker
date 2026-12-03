import { STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * Billiard balls on a snooker table: sliding, rolling, spin, ball-to-ball collisions, cushions and pockets.
 *
 * Coordinates: x along the table, y across it, z up; the origin is the centre of the playing surface. SI units.
 *
 * Cloth: the point of a ball touching the cloth moves with u = (v_x − R ω_y, v_y + R ω_x). While u ≠ 0 the ball slides:
 * friction −μ_s g û accelerates the centre and turns the ball (I = 2/5 m R²), so u shrinks at (7/2) μ_s g without
 * changing direction, and sliding ends after t = 2|u₀|/(7 μ_s g). A ball struck without spin then rolls at 5/7 of its
 * speed. A rolling ball slows at μ_r g. Spin about the vertical axis (side) dies away at a constant rate.
 * Balls: equal masses, an instantaneous impulse along the line of centres with restitution e. Each keeps its spin, which
 * is what makes follow and draw: after a full hit the cue ball stops and its spin then drives it on or back.
 * Cushions: the speed into the cushion is reversed and multiplied by e_c; friction along the cushion, limited by μ_c
 * times the normal impulse, acts on the side spin and the sliding speed.
 * Cue: the tip gives the cue ball its speed V along the aim; hitting off centre by (side, height) in ball radii gives
 * vertical spin 5 V side / (2R) and top or back spin 5 V height / (2R). A height of 0.4 R gives pure rolling at once.
 * Pockets: a ball whose centre comes within a pocket's capture radius is potted.
 *
 * Integration: steps are divided so no ball moves more than a quarter of its radius before contacts are checked.
 *
 * Limitations: no friction between balls (no throw or spin transfer), no swerve or squirt from side spin, the cue is
 * level (no jumps or massé), cushions and pocket jaws are modelled as rigid lines at ball-centre height, pockets are
 * circles, and simultaneous contacts are resolved one pair at a time.
 */
export const BALL_RADIUS = 0.02625;
export const BALL_MASS = 0.142;
export const TABLE_LENGTH = 3.569;
export const TABLE_WIDTH = 1.778;
export const HALF_LENGTH = TABLE_LENGTH / 2;
export const HALF_WIDTH = TABLE_WIDTH / 2;
export const SLIDING_FRICTION = 0.2;
export const ROLLING_FRICTION = 0.012;
/** Rate at which vertical spin dies away, rad/s². */
export const SIDE_SPIN_DECAY = 12;
export const BALL_RESTITUTION = 0.95;
export const CUSHION_RESTITUTION = 0.82;
export const CUSHION_FRICTION = 0.2;
export const MAX_CUE_SPEED = 7;
/** Furthest from the centre the tip may strike, in ball radii (beyond this a real cue slips). */
export const MAX_TIP_OFFSET = 0.5;
const CORNER_JAW = 0.085;
const MIDDLE_JAW = 0.062;
const REST_SPEED = 0.004;

export interface Ball {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Angular velocity, rad/s. */
  readonly wx: number;
  readonly wy: number;
  readonly wz: number;
  readonly potted: boolean;
}

export interface Pocket {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export const POCKETS: readonly Pocket[] = Object.freeze([
  { x: -HALF_LENGTH - 0.018, y: -HALF_WIDTH - 0.018, radius: 0.066 },
  { x: 0, y: -HALF_WIDTH - 0.042, radius: 0.06 },
  { x: HALF_LENGTH + 0.018, y: -HALF_WIDTH - 0.018, radius: 0.066 },
  { x: -HALF_LENGTH - 0.018, y: HALF_WIDTH + 0.018, radius: 0.066 },
  { x: 0, y: HALF_WIDTH + 0.042, radius: 0.06 },
  { x: HALF_LENGTH + 0.018, y: HALF_WIDTH + 0.018, radius: 0.066 },
]);

export interface Cushion {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

/** The six cushions, with gaps at the pockets. */
export const CUSHIONS: readonly Cushion[] = Object.freeze([
  ...[-HALF_WIDTH, HALF_WIDTH].flatMap((y) => [
    { ax: -HALF_LENGTH + CORNER_JAW, ay: y, bx: -MIDDLE_JAW, by: y },
    { ax: MIDDLE_JAW, ay: y, bx: HALF_LENGTH - CORNER_JAW, by: y },
  ]),
  ...[-HALF_LENGTH, HALF_LENGTH].map((x) => ({ ax: x, ay: -HALF_WIDTH + CORNER_JAW, bx: x, by: HALF_WIDTH - CORNER_JAW })),
]);

export const restingBall = (id: number, x: number, y: number): Ball => ({ id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, potted: false });

export const isMoving = (ball: Ball): boolean => !ball.potted && (ball.vx !== 0 || ball.vy !== 0 || ball.wz !== 0 || ball.wx !== 0 || ball.wy !== 0);

/** Velocity of the point of the ball touching the cloth, m/s. */
export function slipVelocity(ball: Ball): { readonly x: number; readonly y: number } {
  return { x: ball.vx - BALL_RADIUS * ball.wy, y: ball.vy + BALL_RADIUS * ball.wx };
}

/** The cue ball just after the strike. `direction` is the aim in radians; side > 0 strikes right of centre, height > 0 above. */
export function strikeBall(ball: Ball, direction: number, speed: number, side = 0, height = 0): Ball {
  assertNonNegative(speed, "speed");
  if (speed > MAX_CUE_SPEED) throw new RangeError(`The cue ball cannot be struck faster than ${MAX_CUE_SPEED} m/s.`);
  if (Math.hypot(side, height) > MAX_TIP_OFFSET + 1e-9) throw new RangeError("The tip is too far from the centre of the ball.");
  const dx = Math.cos(direction);
  const dy = Math.sin(direction);
  const roll = (5 * speed * height) / (2 * BALL_RADIUS);
  return { ...ball, vx: speed * dx, vy: speed * dy, wx: -roll * dy, wy: roll * dx, wz: (5 * speed * side) / (2 * BALL_RADIUS) };
}

/** One ball on the cloth for `dt` seconds (no contacts): sliding, then rolling, then rest. */
export function advanceOnCloth(ball: Ball, dt: number, gravity = STANDARD_GRAVITY): Ball {
  assertPositive(dt, "dt");
  if (!isMoving(ball)) return ball;
  let { x, y, vx, vy, wx, wy } = ball;
  const wz = Math.sign(ball.wz) * Math.max(0, Math.abs(ball.wz) - SIDE_SPIN_DECAY * dt);
  let left = dt;
  const slip = slipVelocity(ball);
  const slipSpeed = Math.hypot(slip.x, slip.y);
  if (slipSpeed > 1e-6) {
    const slideTime = (2 * slipSpeed) / (7 * SLIDING_FRICTION * gravity);
    const t = Math.min(left, slideTime);
    const ax = (-SLIDING_FRICTION * gravity * slip.x) / slipSpeed;
    const ay = (-SLIDING_FRICTION * gravity * slip.y) / slipSpeed;
    x += vx * t + 0.5 * ax * t * t;
    y += vy * t + 0.5 * ay * t * t;
    vx += ax * t;
    vy += ay * t;
    wx += ((5 * ay) / (2 * BALL_RADIUS)) * t;
    wy -= ((5 * ax) / (2 * BALL_RADIUS)) * t;
    left -= t;
    if (left <= 0) return { ...ball, x, y, vx, vy, wx, wy, wz };
  }
  // Rolling: the spin matches the speed and both die away together.
  const speed = Math.hypot(vx, vy);
  const drop = ROLLING_FRICTION * gravity * left;
  if (speed <= Math.max(drop, REST_SPEED)) return { ...ball, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz };
  const scale = (speed - drop) / speed;
  x += vx * left * (1 + scale) * 0.5;
  y += vy * left * (1 + scale) * 0.5;
  vx *= scale;
  vy *= scale;
  return { ...ball, x, y, vx, vy, wx: -vy / BALL_RADIUS, wy: vx / BALL_RADIUS, wz };
}

/** Both balls after touching, or null if they are apart or already separating. */
export function collideBalls(a: Ball, b: Ball, restitution = BALL_RESTITUTION): readonly [Ball, Ball, number] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= 2 * BALL_RADIUS || distance === 0) return null;
  const nx = dx / distance;
  const ny = dy / distance;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return null;
  const change = ((1 + restitution) / 2) * closing;
  const push = (2 * BALL_RADIUS - distance) / 2;
  return [
    { ...a, x: a.x - nx * push, y: a.y - ny * push, vx: a.vx - change * nx, vy: a.vy - change * ny },
    { ...b, x: b.x + nx * push, y: b.y + ny * push, vx: b.vx + change * nx, vy: b.vy + change * ny },
    closing,
  ];
}

/** The ball after bouncing off a cushion whose inward unit normal is (nx, ny). */
export function bounceOffCushion(ball: Ball, nx: number, ny: number): Ball {
  const into = ball.vx * nx + ball.vy * ny;
  if (into >= 0) return ball;
  const tx = -ny;
  const ty = nx;
  const along = ball.vx * tx + ball.vy * ty;
  // Speed of the ball's surface along the cushion where they touch.
  const rub = along - BALL_RADIUS * ball.wz;
  const limit = CUSHION_FRICTION * (1 + CUSHION_RESTITUTION) * -into;
  const change = -Math.sign(rub) * Math.min(limit, (2 / 7) * Math.abs(rub));
  const out = -into * CUSHION_RESTITUTION;
  return {
    ...ball,
    vx: out * nx + (along + change) * tx,
    vy: out * ny + (along + change) * ty,
    wz: ball.wz - (5 * change) / (2 * BALL_RADIUS),
  };
}

export type TableEvent =
  | { readonly kind: "ball"; readonly a: number; readonly b: number; readonly speed: number; readonly x: number; readonly y: number }
  | { readonly kind: "cushion"; readonly a: number; readonly speed: number; readonly x: number; readonly y: number }
  | { readonly kind: "pot"; readonly a: number; readonly pocket: number; readonly x: number; readonly y: number };

function contactCushions(ball: Ball, events: TableEvent[]): Ball {
  // Balls well inside the table cannot be touching anything at its edge.
  if (Math.abs(ball.x) < HALF_LENGTH - BALL_RADIUS && Math.abs(ball.y) < HALF_WIDTH - BALL_RADIUS) return ball;
  let current = ball;
  for (const cushion of CUSHIONS) {
    const ex = cushion.bx - cushion.ax;
    const ey = cushion.by - cushion.ay;
    const t = Math.max(0, Math.min(1, ((current.x - cushion.ax) * ex + (current.y - cushion.ay) * ey) / (ex * ex + ey * ey)));
    const px = cushion.ax + t * ex;
    const py = cushion.ay + t * ey;
    const gap = Math.hypot(current.x - px, current.y - py);
    if (gap >= BALL_RADIUS || gap === 0) continue;
    const nx = (current.x - px) / gap;
    const ny = (current.y - py) / gap;
    const into = -(current.vx * nx + current.vy * ny);
    current = { ...bounceOffCushion(current, nx, ny), x: px + nx * BALL_RADIUS, y: py + ny * BALL_RADIUS };
    if (into > 0.05) events.push({ kind: "cushion", a: current.id, speed: into, x: px, y: py });
  }
  return current;
}

function pocketOf(ball: Ball): number {
  const index = POCKETS.findIndex((pocket) => Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < pocket.radius);
  if (index >= 0) return index;
  // A ball that got through a pocket mouth without crossing its circle is in the nearest pocket.
  if (Math.abs(ball.x) <= HALF_LENGTH + 0.05 && Math.abs(ball.y) <= HALF_WIDTH + 0.05) return -1;
  let best = 0;
  POCKETS.forEach((pocket, i) => {
    if (Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < Math.hypot(ball.x - POCKETS[best]!.x, ball.y - POCKETS[best]!.y)) best = i;
  });
  return best;
}

/** All balls for `dt` seconds. Returns the new balls and what happened. */
export function stepTable(balls: readonly Ball[], dt: number): { readonly balls: readonly Ball[]; readonly events: readonly TableEvent[] } {
  assertPositive(dt, "dt");
  const events: TableEvent[] = [];
  let fastest = 0;
  for (const ball of balls) if (!ball.potted) fastest = Math.max(fastest, Math.hypot(ball.vx, ball.vy) + BALL_RADIUS * Math.hypot(ball.wx, ball.wy));
  if (!balls.some(isMoving)) return { balls, events };
  const steps = Math.max(1, Math.ceil((fastest * dt) / (BALL_RADIUS / 4)));
  const h = dt / steps;
  const next = [...balls];
  for (let step = 0; step < steps; step += 1) {
    for (let i = 0; i < next.length; i += 1) {
      const ball = next[i]!;
      if (!isMoving(ball)) continue;
      next[i] = contactCushions(advanceOnCloth(ball, h), events);
      const pocket = pocketOf(next[i]!);
      if (pocket >= 0) {
        events.push({ kind: "pot", a: next[i]!.id, pocket, x: next[i]!.x, y: next[i]!.y });
        next[i] = { ...restingBall(next[i]!.id, POCKETS[pocket]!.x, POCKETS[pocket]!.y), potted: true };
      }
    }
    for (let i = 0; i < next.length; i += 1) {
      for (let j = i + 1; j < next.length; j += 1) {
        const a = next[i]!;
        const b = next[j]!;
        if (a.potted || b.potted) continue;
        if (Math.abs(a.x - b.x) >= 2 * BALL_RADIUS || Math.abs(a.y - b.y) >= 2 * BALL_RADIUS) continue;
        if (a.vx === 0 && a.vy === 0 && b.vx === 0 && b.vy === 0) continue;
        const hit = collideBalls(a, b);
        if (!hit) continue;
        next[i] = hit[0];
        next[j] = hit[1];
        events.push({ kind: "ball", a: a.id, b: b.id, speed: hit[2], x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
  return { balls: next, events };
}
