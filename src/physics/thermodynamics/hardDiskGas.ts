import { assertNonNegative, assertPositive } from "../core";
import { lnBinomial } from "./statisticalEntropy";

/**
 * A two-dimensional gas of hard disks: kinetic theory you can watch.
 *
 * Molecules are equal disks of mass m moving in straight lines between collisions. Disk–disk collisions are
 * elastic (equal masses swap the velocity components along the line of centres). Side walls reflect. The floor
 * either reflects, or, when it has a temperature T_w, acts as a diffuse thermal wall: a molecule leaves it with a
 * velocity drawn from the flux-weighted Maxwell distribution at T_w (normal speed Rayleigh-distributed, sideways
 * speed Gaussian, both with σ = √(k T_w / m)). That is how a hot plate heats a gas.
 *
 * The top is either a fixed lid or a piston of mass M under gravity g. A molecule hitting the moving piston
 * collides elastically in one dimension. In two dimensions the mean kinetic energy per molecule is k T (two degrees
 * of freedom), the "pressure" is a force per unit length, and the ideal gas law reads P × area = N k T. The piston
 * balances where the gas pushes up as hard as gravity pulls down: N k T / h = M g, so h = N k T / (M g). Its height
 * jiggles by about 1/√N because there are only N molecules.
 *
 * An optional partition with a door splits the box in two. With the door shut molecules bounce off it; with it open
 * they pass through the gap. Mixing two kinds of molecule raises the entropy S/k = ln Ω, with Ω the number of ways
 * to share each kind between the halves.
 *
 * Units: any consistent set (the game uses m = 1 and k = 1). Limitations: a time-stepped (not event-driven)
 * simulation, so a fast pair can occasionally overlap slightly; no gravity on the molecules; the partition and walls
 * act at the molecule's centre; the piston only moves up and down, without friction.
 */

export interface GasMolecule {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** 0 or 1: the two colours in the mixing game. */
  readonly kind: number;
}

export interface Piston {
  /** Height of the piston's underside above the floor. */
  readonly y: number;
  readonly v: number;
  readonly mass: number;
  readonly gravity: number;
  /** Stops below and above the piston. */
  readonly minY: number;
  readonly maxY: number;
}

export interface GasBox {
  readonly width: number;
  /** Height of a fixed lid (ignored when there is a piston). */
  readonly height: number;
  readonly radius: number;
  readonly mass: number;
  /** k T of the floor when it is a thermal wall, or null for a reflecting floor. */
  readonly floorKT: number | null;
  readonly partition: { readonly x: number; readonly gapLow: number; readonly gapHigh: number; readonly open: boolean } | null;
}

export interface GasStep {
  readonly molecules: GasMolecule[];
  readonly piston: Piston | null;
  /** True when the piston bumped into its upper stop during this step. */
  readonly pistonHitTop: boolean;
  /** Molecules that went through the door: + left to right, − right to left, per kind. */
  readonly crossings: readonly { readonly kind: number; readonly direction: 1 | -1; readonly speed: number }[];
}

