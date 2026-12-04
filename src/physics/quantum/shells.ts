/**
 * How the electrons of a light atom fill its shells (Atom Builder, ROADMAP task 304): at most 2 in the first shell,
 * 8 in the second and 8 in the third before the fourth starts.
 *
 * Limitations: this is the school shell model of the first twenty electrons, filled from the inside. It ignores
 * sub-shells, and beyond twenty electrons the order of filling is no longer that simple.
 */
export const SHELL_CAPACITIES: readonly number[] = Object.freeze([2, 8, 8, 2]);

export function electronShells(electrons: number): number[] {
  if (!Number.isInteger(electrons) || electrons < 0 || electrons > 20) {
    throw new RangeError("The shell model covers 0 to 20 electrons.");
  }
  const shells: number[] = [];
  let left = electrons;
  for (const capacity of SHELL_CAPACITIES) {
    if (left === 0) break;
    shells.push(Math.min(capacity, left));
    left -= Math.min(capacity, left);
  }
  return shells;
}
