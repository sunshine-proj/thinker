import { assertPositive } from "../core";

/**
 * Pin-jointed trusses (sticks tied at their ends), solved with the direct stiffness method.
 *
 * Each stick carries force only along its length. Stretched by δ it pulls with T = (E A / L) δ (tension, positive);
 * squeezed it pushes (compression, negative). The joints must balance: for every free joint the stick forces plus the
 * load add up to zero. Assembling every stick's stiffness into K and solving K u = f for the joint movements u gives
 * all the forces at once, for any number of sticks. If K cannot be solved, the frame is a mechanism: it can fold
 * without stretching any stick (a square without a diagonal), which is why triangles make strong bridges.
 *
 * Failure: a stick in tension fails when its knots pull apart (a fixed strength); a stick in compression buckles at
 * Euler's load for a pinned column, P = π² E I / L², so long sticks buckle much more easily than short ones.
 *
 * Inputs SI (m, N, Pa, m², m⁴). Limitations: small movements (linear), loads only at joints, sticks weightless,
 * perfectly straight sticks and frictionless pin joints.
 */
export interface TrussJoint {
  readonly x: number;
  readonly y: number;
  /** A support holds the joint in place. */
  readonly fixed?: boolean;
}

export interface TrussMember {
  readonly a: number;
  readonly b: number;
}

export interface StickMaterial {
  /** Young's modulus, Pa. */
  readonly youngsModulus: number;
  readonly diameter: number;
  /** Tension at which the knots give way, N. */
  readonly knotStrength: number;
}

/** A dry twig 5 mm thick (green wood, E ≈ 10 GPa), tied with string. */
export const TWIG: StickMaterial = Object.freeze({ youngsModulus: 1e10, diameter: 0.005, knotStrength: 30 });

export const stickArea = (material: StickMaterial) => (Math.PI * material.diameter ** 2) / 4;
export const stickSecondMoment = (material: StickMaterial) => (Math.PI * material.diameter ** 4) / 64;

/** Euler buckling load of a pin-ended stick of length L, N. */
export function calculateBucklingLoad(material: StickMaterial, length: number): number {
  assertPositive(length, "length");
  return (Math.PI ** 2 * material.youngsModulus * stickSecondMoment(material)) / length ** 2;
}

export interface TrussLoad {
  readonly joint: number;
  /** Force in newtons (y up). */
  readonly fx: number;
  readonly fy: number;
}

export interface TrussSolution {
  /** False when the frame can fold (a mechanism). */
  readonly rigid: boolean;
  /** Force in each member, N: positive tension, negative compression. */
  readonly forces: readonly number[];
  /** Fraction of each member's strength used (1 = breaks or buckles). */
  readonly utilisation: readonly number[];
  readonly displacements: readonly { readonly x: number; readonly y: number }[];
}

export const memberLength = (joints: readonly TrussJoint[], member: TrussMember) => {
  const a = joints[member.a] as TrussJoint;
  const b = joints[member.b] as TrussJoint;
  return Math.hypot(b.x - a.x, b.y - a.y);
};

/** Solves the truss for the loads. */
export function solveTruss(joints: readonly TrussJoint[], members: readonly TrussMember[], loads: readonly TrussLoad[], material: StickMaterial = TWIG): TrussSolution {
  const free: number[] = [];
  joints.forEach((joint, i) => {
    if (!joint.fixed) free.push(2 * i, 2 * i + 1);
  });
  const index = new Map(free.map((dof, k) => [dof, k]));
  const n = free.length;
  const ea = material.youngsModulus * stickArea(material);
  const k: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const f = new Array<number>(n).fill(0);
  for (const member of members) {
    const length = memberLength(joints, member);
    assertPositive(length, "member length");
    const a = joints[member.a] as TrussJoint;
    const b = joints[member.b] as TrussJoint;
    const c = (b.x - a.x) / length;
    const s = (b.y - a.y) / length;
    const stiffness = ea / length;
    const dofs = [2 * member.a, 2 * member.a + 1, 2 * member.b, 2 * member.b + 1];
    const direction = [-c, -s, c, s];
    for (let i = 0; i < 4; i += 1) {
      const row = index.get(dofs[i] as number);
      if (row === undefined) continue;
      for (let j = 0; j < 4; j += 1) {
        const column = index.get(dofs[j] as number);
        if (column === undefined) continue;
        (k[row] as number[])[column] = ((k[row] as number[])[column] as number) + stiffness * (direction[i] as number) * (direction[j] as number);
      }
    }
  }
  for (const load of loads) {
    const rx = index.get(2 * load.joint);
    const ry = index.get(2 * load.joint + 1);
    if (rx !== undefined) f[rx] = (f[rx] as number) + load.fx;
    if (ry !== undefined) f[ry] = (f[ry] as number) + load.fy;
  }
  const u = solveLinear(k, f);
  const displacements = joints.map((_, i) => ({ x: u ? (index.has(2 * i) ? (u[index.get(2 * i) as number] as number) : 0) : 0, y: u ? (index.has(2 * i + 1) ? (u[index.get(2 * i + 1) as number] as number) : 0) : 0 }));
  if (!u) return { rigid: false, forces: members.map(() => 0), utilisation: members.map(() => Infinity), displacements };
  const forces = members.map((member) => {
    const length = memberLength(joints, member);
    const a = joints[member.a] as TrussJoint;
    const b = joints[member.b] as TrussJoint;
    const c = (b.x - a.x) / length;
    const s = (b.y - a.y) / length;
    const da = displacements[member.a] as { x: number; y: number };
    const db = displacements[member.b] as { x: number; y: number };
    return (ea / length) * ((db.x - da.x) * c + (db.y - da.y) * s);
  });
  const utilisation = forces.map((force, i) => (force >= 0 ? force / material.knotStrength : -force / calculateBucklingLoad(material, memberLength(joints, members[i] as TrussMember))));
  return { rigid: true, forces, utilisation, displacements };
}

/** Gaussian elimination with partial pivoting; null when the matrix is singular (a mechanism). */
export function solveLinear(matrix: readonly (readonly number[])[], rhs: readonly number[]): number[] | null {
  const n = rhs.length;
  if (n === 0) return [];
  const a = matrix.map((row, i) => [...row, rhs[i] as number]);
  const scale = Math.max(...matrix.map((row, i) => Math.abs(row[i] as number)), 1e-300);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) if (Math.abs((a[row] as number[])[col] as number) > Math.abs((a[pivot] as number[])[col] as number)) pivot = row;
    if (Math.abs((a[pivot] as number[])[col] as number) < scale * 1e-9) return null;
    [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
    const top = a[col] as number[];
    for (let row = col + 1; row < n; row += 1) {
      const r = a[row] as number[];
      const factor = (r[col] as number) / (top[col] as number);
      if (factor === 0) continue;
      for (let j = col; j <= n; j += 1) r[j] = (r[j] as number) - factor * (top[j] as number);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    const r = a[row] as number[];
    let sum = r[n] as number;
    for (let j = row + 1; j < n; j += 1) sum -= (r[j] as number) * (x[j] as number);
    x[row] = sum / (r[row] as number);
  }
  return x;
}