function gaussian(random: () => number): number {
  const u = Math.max(1e-12, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** A molecule leaving a thermal wall at k T: normal speed from the Rayleigh distribution, sideways Gaussian. */
export function sampleWallVelocity(kT: number, mass: number, random: () => number): { readonly normal: number; readonly tangential: number } {
  assertPositive(kT, "kT");
  assertPositive(mass, "mass");
  const sigma = Math.sqrt(kT / mass);
  return { normal: sigma * Math.sqrt(-2 * Math.log(Math.max(1e-12, random()))), tangential: sigma * gaussian(random) };
}

/** Molecules placed on a grid in a region, with velocities from the 2D Maxwell distribution at k T. */
export function createGas(
  count: number,
  region: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number },
  kT: number,
  mass: number,
  random: () => number,
  kindOf: (index: number) => number = () => 0,
): GasMolecule[] {
  assertNonNegative(count, "count");
  const columns = Math.max(1, Math.ceil(Math.sqrt((count * (region.right - region.left)) / (region.top - region.bottom))));
  const rows = Math.max(1, Math.ceil(count / columns));
  const sigma = Math.sqrt(kT / mass);
  return Array.from({ length: count }, (_, index) => ({
    x: region.left + ((index % columns) + 0.5) * ((region.right - region.left) / columns),
    y: region.bottom + (Math.floor(index / columns) + 0.5) * ((region.top - region.bottom) / rows),
    vx: sigma * gaussian(random),
    vy: sigma * gaussian(random),
    kind: kindOf(index),
  }));
}

/** k T of a 2D gas from its mean kinetic energy (two degrees of freedom: ⟨½ m v²⟩ = k T). */
export function calculateGasKT(molecules: readonly GasMolecule[], mass: number): number {
  if (molecules.length === 0) return 0;
  return molecules.reduce((sum, molecule) => sum + 0.5 * mass * (molecule.vx ** 2 + molecule.vy ** 2), 0) / molecules.length;
}

/** Height at which a piston of mass M balances N molecules at k T in 2D: h = N k T / (M g). */
export function calculatePistonBalanceHeight(count: number, kT: number, pistonMass: number, gravity: number): number {
  assertNonNegative(count, "count");
  assertNonNegative(kT, "kT");
  assertPositive(pistonMass, "pistonMass");
  assertPositive(gravity, "gravity");
  return (count * kT) / (pistonMass * gravity);
}

/** The k T needed to hold the piston at height h: k T = M g h / N. */
export function calculateKTForHeight(count: number, height: number, pistonMass: number, gravity: number): number {
  assertPositive(count, "count");
  assertNonNegative(height, "height");
  return (pistonMass * gravity * height) / count;
}

/**
 * Mixing entropy in units of k for two kinds shared between two halves: ln C(N₀, n₀) + ln C(N₁, n₁), where n is
 * how many of each kind are on the left. It is largest when each kind is split evenly.
 */
export function calculateMixingEntropy(leftCounts: readonly [number, number], totals: readonly [number, number]): number {
  return lnBinomial(totals[0], leftCounts[0]) + lnBinomial(totals[1], leftCounts[1]);
}

/** The largest mixing entropy for these totals (each kind split as evenly as possible). */
export function calculateMaximumMixingEntropy(totals: readonly [number, number]): number {
  return calculateMixingEntropy([Math.floor(totals[0] / 2), Math.floor(totals[1] / 2)], totals);
}

/** Advances the gas, the walls and the piston by one time step `dt`. */
export function stepHardDiskGas(molecules: readonly GasMolecule[], box: GasBox, piston: Piston | null, dt: number, random: () => number): GasStep {
  assertPositive(box.width, "width");
  assertPositive(box.radius, "radius");
  assertPositive(box.mass, "mass");
  assertNonNegative(dt, "dt");
  const r = box.radius;
  const crossings: { kind: number; direction: 1 | -1; speed: number }[] = [];

  // Piston: falls under gravity between its stops.
  let nextPiston = piston;
  let pistonHitTop = false;
  if (piston) {
    let v = piston.v - piston.gravity * dt;
    let y = piston.y + v * dt;
    if (y <= piston.minY) {
      y = piston.minY;
      v = Math.max(0, v);
    }
    if (y >= piston.maxY) {
      y = piston.maxY;
      if (v > 0) pistonHitTop = true;
      v = Math.min(0, v);
    }
    nextPiston = { ...piston, y, v };
  }
  const top = nextPiston ? nextPiston.y : box.height;

  const moved = molecules.map((molecule) => {
    let { vx, vy } = molecule;
    let x = molecule.x + vx * dt;
    let y = molecule.y + vy * dt;
    if (x < r) {
      x = 2 * r - x;
      vx = Math.abs(vx);
    } else if (x > box.width - r) {
      x = 2 * (box.width - r) - x;
      vx = -Math.abs(vx);
    }
    if (y < r) {
      y = 2 * r - y;
      if (box.floorKT !== null && box.floorKT > 0) {
        const leaving = sampleWallVelocity(box.floorKT, box.mass, random);
        vx = leaving.tangential;
        vy = leaving.normal;
      } else {
        vy = Math.abs(vy);
      }
    }
    if (y > top - r) {
      y = Math.max(r, 2 * (top - r) - y);
      if (nextPiston && vy > nextPiston.v) {
        const m = box.mass;
        const M = nextPiston.mass;
        const V = nextPiston.v;
        const vAfter = ((m - M) * vy + 2 * M * V) / (m + M);
        const VAfter = ((M - m) * V + 2 * m * vy) / (m + M);
        vy = vAfter;
        nextPiston = { ...nextPiston, v: VAfter };
      } else if (!nextPiston) {
        vy = -Math.abs(vy);
      }
    }
    const wall = box.partition;
    if (wall && (molecule.x - wall.x) * (x - wall.x) < 0) {
      const throughDoor = wall.open && y > wall.gapLow && y < wall.gapHigh;
      if (throughDoor) {
        crossings.push({ kind: molecule.kind, direction: x > wall.x ? 1 : -1, speed: Math.hypot(vx, vy) });
      } else {
        x = 2 * wall.x - x;
        vx = -vx;
      }
    }
    return { x, y, vx, vy, kind: molecule.kind };
  });

  // Disk–disk collisions: equal masses exchange the velocity components along the line of centres.
  const diameterSquared = (2 * r) ** 2;
  const wall = box.partition;
  for (let i = 0; i < moved.length; i += 1) {
    const a = moved[i]!;
    for (let j = i + 1; j < moved.length; j += 1) {
      const b = moved[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared >= diameterSquared || distanceSquared === 0) continue;
      if (wall && (a.x - wall.x) * (b.x - wall.x) < 0 && !(wall.open && a.y > wall.gapLow && a.y < wall.gapHigh)) continue;
      const approach = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy;
      if (approach >= 0) continue;
      const k = approach / distanceSquared;
      a.vx += k * dx;
      a.vy += k * dy;
      b.vx -= k * dx;
      b.vy -= k * dy;
    }
  }
  return { molecules: moved, piston: nextPiston, pistonHitTop, crossings };
}
