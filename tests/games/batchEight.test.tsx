import { describe, expect, it } from "vitest";
import { FISSION_Q, HELIUM_BINDING, NUCLEAR_META, NUCLEAR_ROUNDS, PEAK_VALUE, bindingPerNucleonAt, runNuclear, type NuclearRound } from "../../src/features/games/nuclear-puzzle/nuclearPuzzle";
import { NuclearPuzzlePage } from "../../src/features/games/nuclear-puzzle/NuclearPuzzlePage";
import { HALF_LIFE_META, HALF_LIFE_ROUNDS, runHalfLife, type HalfLifeRound } from "../../src/features/games/half-life-challenge/halfLifeChallenge";
import { HalfLifeChallengePage } from "../../src/features/games/half-life-challenge/HalfLifeChallengePage";
import { DT_BARRIER_KEV, DT_Q_MEV, FUSION_META, FUSION_ROUNDS, runFusion, type FusionRound } from "../../src/features/games/fusion-simulator/fusionSimulator";
import { FusionSimulatorPage } from "../../src/features/games/fusion-simulator/FusionSimulatorPage";
import { ENERGY_META, ENERGY_ROUNDS, HYDROGEN_TERAJOULES, SUN_TARGET_TONNES, runEnergy, type EnergyRound } from "../../src/features/games/energy-detective/energyDetective";
import { EnergyDetectivePage } from "../../src/features/games/energy-detective/EnergyDetectivePage";
import { ISOTOPE_META, ISOTOPE_ROUNDS, VALLEY, runIsotope, type IsotopeRound } from "../../src/features/games/isotope-explorer/isotopeExplorer";
import { IsotopeExplorerPage } from "../../src/features/games/isotope-explorer/IsotopeExplorerPage";
import { BIKE_META, BIKE_ROUNDS, runBike, type BikeRound } from "../../src/features/games/bicycle-physics/bicyclePhysics";
import { BicyclePhysicsPage } from "../../src/features/games/bicycle-physics/BicyclePhysicsPage";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [peak, helium, fission] = NUCLEAR_ROUNDS as [NuclearRound, NuclearRound, NuclearRound];
const [chain, readings, mixture] = HALF_LIFE_ROUNDS as [HalfLifeRound, HalfLifeRound, HalfLifeRound];
const [barrier, temperature, fuel] = FUSION_ROUNDS as [FusionRound, FusionRound, FusionRound];
const [sun, hydrogen, reaction] = ENERGY_ROUNDS as [EnergyRound, EnergyRound, EnergyRound];
const [identify, daughter, series] = ISOTOPE_ROUNDS as [IsotopeRound, IsotopeRound, IsotopeRound];
const [gear, climb, aero] = BIKE_ROUNDS as [BikeRound, BikeRound, BikeRound];

describe("Nuclear Puzzle (worked by hand)", () => {
  it("round 1: the curve peaks near A = 56–62 at about 8.8 MeV; light and heavy nuclei are far below", () => {
    expect(PEAK_VALUE).toBeGreaterThan(8.7);
    expect(PEAK_VALUE).toBeLessThan(8.9);
    expect(runNuclear(peak, { mass: 58 }).success).toBe(true);
    expect(runNuclear(peak, { mass: 20 }).feedback).toMatch(/Heavier nuclei/);
    expect(runNuclear(peak, { mass: 238 }).feedback).toMatch(/Lighter nuclei/);
    expect(bindingPerNucleonAt(4)).toBeLessThan(bindingPerNucleonAt(56));
  });
  it("round 2: helium-4 binds 28.30 MeV", () => {
    expect(HELIUM_BINDING).toBeCloseTo(28.296, 2);
    expect(runNuclear(helium, { energy: 28.3 }).success).toBe(true);
    expect(runNuclear(helium, { energy: 20 }).feedback).toMatch(/too little/);
  });
  it("round 3: a U-235 fission to Ba-141 + Kr-92 releases 173 MeV", () => {
    expect(FISSION_Q).toBeCloseTo(173.3, 0);
    expect(runNuclear(fission, { energy: 173 }).success).toBe(true);
    expect(runNuclear(fission, { energy: 250 }).feedback).toMatch(/too much/);
  });
  it("guards and plays through", async () => {
    checkGuards(NuclearPuzzlePage, NUCLEAR_META, { sliders: { "Mass number A": 20 }, prediction: 8.8, feedback: /Heavier nuclei/ });
  });
  it("completes", async () => {
    await playThrough(NuclearPuzzlePage, NUCLEAR_META, [
      { sliders: { "Mass number A": 58 }, prediction: 8.8 },
      { sliders: { "Binding energy": 28.3 }, prediction: 28.3 },
      { sliders: { "Energy released": 173 }, prediction: 173 },
    ]);
  });
});

