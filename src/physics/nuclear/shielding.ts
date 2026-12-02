import { assertNonNegative, assertPositive } from "../core";

/**
 * Stopping alpha, beta and gamma radiation.
 *
 * Alpha particles lose their energy in short, dense tracks. Their range in air follows Geiger's rule
 * R_air(cm) = 0.318 E^1.5 (E in MeV, about 4–7 MeV), and in a solid the Bragg–Kleeman rule scales it,
 * R = 3.2 × 10⁻⁴ √A_eff / ρ × R_air (ρ in g/cm³), so a sheet of paper stops them.
 *
 * Beta particles (electrons) come with a spread of energies up to E_max. Their largest range, as an areal density,
 * follows Katz and Penfold: R(g/cm²) = 0.412 E^(1.265 − 0.0954 ln E) for 0.01–2.5 MeV. Thinner layers let through
 * roughly the fraction exp(−μ_β ρ x) with the empirical μ_β = 17 E_max^−1.14 cm²/g; layers at least R thick stop
 * them all. A few millimetres of aluminium stop the betas of common sources.
 *
 * Gamma rays have no range: each layer lets through the fraction exp(−(μ/ρ) ρ x), with the mass attenuation
 * coefficient μ/ρ from NIST XCOM (narrow beam, coherent scattering included). Lead, being dense, halves them in
 * about half a centimetre to a centimetre.
 *
 * Inputs: MeV, cm, g/cm³. Limitations: narrow-beam gamma attenuation (no build-up of scattered photons), the
 * empirical beta formula ignores the spectrum's shape, bremsstrahlung X-rays from betas stopped in lead are left
 * out, and only the two gamma energies in the table are supported.
 */
export type RayKind = "alpha" | "beta" | "gamma";

export interface Ray {
  readonly kind: RayKind;
  /** Alpha energy, beta maximum energy, or gamma energy, MeV. */
  readonly energyMeV: number;
}

export type ShieldMaterialId = "paper" | "aluminium" | "lead";

export interface ShieldMaterial {
  readonly id: ShieldMaterialId;
  readonly name: string;
  /** g/cm³. */
  readonly density: number;
  /** √A_eff for the Bragg–Kleeman rule. */
  readonly rootMassNumber: number;
  /** Mass attenuation coefficients μ/ρ (cm²/g) for the supported gamma energies. */
  readonly gammaAttenuation: Readonly<Record<string, number>>;
}

/** Gamma energies with tabulated coefficients: Cs-137 (0.662 MeV) and the mean Co-60 line (1.25 MeV). */
export const GAMMA_ENERGIES = Object.freeze([0.662, 1.25]);

export const SHIELD_MATERIALS: Readonly<Record<ShieldMaterialId, ShieldMaterial>> = Object.freeze({
  // Paper treated as cellulose, C6H10O5: √A_eff = Σ nA / Σ n√A = 162 / 50.8.
  paper: { id: "paper", name: "Paper", density: 0.8, rootMassNumber: 3.19, gammaAttenuation: { "0.662": 0.0857, "1.25": 0.0632 } },
  aluminium: { id: "aluminium", name: "Aluminium", density: 2.699, rootMassNumber: Math.sqrt(26.98), gammaAttenuation: { "0.662": 0.0748, "1.25": 0.055 } },
  lead: { id: "lead", name: "Lead", density: 11.35, rootMassNumber: Math.sqrt(207.2), gammaAttenuation: { "0.662": 0.1101, "1.25": 0.0588 } },
});

/** Alpha range in air, cm (Geiger's rule). */
export function calculateAlphaRangeInAir(energyMeV: number): number {
  assertPositive(energyMeV, "energyMeV");
  return 0.318 * energyMeV ** 1.5;
}

/** Alpha range in a material, cm (Bragg–Kleeman). */
export function calculateAlphaRange(energyMeV: number, material: ShieldMaterial): number {
  return ((3.2e-4 * material.rootMassNumber) / material.density) * calculateAlphaRangeInAir(energyMeV);
}

/** Largest beta range, g/cm² (Katz–Penfold). */
export function calculateBetaRange(maxEnergyMeV: number): number {
  if (!(maxEnergyMeV >= 0.01 && maxEnergyMeV <= 2.5)) throw new RangeError("The Katz–Penfold rule covers 0.01–2.5 MeV.");
  return 0.412 * maxEnergyMeV ** (1.265 - 0.0954 * Math.log(maxEnergyMeV));
}

export function calculateGammaAttenuation(energyMeV: number, material: ShieldMaterial): number {
  const coefficient = material.gammaAttenuation[String(energyMeV)];
  if (coefficient === undefined) throw new RangeError(`No attenuation data for ${energyMeV} MeV gammas.`);
  return coefficient * material.density;
}

/** Thickness (cm) that halves a gamma beam. */
export function calculateHalfValueLayer(energyMeV: number, material: ShieldMaterial): number {
  return Math.LN2 / calculateGammaAttenuation(energyMeV, material);
}

/** Fraction of rays that get through one layer of `thicknessCm` of the material. */
export function calculateTransmission(ray: Ray, material: ShieldMaterial, thicknessCm: number): number {
  assertNonNegative(thicknessCm, "thicknessCm");
  assertPositive(ray.energyMeV, "energyMeV");
  if (thicknessCm === 0) return 1;
  if (ray.kind === "alpha") return thicknessCm >= calculateAlphaRange(ray.energyMeV, material) ? 0 : 1;
  if (ray.kind === "beta") {
    const areal = material.density * thicknessCm;
    if (areal >= calculateBetaRange(ray.energyMeV)) return 0;
    return Math.exp(-17 * ray.energyMeV ** -1.14 * areal);
  }
  return Math.exp(-calculateGammaAttenuation(ray.energyMeV, material) * thicknessCm);
}

/**
 * Fraction that gets through a stack of layers. Ranges add up across layers: alphas stop once the layers' thicknesses,
 * each as a fraction of the alpha's range in that material, add up to 1; betas stop once the total areal density
 * reaches their range, and are thinned by exp(−μ_β Σρx) before that. Gammas are thinned by each layer in turn.
 */
export function calculateStackTransmission(ray: Ray, layers: readonly { readonly material: ShieldMaterial; readonly thicknessCm: number }[]): number {
  for (const layer of layers) assertNonNegative(layer.thicknessCm, "thicknessCm");
  if (ray.kind === "alpha") {
    const used = layers.reduce((sum, layer) => sum + layer.thicknessCm / calculateAlphaRange(ray.energyMeV, layer.material), 0);
    return used >= 1 ? 0 : 1;
  }
  if (ray.kind === "beta") {
    const areal = layers.reduce((sum, layer) => sum + layer.material.density * layer.thicknessCm, 0);
    if (areal === 0) return 1;
    return areal >= calculateBetaRange(ray.energyMeV) ? 0 : Math.exp(-17 * ray.energyMeV ** -1.14 * areal);
  }
  return layers.reduce((fraction, layer) => fraction * calculateTransmission(ray, layer.material, layer.thicknessCm), 1);
}
