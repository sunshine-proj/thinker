import { assertNonNegative, assertPositive } from "../core";

/**
 * A stochastic, two-dimensional toy model of a fission chain reaction.
 *
 * Neutrons fly in straight lines inside a closed core. When one meets a fuel nucleus (a round "bumper") it causes
 * fission with probability `fissionChance`; otherwise it scatters off (mirror reflection). A fission removes the
 * neutron and releases ν new ones in random directions, with ν drawn from the measured distribution of prompt
 * neutrons from thermal fission of U-235 (mean 2.41). Neutrons that touch an inserted control rod are absorbed, and
 * neutrons that reach a gap in the wall leak out.
 *
 * The multiplication factor k is the number of neutrons born per neutron lost (absorbed in fission, in rods or by
 * leaking): k > 1 the population grows, k < 1 it dies out, k = 1 it holds steady (critical). Over a counting window,
 * k ≈ born / lost.
 *
 * Units are arbitrary "core units" (the game uses stage pixels) and seconds. Random numbers come from a seeded
 * generator kept in the state, so a run can be replayed exactly.
 *
 * Limitations: a cartoon geometry, one neutron speed (no slowing down in a moderator), no delayed neutrons (in a
 * real reactor about 0.65 % of the neutrons come seconds later, which is what makes it controllable), no fuel
 * burn-up and no temperature feedback.
 */

/** P(ν) for ν = 0…6 prompt neutrons from thermal-neutron fission of U-235 (Holden & Zucker), mean ≈ 2.41. */
export const U235_PROMPT_NEUTRONS: readonly number[] = Object.freeze([0.0317, 0.172, 0.3363, 0.3038, 0.1268, 0.0266, 0.0028]);

export const MEAN_PROMPT_NEUTRONS = U235_PROMPT_NEUTRONS.reduce((sum, p, nu) => sum + p * nu, 0) / U235_PROMPT_NEUTRONS.reduce((sum, p) => sum + p, 0);

/** One step of a seeded generator (mulberry32): returns a number in [0, 1) and the next seed. */
export function nextRandom(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** Draws ν from the U-235 distribution using a uniform number u in [0, 1). */
export function sampleFissionNeutrons(u: number): number {
  const totalWeight = U235_PROMPT_NEUTRONS.reduce((sum, p) => sum + p, 0);
  let left = u * totalWeight;
  for (let nu = 0; nu < U235_PROMPT_NEUTRONS.length; nu += 1) {
    left -= U235_PROMPT_NEUTRONS[nu] as number;
    if (left < 0) return nu;
  }
  return U235_PROMPT_NEUTRONS.length - 1;
}

export interface Neutron {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface FuelBumper {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface CoreLayout {
  readonly bounds: Box;
  readonly fuel: readonly FuelBumper[];
  readonly fissionChance: number;
  readonly speed: number;
  /** Gaps in the walls, as ranges along a side. */
  readonly gaps: readonly { readonly side: "top" | "bottom" | "left" | "right"; readonly from: number; readonly to: number }[];
}

export interface CoreState {
  readonly neutrons: readonly Neutron[];
  readonly seed: number;
}

export interface CoreTally {
  readonly fissions: number;
  readonly born: number;
  readonly absorbed: number;
  readonly leaked: number;
  /** Where fissions happened this step, for drawing flashes. */
  readonly flashes: readonly { readonly x: number; readonly y: number }[];
}

/** Neutrons lost this step (fission + rods + leaks). */
export const lostIn = (tally: CoreTally): number => tally.fissions + tally.absorbed + tally.leaked;

/** k estimated from counts over a window: neutrons born per neutron lost. */
export function calculateMultiplicationFactor(born: number, lost: number): number {
  assertNonNegative(born, "born");
  assertPositive(lost, "lost");
  return born / lost;
}

const inBox = (box: Box, x: number, y: number) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;

/** Neutrons fired from a point in evenly spread directions (a starter source). */
export function createSourceNeutrons(layout: CoreLayout, x: number, y: number, count: number, turn = 0): Neutron[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = turn + (2 * Math.PI * i) / count;
    return { x, y, vx: layout.speed * Math.cos(angle), vy: layout.speed * Math.sin(angle) };
  });
}

/**
 * Moves every neutron by dt and applies fission, scattering, rod absorption, leaks and wall reflections.
 * `rods` are the boxes currently filled by control rods. Keep dt short enough that a neutron moves less than a
 * bumper radius per step.
 */
export function stepCore(layout: CoreLayout, state: CoreState, rods: readonly Box[], dt: number): { readonly state: CoreState; readonly tally: CoreTally } {
  assertPositive(dt, "dt");
  let seed = state.seed;
  const random = () => {
    const [value, next] = nextRandom(seed);
    seed = next;
    return value;
  };
  const { bounds } = layout;
  const next: Neutron[] = [];
  const flashes: { x: number; y: number }[] = [];
  let fissions = 0;
  let born = 0;
  let absorbed = 0;
  let leaked = 0;
  for (const neutron of state.neutrons) {
    let { vx, vy } = neutron;
    let x = neutron.x + vx * dt;
    let y = neutron.y + vy * dt;
    if (rods.some((rod) => inBox(rod, x, y))) {
      absorbed += 1;
      continue;
    }
    const hit = layout.fuel.find((fuel) => Math.hypot(x - fuel.x, y - fuel.y) < fuel.r);
    if (hit) {
      if (random() < layout.fissionChance) {
        fissions += 1;
        flashes.push({ x: hit.x, y: hit.y });
        const nu = sampleFissionNeutrons(random());
        born += nu;
        for (let i = 0; i < nu; i += 1) {
          const angle = 2 * Math.PI * random();
          next.push({ x: hit.x + (hit.r + 1) * Math.cos(angle), y: hit.y + (hit.r + 1) * Math.sin(angle), vx: layout.speed * Math.cos(angle), vy: layout.speed * Math.sin(angle) });
        }
        continue;
      }
      // Scatter: reflect the velocity about the surface normal and step back outside.
      const nx = (x - hit.x) / Math.hypot(x - hit.x, y - hit.y);
      const ny = (y - hit.y) / Math.hypot(x - hit.x, y - hit.y);
      const dot = vx * nx + vy * ny;
      if (dot < 0) {
        vx -= 2 * dot * nx;
        vy -= 2 * dot * ny;
      }
      x = hit.x + nx * (hit.r + 0.5);
      y = hit.y + ny * (hit.r + 0.5);
    }
    let escaped = false;
    const gapAt = (side: "top" | "bottom" | "left" | "right", along: number) => layout.gaps.some((gap) => gap.side === side && along >= gap.from && along <= gap.to);
    if (x < bounds.x0) {
      if (gapAt("left", y)) escaped = true;
      else {
        x = 2 * bounds.x0 - x;
        vx = Math.abs(vx);
      }
    } else if (x > bounds.x1) {
      if (gapAt("right", y)) escaped = true;
      else {
        x = 2 * bounds.x1 - x;
        vx = -Math.abs(vx);
      }
    }
    if (!escaped && y < bounds.y0) {
      if (gapAt("top", x)) escaped = true;
      else {
        y = 2 * bounds.y0 - y;
        vy = Math.abs(vy);
      }
    } else if (!escaped && y > bounds.y1) {
      if (gapAt("bottom", x)) escaped = true;
      else {
        y = 2 * bounds.y1 - y;
        vy = -Math.abs(vy);
      }
    }
    if (escaped) {
      leaked += 1;
      continue;
    }
    next.push({ x, y, vx, vy });
  }
  return { state: { neutrons: next, seed }, tally: { fissions, born, absorbed, leaked, flashes } };
}