describe("Half-Life Challenge (worked by hand)", () => {
  it("round 1: the Tc-99m peaks at 22.9 h", () => {
    const ok = runHalfLife(chain, { parent: 66, daughter: 6.01, time: 23 });
    expect(ok.truth).toBeCloseTo(22.86, 1);
    expect(ok.success).toBe(true);
    expect(runHalfLife(chain, { parent: 66, daughter: 6.01, time: 8 }).feedback).toMatch(/too early/);
    expect(runHalfLife(chain, { parent: 66, daughter: 6.01, time: 60 }).feedback).toMatch(/too late/);
  });
  it("round 2: 640 → 40 Bq in 14 h is a 3.5 h half-life", () => {
    expect(runHalfLife(readings, { start: 640, end: 40, halfLife: 3.5 }).success).toBe(true);
    expect(runHalfLife(readings, { start: 640, end: 40, halfLife: 5 }).feedback).toMatch(/Bq in 14 h, not 40 Bq/);
  });
  it("round 3: a half-and-half mixture falls to 30 % after about 5.9 days", () => {
    const o = runHalfLife(mixture, { long: 8.02, short: 0.25, days: 5.9 });
    expect(o.truth).toBeGreaterThan(5.5);
    expect(o.truth).toBeLessThan(6.5);
    expect(o.success).toBe(true);
    expect(runHalfLife(mixture, { long: 8.02, short: 0.25, days: 1 }).feedback).toMatch(/more than 30 %/);
    expect(runHalfLife(mixture, { long: 8.02, short: 0.25, days: 15 }).feedback).toMatch(/less than 30 %/);
  });
  it("guards and plays through", async () => {
    checkGuards(HalfLifeChallengePage, HALF_LIFE_META, { sliders: { "Time of maximum": 8 }, prediction: 23, feedback: /too early/ });
  });
  it("completes", async () => {
    await playThrough(HalfLifeChallengePage, HALF_LIFE_META, [
      { sliders: { "Time of maximum": 23 }, prediction: 22.9 },
      { sliders: { "Half-life": 3.5 }, prediction: 3.5 },
      { sliders: { Time: 5.9 }, prediction: 5.9 },
    ]);
  });
});

describe("Fusion Simulator (worked by hand)", () => {
  it("round 1: the D–T barrier is 444 keV", () => {
    expect(DT_BARRIER_KEV).toBeCloseTo(444, 0);
    expect(runFusion(barrier, { energy: 444 }).success).toBe(true);
    expect(runFusion(barrier, { energy: 100 }).feedback).toMatch(/not enough/);
    expect(runFusion(barrier, { energy: 900 }).feedback).toMatch(/more than needed/);
  });
  it("round 2: 10 keV is 116 million kelvin", () => {
    expect(runFusion(temperature, { temperature: 116 }).success).toBe(true);
    expect(runFusion(temperature, { temperature: 15 }).feedback).toMatch(/cooler/);
    expect(runFusion(temperature, { temperature: 300 }).feedback).toMatch(/hotter/);
  });
  it("round 3: 2.97 g of D–T gives 1 TJ because each reaction releases 17.6 MeV", () => {
    expect(DT_Q_MEV).toBeCloseTo(17.59, 1);
    const o = runFusion(fuel, { energy: 1, grams: 2.97 });
    expect(o.truth).toBeCloseTo(2.97, 1);
    expect(o.success).toBe(true);
    expect(runFusion(fuel, { energy: 1, grams: 6 }).feedback).toMatch(/more than 1 TJ/);
  });
  it("guards and plays through", async () => {
    checkGuards(FusionSimulatorPage, FUSION_META, { sliders: { "Energy to reach contact": 100 }, prediction: 440, feedback: /not enough/ });
  });
  it("completes", async () => {
    await playThrough(FusionSimulatorPage, FUSION_META, [
      { sliders: { "Energy to reach contact": 444 }, prediction: 444 },
      { sliders: { "Plasma temperature": 116 }, prediction: 116 },
      { sliders: { "Fuel mass": 2.97 }, prediction: 2.97 },
    ]);
  });
});

