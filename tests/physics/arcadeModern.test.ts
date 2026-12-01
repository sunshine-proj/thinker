import { describe, expect, it } from "vitest";
import { calculateScreenIntensity } from "../../src/physics/waves/interference";
import {
  FLAVOURS,
  calculateElectronWavelengthFromVoltage,
  calculateEnvelopeHalfWidth,
  calculateFirstDarkStripe,
  calculatePatternOverlap,
  calculateStripeSpacing,
  calculateTwoSlitIntensity,
  combineQuarks,
  createHitSampler,
  drawPair,
  formatCharge,
  hadronContent,
  measureGrid,
  pairChances,
  propagateGrid,
  sampleHit,
  type GridPiece,
  type GridSetup,
  type QuarkCard,
} from "../../src/physics/quantum";
import { createRandom } from "../../src/game-engine/arcade/art/motion";

/** A balanced Mach–Zehnder interferometer on a 9 × 5 grid; doors A (right) and B (bottom). */
function machZehnder(extra: Record<string, GridPiece | null> = {}): GridSetup {
  return {
    cols: 9,
    rows: 5,
    sourceRow: 1,
    pieces: { "2,1": { kind: "splitter", slant: "\\" }, "6,1": { kind: "mirror", slant: "\\" }, "2,3": { kind: "mirror", slant: "\\" }, "6,3": { kind: "splitter", slant: "\\" }, ...extra },
    doors: [{ id: "A", col: 8, row: 3, dir: 0 }, { id: "B", col: 6, row: 4, dir: 3 }],
  };
}

describe("a particle in a grid of beam splitters and mirrors", () => {
  it("one beam splitter sends it both ways with equal chances", () => {
    const pass = propagateGrid({ cols: 9, rows: 5, sourceRow: 2, pieces: { "3,2": { kind: "splitter", slant: "/" } }, doors: [{ id: "A", col: 8, row: 2, dir: 0 }, { id: "B", col: 3, row: 0, dir: 1 }] });
    expect(pass.doors.A).toBeCloseTo(0.5, 12);
    expect(pass.doors.B).toBeCloseTo(0.5, 12);
  });

  it("a balanced Mach–Zehnder sends it always to one door: the two paths interfere", () => {
    const result = measureGrid(machZehnder());
    expect(result.doors.A).toBeCloseTo(1, 12);
    expect(result.doors.B).toBeCloseTo(0, 12);
    // Half a wave of delay on one arm swaps the doors.
    expect(measureGrid(machZehnder({ "4,1": { kind: "phase" } })).doors.B).toBeCloseTo(1, 12);
    expect(measureGrid(machZehnder({ "2,2": { kind: "phase" } })).doors.B).toBeCloseTo(1, 12);
  });

  it("looking at which path it takes destroys the interference: 50/50 again", () => {
    const peeked = measureGrid(machZehnder({ "4,1": { kind: "eye" } }));
    expect(peeked.seen).toBeCloseTo(0.5, 12);
    expect(peeked.doors.A).toBeCloseTo(0.5, 12);
    expect(peeked.doors.B).toBeCloseTo(0.5, 12);
    // An eye after the interferometer only confirms the result.
    expect(measureGrid(machZehnder({ "7,3": { kind: "eye" } })).doors.A).toBeCloseTo(1, 12);
  });

  it("detects a blocker without touching it a quarter of the time (Elitzur–Vaidman)", () => {
    const cat = measureGrid(machZehnder({ "2,2": { kind: "absorber", name: "cat" } }));
    expect(cat.absorbed["2,2"]).toBeCloseTo(0.5, 12);
    expect(cat.doors.A).toBeCloseTo(0.25, 12);
    expect(cat.doors.B).toBeCloseTo(0.25, 12);
  });

  it("conserves probability, and loses into walls what has no door", () => {
    const setup = machZehnder({ "6,3": null });
    const pass = propagateGrid({ ...setup, doors: [setup.doors[0]!] });
    expect(pass.doors.A).toBeCloseTo(0.5, 12);
    expect(pass.walls).toBeCloseTo(0.5, 12);
    const all = measureGrid(machZehnder({ "4,3": { kind: "eye" }, "2,2": { kind: "phase" } }));
    expect(Object.values(all.doors).reduce((s, p) => s + p, 0) + all.walls).toBeCloseTo(1, 12);
    expect(pass.cells["6,1"]).toBeCloseTo(0.5, 12);
  });
});

