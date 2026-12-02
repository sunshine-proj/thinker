import { ATOMIC_MASS_UNIT_MEV } from "../core";
import { NEUTRON_MASS_U, findNuclide } from "./nuclides";

/**
 * Energy released by nuclear reactions, from measured masses (E = Δm c²).
 *
 * Q = (Σ m_before − Σ m_after) c², with 1 u c² = 931.494 MeV. Neutral atomic masses are used for every nucleus
 * (and the atomic mass of H-1 for a proton), so the electrons cancel as long as the total proton number is the same
 * on both sides. Q > 0: the products are lighter and the missing mass comes out as energy (fusing light nuclei,
 * splitting heavy ones). Q < 0: energy must be put in, and the products are heavier.
 *
 * Inputs: particle names, either a nuclide symbol from `NUCLIDES` ("H-2", "U-235") or "n" for a neutron. A reaction
 * must conserve both the proton number Z and the mass number A, or it is rejected.
 *
 * Limitations: masses are atomic-mass-evaluation values rounded to the digits in `NUCLIDES`; the energy carried
 * away by neutrinos (in the net proton–proton chain) is not separated out; fission is shown with one typical pair
 * of fragments, while real fission gives a spread of fragment pairs and Q ≈ 200 MeV on average including the
 * fragments' later decays.
 */
export type Particle = string;

export function particleMassU(particle: Particle): number {
  return particle === "n" ? NEUTRON_MASS_U : findNuclide(particle).atomicMass;
}

export function particleNumbers(particle: Particle): { readonly protons: number; readonly massNumber: number } {
  if (particle === "n") return { protons: 0, massNumber: 1 };
  const nuclide = findNuclide(particle);
  return { protons: nuclide.protons, massNumber: nuclide.massNumber };
}

const total = (particles: readonly Particle[], pick: (p: Particle) => number) => particles.reduce((sum, p) => sum + pick(p), 0);

/** True when Z and A are both the same before and after. */
export function conservesNucleons(before: readonly Particle[], after: readonly Particle[]): boolean {
  return (
    total(before, (p) => particleNumbers(p).protons) === total(after, (p) => particleNumbers(p).protons) &&
    total(before, (p) => particleNumbers(p).massNumber) === total(after, (p) => particleNumbers(p).massNumber)
  );
}

/** Total mass in u. */
export function calculateTotalMassU(particles: readonly Particle[]): number {
  return total(particles, particleMassU);
}

/** Q-value in MeV; positive when energy is released. */
export function calculateQValueMeV(before: readonly Particle[], after: readonly Particle[]): number {
  if (before.length === 0 || after.length === 0) throw new RangeError("A reaction needs particles on both sides.");
  if (!conservesNucleons(before, after)) throw new RangeError("The reaction must keep the same numbers of protons and nucleons.");
  return (calculateTotalMassU(before) - calculateTotalMassU(after)) * ATOMIC_MASS_UNIT_MEV;
}

export interface NuclearReaction {
  readonly id: string;
  readonly name: string;
  readonly kind: "fusion" | "fission" | "capture" | "split";
  readonly before: readonly Particle[];
  readonly after: readonly Particle[];
}

/** Well-known reactions, written with the nuclides in the table. */
export const NUCLEAR_REACTIONS: readonly NuclearReaction[] = Object.freeze([
  { id: "d-t", name: "D + T fusion", kind: "fusion", before: ["H-2", "H-3"], after: ["He-4", "n"] },
  { id: "d-he3", name: "D + helium-3 fusion", kind: "fusion", before: ["H-2", "He-3"], after: ["He-4", "H-1"] },
  { id: "p-li7", name: "Proton + lithium-7", kind: "fusion", before: ["H-1", "Li-7"], after: ["He-4", "He-4"] },
  { id: "n-li6", name: "Neutron + lithium-6 (tritium breeding)", kind: "capture", before: ["n", "Li-6"], after: ["H-3", "He-4"] },
  { id: "triple-alpha", name: "Triple-alpha (stars making carbon)", kind: "fusion", before: ["He-4", "He-4", "He-4"], after: ["C-12"] },
  { id: "u235-fission", name: "Uranium-235 fission", kind: "fission", before: ["n", "U-235"], after: ["Ba-141", "Kr-92", "n", "n", "n"] },
  { id: "c12-split", name: "Splitting carbon-12 into helium", kind: "split", before: ["C-12"], after: ["He-4", "He-4", "He-4"] },
  { id: "he4-split", name: "Splitting helium-4 into deuterons", kind: "split", before: ["He-4"], after: ["H-2", "H-2"] },
  { id: "o16-split", name: "Splitting oxygen-16 into carbon and helium", kind: "split", before: ["O-16"], after: ["C-12", "He-4"] },
]);

const key = (particles: readonly Particle[]) => [...particles].sort().join("+");

/** The reaction whose starting particles are exactly these (in any order), if any. */
export function findReaction(before: readonly Particle[]): NuclearReaction | undefined {
  const wanted = key(before);
  return NUCLEAR_REACTIONS.find((reaction) => key(reaction.before) === wanted);
}