describe("Energy Detective (worked by hand)", () => {
  it("round 1: the Sun loses 4.26 million tonnes per second", () => {
    expect(SUN_TARGET_TONNES).toBeCloseTo(4.259, 2);
    expect(runEnergy(sun, { answer: 4.26 }).success).toBe(true);
    expect(runEnergy(sun, { answer: 1 }).feedback).toMatch(/too little/);
    expect(runEnergy(sun, { answer: 9 }).feedback).toMatch(/too much/);
  });
  it("round 2: fusing 1 kg of hydrogen converts 0.71 % of it and gives 640 TJ", () => {
    expect(HYDROGEN_TERAJOULES).toBeCloseTo(640, -1);
    const o = runEnergy(hydrogen, { answer: 640 });
    expect(o.convertedFraction).toBeCloseTo(0.00712, 4);
    expect(o.success).toBe(true);
    expect(runEnergy(hydrogen, { answer: 100 }).success).toBe(false);
  });
  it("round 3: D + T releases 17.59 MeV", () => {
    expect(runEnergy(reaction, { answer: 17.59 }).success).toBe(true);
    expect(runEnergy(reaction, { answer: 28 }).feedback).toMatch(/too much/);
  });
  it("guards and plays through", async () => {
    checkGuards(EnergyDetectivePage, ENERGY_META, { sliders: { "Mass lost per second": 1 }, prediction: 4, feedback: /too little/ });
  });
  it("completes", async () => {
    await playThrough(EnergyDetectivePage, ENERGY_META, [
      { sliders: { "Mass lost per second": 4.26 }, prediction: 4.26 },
      { sliders: { "Energy released": 640 }, prediction: 640 },
      { sliders: { "Energy released": 17.59 }, prediction: 17.59 },
    ]);
  });
});

describe("Isotope Explorer (worked by hand)", () => {
  it("round 1: cobalt-60 has 27 protons and 33 neutrons", () => {
    const ok = runIsotope(identify, { protons: 27, neutrons: 33 });
    expect(ok.symbol).toBe("Co-60");
    expect(ok.success).toBe(true);
    expect(runIsotope(identify, { protons: 26, neutrons: 34 }).feedback).toMatch(/not cobalt/);
    expect(runIsotope(identify, { protons: 27, neutrons: 30 }).feedback).toMatch(/needs 33 neutrons/);
  });
  it("round 2: beta decay of iodine-131 gives xenon-131", () => {
    const ok = runIsotope(daughter, { parentZ: 53, parentA: 131, protons: 54, mass: 131 });
    expect(ok.symbol).toBe("Xe-131");
    expect(ok.success).toBe(true);
    expect(runIsotope(daughter, { parentZ: 53, parentA: 131, protons: 54, mass: 127 }).feedback).toMatch(/mass number/);
    expect(runIsotope(daughter, { parentZ: 53, parentA: 131, protons: 52, mass: 131 }).feedback).toMatch(/raises Z by 1/);
  });
  it("round 3: 8 alphas and 6 betas turn U-238 into Pb-206", () => {
    const ok = runIsotope(series, { parentZ: 92, parentA: 238, alphas: 8, betas: 6 });
    expect(ok.symbol).toBe("Pb-206");
    expect(ok.success).toBe(true);
    expect(runIsotope(series, { parentZ: 92, parentA: 238, alphas: 7, betas: 6 }).feedback).toMatch(/only alphas change A/);
    expect(runIsotope(series, { parentZ: 92, parentA: 238, alphas: 8, betas: 2 }).feedback).toMatch(/Z = 78/);
    expect(runIsotope(series, { parentZ: 92, parentA: 238, alphas: 0, betas: 0 }).decays).toEqual({ alphas: 8, betas: 6 });
  });
  it("draws a valley of stability that bends toward more neutrons", () => {
    const light = VALLEY[10]!;
    const heavy = VALLEY[100]!;
    expect(heavy.x / heavy.y).toBeGreaterThan(light.x / light.y);
  });
  it("guards and plays through", async () => {
    checkGuards(IsotopeExplorerPage, ISOTOPE_META, { sliders: { "Protons Z": 26, "Neutrons N": 34 }, prediction: 33, feedback: /not cobalt/ });
  });
  it("completes", async () => {
    await playThrough(IsotopeExplorerPage, ISOTOPE_META, [
      { sliders: { "Protons Z": 27, "Neutrons N": 33 }, prediction: 33 },
      { sliders: { "Daughter protons Z": 54, "Daughter mass number A": 131 }, prediction: 54 },
      { sliders: { "Alpha decays": 8, "Beta-minus decays": 6 }, prediction: 8 },
    ]);
  });
});

