/**
 * Motion helpers for the arcade art kit (ROADMAP task 171): seeded randomness, easing and
 * tweening, squash and stretch, particles and a camera. Everything here is pure, so games
 * stay deterministic for a given seed and the helpers are unit tested. These only move
 * pictures; game physics always lives in `src/physics`.
 */

/** A small, fast seeded generator (mulberry32) returning numbers in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export type Easing = (t: number) => number;

/** Easing curves on [0, 1] with ease(0) = 0 and ease(1) = 1. */
export const EASINGS = Object.freeze({
  linear: (t: number) => clamp01(t),
  easeOutCubic: (t: number) => 1 - (1 - clamp01(t)) ** 3,
  easeInOutSine: (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2,
  /** Overshoots a little and settles, for things that pop into place. */
  easeOutBack: (t: number) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
  },
  /** A springy wobble, for celebrations. */
  easeOutElastic: (t: number) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) return x;
    return 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
});

/** Value between `from` and `to` at progress t (0–1) along an easing curve. */
export function tween(from: number, to: number, t: number, ease: Easing = EASINGS.easeOutCubic): number {
  return from + (to - from) * ease(t);
}

/**
 * Squash and stretch for a moving sprite: stretched along its motion, squashed across it,
 * with the area kept the same (scaleAlong · scaleAcross = 1). `amount` is 0 for no effect.
 */
export function squashStretch(speed: number, referenceSpeed: number, amount = 0.25): { readonly along: number; readonly across: number } {
  if (!(referenceSpeed > 0) || !Number.isFinite(speed)) {
    return { along: 1, across: 1 };
  }
  const along = 1 + amount * Math.min(1, Math.abs(speed) / referenceSpeed);
  return { along, across: 1 / along };
}

export interface Particle {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly age: number;
  readonly life: number;
  readonly size: number;
  readonly colour: string;
  readonly shape: "dot" | "spark" | "bubble" | "star";
}

export interface ParticleBurst {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  /** Typical launch speed, stage px/s. */
  readonly speed: number;
  /** Launch direction in radians (0 = right, −π/2 = up) and spread around it. */
  readonly direction?: number;
  readonly spread?: number;
  readonly life: number;
  readonly size: number;
  readonly colours: readonly string[];
  readonly shape?: Particle["shape"];
}

/** At most this many particles are kept, so effects never slow a phone down. */
export const MAX_PARTICLES = 160;

export function emitParticles(particles: readonly Particle[], burst: ParticleBurst, random: () => number): Particle[] {
  const spread = burst.spread ?? 2 * Math.PI;
  const direction = burst.direction ?? 0;
  const added: Particle[] = Array.from({ length: Math.max(0, Math.floor(burst.count)) }, () => {
    const angle = direction + (random() - 0.5) * spread;
    const speed = burst.speed * (0.4 + 0.6 * random());
    return {
      x: burst.x,
      y: burst.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: burst.life * (0.6 + 0.4 * random()),
      size: burst.size * (0.6 + 0.4 * random()),
      colour: burst.colours[Math.floor(random() * burst.colours.length)] ?? "#ffffff",
      shape: burst.shape ?? "dot",
    };
  });
  return [...particles, ...added].slice(-MAX_PARTICLES);
}

/** Moves particles with a constant pull (stage px/s², positive is down) and removes expired ones. */
export function stepParticles(particles: readonly Particle[], dt: number, gravity = 0, drag = 0): Particle[] {
  const damping = Math.exp(-drag * dt);
  return particles
    .map((particle) => ({
      ...particle,
      x: particle.x + particle.vx * dt,
      y: particle.y + particle.vy * dt,
      vx: particle.vx * damping,
      vy: (particle.vy + gravity * dt) * damping,
      age: particle.age + dt,
    }))
    .filter((particle) => particle.age < particle.life);
}

export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  /** Shake strength in stage px; decays to zero. */
  readonly shake: number;
}

export const STILL_CAMERA: Camera = Object.freeze({ x: 0, y: 0, zoom: 1, shake: 0 });

/** Starts or strengthens a shake (it never stacks above `maximum`). */
export const shakeCamera = (camera: Camera, strength: number, maximum = 14): Camera => ({
  ...camera,
  shake: Math.min(maximum, Math.max(camera.shake, strength)),
});

/** Eases the camera towards a target and lets the shake die away (half-life about 0.1 s). */
export function stepCamera(camera: Camera, target: { readonly x: number; readonly y: number; readonly zoom?: number }, dt: number, followRate = 4): Camera {
  const follow = 1 - Math.exp(-followRate * dt);
  const shake = camera.shake * Math.exp(-7 * dt);
  return {
    x: camera.x + (target.x - camera.x) * follow,
    y: camera.y + (target.y - camera.y) * follow,
    zoom: camera.zoom + ((target.zoom ?? camera.zoom) - camera.zoom) * follow,
    shake: shake < 0.05 ? 0 : shake,
  };
}

/** Shake offset at a moment in time; always zero with reduced motion. */
export function shakeOffset(camera: Camera, time: number, reducedMotion: boolean): { readonly x: number; readonly y: number } {
  if (reducedMotion || camera.shake === 0) {
    return { x: 0, y: 0 };
  }
  return { x: camera.shake * Math.sin(time * 71.3), y: camera.shake * Math.cos(time * 53.9) };
}
