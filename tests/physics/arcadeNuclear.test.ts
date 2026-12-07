import { HYDROGEN_ATOM_MASS_U, NEUTRON_MASS_U } from "../../src/physics/nuclear/nuclides";
import { describe, expect, it } from "vitest";
import {
  MEAN_PROMPT_NEUTRONS,
  NUCLEAR_REACTIONS,
  SHIELD_MATERIALS,
  U235_PROMPT_NEUTRONS,
  calculateAlphaRange,
  calculateAlphaRangeInAir,
  calculateBetaRange,
  calculateHalfValueLayer,
  calculateMultiplicationFactor,
  calculateQValueMeV,
  calculateStackTransmission,
  calculateTotalMassU,
  calculateTransmission,
  conservesNucleons,
  createSourceNeutrons,
  findReaction,
  lostIn,
  nextRandom,
  sampleFissionNeutrons,
  stepCore,
  type CoreLayout,
  type CoreState,
} from "../../src/physics/nuclear";

describe("reaction energies from measured masses", () => {
  it("matches the textbook Q-values", () => {
    const q = (id: string) => {
      const reaction = NUCLEAR_REACTIONS.find((r) => r.id === id)!;
      return calculateQValueMeV(reaction.before, reaction.after);
    };
    expect(q("d-t")).toBeCloseTo(17.59, 2);
    expect(q("d-he3")).toBeCloseTo(18.35, 2);
    expect(q("p-li7")).toBeCloseTo(17.35, 2);
    expect(q("n-li6")).toBeCloseTo(4.78, 2);
    expect(q("triple-alpha")).toBeCloseTo(7.27, 2);
    expect(q("u235-fission")).toBeGreaterThan(165);
    expect(q("u235-fission")).toBeLessThan(185);
    // Splitting light nuclei costs energy: exactly the reverse of fusing them.
    expect(q("c12-split")).toBeCloseTo(-q("triple-alpha"), 9);
    expect(q("he4-split")).toBeCloseTo(-23.85, 2);
    expect(q("o16-split")).toBeLessThan(0);
  });

  it("every listed reaction keeps Z and A, and a broken one is rejected", () => {
    for (const reaction of NUCLEAR_REACTIONS) expect(conservesNucleons(reaction.before, reaction.after), reaction.id).toBe(true);
    expect(() => calculateQValueMeV(["H-2", "H-3"], ["He-4"])).toThrow(RangeError);
    expect(() => calculateQValueMeV([], ["He-4"])).toThrow(RangeError);
    expect(() => calculateQValueMeV(["Xx-1"], ["n"])).toThrow(RangeError);
  });

  it("finds recipes in any order, and the missing mass is a tiny fraction", () => {
    expect(findReaction(["H-3", "H-2"])?.id).toBe("d-t");
    expect(findReaction(["U-235", "n"])?.id).toBe("u235-fission");
    expect(findReaction(["H-2", "H-2"])).toBeUndefined();
    const fission = NUCLEAR_REACTIONS.find((r) => r.id === "u235-fission")!;
    const before = calculateTotalMassU(fission.before);
    const fraction = (before - calculateTotalMassU(fission.after)) / before;
    expect(fraction).toBeGreaterThan(0.0007);
    expect(fraction).toBeLessThan(0.001);
  });
});

describe("shielding", () => {
  const alpha = { kind: "alpha" as const, energyMeV: 5.49 };
  const beta = { kind: "beta" as const, energyMeV: 2.28 };
  const gamma = { kind: "gamma" as const, energyMeV: 0.662 };

  it("alphas travel a few centimetres of air and are stopped by paper", () => {
    expect(calculateAlphaRangeInAir(5.49)).toBeCloseTo(0.318 * 5.49 ** 1.5, 12);
    expect(calculateAlphaRangeInAir(5.49)).toBeGreaterThan(3.5);
    expect(calculateAlphaRangeInAir(5.49)).toBeLessThan(5);
    expect(calculateAlphaRange(5.49, SHIELD_MATERIALS.paper)).toBeLessThan(0.01);
    expect(calculateTransmission(alpha, SHIELD_MATERIALS.paper, 0.01)).toBe(0);
    expect(calculateTransmission(alpha, SHIELD_MATERIALS.paper, 0.001)).toBe(1);
  });

  it("betas pass paper, are thinned by thin aluminium and stopped by enough", () => {
    expect(calculateBetaRange(1)).toBeCloseTo(0.412, 6);
    const range = calculateBetaRange(2.28);
    expect(range).toBeGreaterThan(1);
    expect(range).toBeLessThan(1.2);
    expect(calculateTransmission(beta, SHIELD_MATERIALS.paper, 0.01)).toBeGreaterThan(0.9);
    const thin = calculateTransmission(beta, SHIELD_MATERIALS.aluminium, 0.1);
    expect(thin).toBeGreaterThan(0.05);
    expect(thin).toBeLessThan(0.5);
    expect(calculateTransmission(beta, SHIELD_MATERIALS.aluminium, range / SHIELD_MATERIALS.aluminium.density)).toBe(0);
    expect(() => calculateBetaRange(5)).toThrow(RangeError);
    // Ranges add up across a stack: two 3 mm plates (1.62 g/cm²) are beyond the range, though each alone is not.
    const plate = { material: SHIELD_MATERIALS.aluminium, thicknessCm: 0.3 };
    expect(calculateStackTransmission(beta, [plate])).toBeGreaterThan(0);
    expect(calculateStackTransmission(beta, [plate, plate])).toBe(0);
    expect(calculateStackTransmission(beta, [])).toBe(1);
  });

  it("gammas halve every half-value layer and are never fully stopped", () => {
    const hvl = calculateHalfValueLayer(0.662, SHIELD_MATERIALS.lead);
    expect(hvl).toBeGreaterThan(0.5);
    expect(hvl).toBeLessThan(0.65);
    expect(calculateTransmission(gamma, SHIELD_MATERIALS.lead, hvl)).toBeCloseTo(0.5, 12);
    const three = calculateStackTransmission(gamma, [1, 1, 1].map((thicknessCm) => ({ material: SHIELD_MATERIALS.lead, thicknessCm })));
    expect(three).toBeCloseTo(calculateTransmission(gamma, SHIELD_MATERIALS.lead, 3), 12);
    expect(three).toBeGreaterThan(0);
    // Harder Co-60 gammas need about twice the lead; aluminium barely touches them.
    expect(calculateHalfValueLayer(1.25, SHIELD_MATERIALS.lead)).toBeGreaterThan(hvl * 1.6);
    expect(calculateTransmission(gamma, SHIELD_MATERIALS.aluminium, 0.3)).toBeGreaterThan(0.9);
    expect(() => calculateTransmission({ kind: "gamma", energyMeV: 2 }, SHIELD_MATERIALS.lead, 1)).toThrow(RangeError);
  });
});