describe("Bicycle Physics (worked by hand)", () => {
  it("round 1: 22 or 21 teeth gives about 25 km/h at 90 rpm; the wheel torque is 40 × 22/48 ≈ 18 N·m", () => {
    const o = runBike(gear, { front: 48, rear: 22 });
    expect(o.speedKmh).toBeCloseTo(24.74, 1);
    expect(o.wheelTorque).toBeCloseTo(18.33, 1);
    expect(o.success).toBe(true);
    expect(runBike(gear, { front: 48, rear: 21 }).success).toBe(true);
    expect(runBike(gear, { front: 48, rear: 15 }).feedback).toMatch(/too fast/);
    expect(runBike(gear, { front: 48, rear: 30 }).feedback).toMatch(/too slow/);
    expect(runBike(gear, { front: 48, rear: 11 }).driveForce).toBeLessThan(runBike(gear, { front: 48, rear: 30 }).driveForce);
  });
  it("round 2: about 12.4 km/h on a 6 % hill takes 200 W", () => {
    expect(runBike(climb, { grade: 6, speed: 12.4 }).success).toBe(true);
    expect(runBike(climb, { grade: 6, speed: 25 }).feedback).toMatch(/more than the 200 W/);
    expect(runBike(climb, { grade: 6, speed: 6 }).feedback).toMatch(/less than the 200 W/);
  });
  it("round 3: C_dA 0.25 m² holds 40 km/h on 250 W; a sprawled position cannot", () => {
    const ok = runBike(aero, { speed: 40, dragArea: 0.25 });
    expect(ok.powerWatts).toBeCloseTo(252, -1);
    expect(ok.success).toBe(true);
    expect(runBike(aero, { speed: 40, dragArea: 0.4 }).feedback).toMatch(/tuck in tighter/);
  });
  it("guards and plays through", async () => {
    checkGuards(BicyclePhysicsPage, BIKE_META, { sliders: { "Rear sprocket teeth": 15 }, prediction: 22, feedback: /too fast/ });
  });
  it("completes", async () => {
    await playThrough(BicyclePhysicsPage, BIKE_META, [
      { sliders: { "Rear sprocket teeth": 22 }, prediction: 21.8 },
      { sliders: { Speed: 12.4 }, prediction: 12.4 },
      { sliders: { "Drag area C_dA": 0.25 }, prediction: 0.247 },
    ]);
  });
});

describe("catalog", () => {
  it("lists the round-based games of this batch and drops them from coming soon", () => {
    for (const id of ["nuclear-puzzle", "half-life-challenge", "fusion-simulator", "energy-detective", "isotope-explorer", "bicycle-physics"]) {
      expect(findCatalogEntry(id)?.kind).toBe("game");
    }
    expect(PHYSICS_WORLDS.find((w) => w.id === "nuclear")!.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "everyday")!.comingSoon).toEqual([]);
  });
});