describe("electrons through two slits", () => {
  const setup = { wavelength: calculateElectronWavelengthFromVoltage(200), separation: 1e-6, width: 0.2e-6, distance: 1 };

  it("has stripes λL/d apart under a sinc² envelope, agreeing with the exact two-point-source result", () => {
    const spacing = calculateStripeSpacing(setup);
    expect(spacing).toBeCloseTo(86.7e-6, 7);
    expect(calculateTwoSlitIntensity(setup, 0)).toBe(1);
    expect(calculateTwoSlitIntensity(setup, calculateFirstDarkStripe(setup))).toBeLessThan(1e-6);
    expect(calculateTwoSlitIntensity({ ...setup, detector: true }, calculateFirstDarkStripe(setup))).toBeGreaterThan(0.9);
    expect(calculateTwoSlitIntensity(setup, calculateEnvelopeHalfWidth(setup))).toBeLessThan(1e-6);
    // With very narrow slits the pattern is the two-point-source cos² of the waves module.
    const narrow = { ...setup, width: 1e-12 };
    for (const y of [0, 20e-6, 37e-6, 80e-6]) expect(calculateTwoSlitIntensity(narrow, y)).toBeCloseTo(calculateScreenIntensity(setup.wavelength, 1, setup.separation, y), 3);
    expect(() => calculateTwoSlitIntensity({ ...setup, width: 2e-6 }, 0)).toThrow(RangeError);
  });

  it("draws hits from the true intensity: dots pile up on the bright stripes", () => {
    const half = 3 * calculateStripeSpacing(setup);
    const sampler = createHitSampler(setup, half);
    const random = createRandom(7);
    const hits = Array.from({ length: 20000 }, () => sampleHit(sampler, random()));
    const spacing = calculateStripeSpacing(setup);
    const nearBright = hits.filter((y) => Math.abs(y / spacing - Math.round(y / spacing)) < 0.25).length / hits.length;
    // cos² puts 0.5 + 1/π ≈ 82 % of the hits within a quarter stripe of a bright line (the envelope barely changes it here).
    expect(nearBright).toBeGreaterThan(0.79);
    expect(nearBright).toBeLessThan(0.85);
    expect(Math.max(...hits)).toBeLessThanOrEqual(half);
  });

  it("compares patterns: identical gives 1, a detector or the wrong spacing much less", () => {
    const half = 600e-6;
    expect(calculatePatternOverlap(setup, setup, half)).toBeCloseTo(1, 12);
    expect(calculatePatternOverlap(setup, { ...setup, detector: true }, half)).toBeLessThan(0.75);
    expect(calculatePatternOverlap(setup, { ...setup, separation: 1.3e-6 }, half)).toBeLessThan(0.85);
  });
});

describe("quarks", () => {
  const q = (text: string): QuarkCard[] => text.split(" ").map((part) => ({ flavour: part.replace("~", "") as QuarkCard["flavour"], anti: part.startsWith("~") }));

  it("names protons, neutrons, pions and friends with their whole-number charges", () => {
    expect(combineQuarks(q("u u d"))).toEqual({ allowed: true, kind: "baryon", chargeThirds: 3, name: "proton" });
    expect(combineQuarks(q("d u d"))).toMatchObject({ name: "neutron", chargeThirds: 0 });
    expect(combineQuarks(q("~d u"))).toMatchObject({ kind: "meson", name: "π+", chargeThirds: 3 });
    expect(combineQuarks(q("~u ~u ~d"))).toMatchObject({ kind: "antibaryon", name: "anti-proton", chargeThirds: -3 });
    expect(combineQuarks(q("s s s"))).toMatchObject({ name: "Ω−", chargeThirds: -3 });
    expect(combineQuarks(q("c ~c"))).toMatchObject({ name: "J/ψ", chargeThirds: 0 });
    expect(hadronContent("Λ")).toEqual(q("u d s"));
  });

  it("refuses groups that can't be colour-neutral, and every allowed group has a whole-number charge", () => {
    expect(combineQuarks(q("u u"))).toMatchObject({ allowed: false, chargeThirds: 4 });
    expect(combineQuarks(q("u"))).toMatchObject({ allowed: false });
    expect(combineQuarks(q("u ~d d"))).toMatchObject({ allowed: false });
    const cards: QuarkCard[] = FLAVOURS.flatMap((flavour) => [{ flavour, anti: false }, { flavour, anti: true }]);
    let allowed = 0;
    for (const a of cards) for (const b of cards) {
      for (const group of [[a, b], ...cards.map((c) => [a, b, c])]) {
        const result = combineQuarks(group);
        if (result.allowed) {
          allowed += 1;
          expect(Math.abs(result.chargeThirds % 3)).toBe(0);
        }
      }
    }
    expect(allowed).toBeGreaterThan(100);
    expect(formatCharge(2)).toBe("+⅔");
    expect(formatCharge(-1)).toBe("−⅓");
    expect(formatCharge(6)).toBe("+2");
    expect(formatCharge(-4)).toBe("−1⅓");
  });

  it("makes heavier quark pairs only above their thresholds, in proportion to charge squared", () => {
    expect(pairChances(0.1)).toEqual({});
    expect(drawPair(0.1, 0.5)).toBeNull();
    expect(pairChances(0.5)).toEqual({ u: 0.8, d: 0.2 });
    const strange = pairChances(1.5);
    expect(strange.u).toBeCloseTo(4 / 6, 12);
    expect(strange.s).toBeCloseTo(1 / 6, 12);
    expect(pairChances(3.5).c).toBeCloseTo(4 / 10, 12);
    expect(pairChances(10).b).toBeCloseTo(1 / 11, 12);
    expect(drawPair(1.5, 0.99)).toBe("s");
  });
});
