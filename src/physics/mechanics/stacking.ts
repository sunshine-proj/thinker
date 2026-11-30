import { assertFiniteNumber, assertPositive } from "../core";

/**
 * Will a stack of blocks stand? Each block rests flat on the one below. A stack stands when,
 * for every block, the centre of mass of everything resting on it (that block's upper
 * neighbours together) lies above the block's top face, and the centre of mass of the whole
 * stack lies above the base. Otherwise the part above tips over the edge.
 *
 * Centre of mass of several blocks: x̄ = Σ mᵢ xᵢ / Σ mᵢ.
 *
 * Assumptions: rigid rectangular blocks of uniform density, centred horizontally at x, flat
 * contacts with enough friction that nothing slides, and slow placement (no impacts).
 * Limitations: two dimensions only; a centre of mass exactly over an edge counts as
 * standing (balanced on the edge).
 */
export interface StackBlock {
  /** Horizontal centre, m. */
  readonly x: number;
  readonly width: number;
  readonly mass: number;
}

export function calculateCentreOfMass(blocks: readonly StackBlock[]): number {
  if (blocks.length === 0) {
    throw new RangeError("At least one block is needed.");
  }
  let moment = 0;
  let mass = 0;
  for (const block of blocks) {
    assertFiniteNumber(block.x, "x");
    assertPositive(block.width, "width");
    assertPositive(block.mass, "mass");
    moment += block.mass * block.x;
    mass += block.mass;
  }
  return moment / mass;
}

/**
 * Index of the lowest support that fails (−1 for the base), or null when the stack stands.
 * `blocks` are listed bottom first; the base spans [baseLeft, baseRight].
 */
export function findTippingSupport(blocks: readonly StackBlock[], baseLeft: number, baseRight: number): number | null {
  if (blocks.length === 0) {
    return null;
  }
  const tolerance = 1e-9;
  const whole = calculateCentreOfMass(blocks);
  if (whole < baseLeft - tolerance || whole > baseRight + tolerance) {
    return -1;
  }
  for (let support = 0; support < blocks.length - 1; support += 1) {
    const above = calculateCentreOfMass(blocks.slice(support + 1));
    const block = blocks[support] as StackBlock;
    if (above < block.x - block.width / 2 - tolerance || above > block.x + block.width / 2 + tolerance) {
      return support;
    }
  }
  return null;
}
