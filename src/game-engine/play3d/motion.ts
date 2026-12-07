/**
 * Seeded randomness and particles for game rules and scenes. Everything here is pure, so games stay deterministic for a
 * given seed. These only move pictures; game physics always lives in `src/physics`.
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