describe("fission chain reaction", () => {
  it("draws prompt neutrons with the measured U-235 mean of about 2.41", () => {
    expect(MEAN_PROMPT_NEUTRONS).toBeCloseTo(2.41, 1);
    expect(U235_PROMPT_NEUTRONS.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    let seed = 42;
    let sum = 0;
    const draws = 20_000;
    for (let i = 0; i < draws; i += 1) {
      const [u, next] = nextRandom(seed);
      seed = next;
      sum += sampleFissionNeutrons(u);
    }
    expect(sum / draws).toBeCloseTo(MEAN_PROMPT_NEUTRONS, 1);
    expect(sampleFissionNeutrons(0)).toBe(0);
    expect(sampleFissionNeutrons(0.999999)).toBe(6);
  });

  const layout = (fissionChance: number, gaps: CoreLayout["gaps"] = []): CoreLayout => ({
    bounds: { x0: 0, y0: 0, x1: 400, y1: 300 },
    fuel: [{ x: 100, y: 100, r: 25 }, { x: 300, y: 100, r: 25 }, { x: 200, y: 200, r: 25 }],
    fissionChance,
    speed: 200,
    gaps,
  });

  it("keeps count: born − lost = change in the number of neutrons", () => {
    const core = layout(0.5, [{ side: "bottom", from: 150, to: 250 }]);
    let state: CoreState = { neutrons: createSourceNeutrons(core, 200, 60, 10), seed: 7 };
    let born = 0;
    let lost = 0;
    for (let i = 0; i < 600; i += 1) {
      const step = stepCore(core, state, [{ x0: 0, y0: 0, x1: 20, y1: 300 }], 1 / 60);
      born += step.tally.born;
      lost += lostIn(step.tally);
      state = step.state;
    }
    expect(state.neutrons.length).toBe(10 + born - lost);
  });

  it("is reproducible from the seed", () => {
    const core = layout(0.5);
    const run = () => {
      let state: CoreState = { neutrons: createSourceNeutrons(core, 200, 60, 6), seed: 99 };
      for (let i = 0; i < 300; i += 1) state = stepCore(core, state, [], 1 / 60).state;
      return state;
    };
    expect(run()).toEqual(run());
  });

  it("with no fission and walls closed nothing is lost; with no fuel a leaky core empties (k = 0)", () => {
    const closed = layout(0);
    let state: CoreState = { neutrons: createSourceNeutrons(closed, 200, 60, 8), seed: 3 };
    for (let i = 0; i < 300; i += 1) state = stepCore(closed, state, [], 1 / 60).state;
    expect(state.neutrons.length).toBe(8);
    const leaky: CoreLayout = { ...layout(0.5), fuel: [], gaps: [{ side: "left", from: 0, to: 300 }] };
    let empty: CoreState = { neutrons: createSourceNeutrons(leaky, 200, 150, 8, 0.3), seed: 3 };
    for (let i = 0; i < 1800; i += 1) empty = stepCore(leaky, empty, [], 1 / 60).state;
    expect(empty.neutrons.length).toBe(0);
  });

  it("measures k: control rods turn a growing core into a fading one", () => {
    const core = layout(0.6, [{ side: "bottom", from: 100, to: 300 }]);
    const measure = (rods: { x0: number; y0: number; x1: number; y1: number }[]) => {
      let state: CoreState = { neutrons: createSourceNeutrons(core, 200, 150, 20), seed: 11 };
      let born = 0;
      let lost = 0;
      for (let i = 0; i < 900 && state.neutrons.length > 0 && state.neutrons.length < 400; i += 1) {
        const step = stepCore(core, state, rods, 1 / 60);
        born += step.tally.born;
        lost += lostIn(step.tally);
        state = step.state;
      }
      return calculateMultiplicationFactor(born, lost);
    };
    expect(measure([])).toBeGreaterThan(1);
    expect(measure([{ x0: 140, y0: 0, x1: 160, y1: 300 }, { x0: 240, y0: 0, x1: 260, y1: 300 }])).toBeLessThan(1);
    expect(() => calculateMultiplicationFactor(3, 0)).toThrow(RangeError);
  });
});

describe("particle masses", () => {
  it("a neutron outweighs a hydrogen atom by 0.782 MeV, so a free neutron can decay", () => {
    expect((NEUTRON_MASS_U - HYDROGEN_ATOM_MASS_U) * 931.494).toBeCloseTo(0.782, 2);
  });
});
