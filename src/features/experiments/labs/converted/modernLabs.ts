import { ELECTRON_MASS, JULIAN_YEAR } from "../../../../physics/core";
import { addVelocities, calculateContractedLength, calculateLorentzFactor, calculateTwinTrip } from "../../../../physics/astronomy";
import { calculateActivity, calculateDecayConstant, calculateNucleiInMass, calculateRemainingFraction, calculateStandardDeviation, createSeededRandom, simulateDecay } from "../../../../physics/nuclear";
import { calculateBarrierTransmissionEv, calculateBoxTransitionWavelength, calculateMaximumKineticEnergyEv, calculatePhotonEnergyEv, calculateStoppingPotential, calculateThresholdWavelengthNm } from "../../../../physics/quantum";
import { createMeasurement } from "../../../../simulation/measurements";
import type { LabDefinition } from "../labTypes";
import { choice, marker, num, sample } from "./helpers";

export const relativityLab: LabDefinition = {
  id: "relativity-lab",
  name: "Special Relativity",
  eyebrow: "EXPERIMENT LAB · ASTRONOMY",
  introduction: "Fly close to the speed of light: send a twin to a star and back, shrink a spaceship, and fire a probe from a moving ship.",
  assumptions: "Constant speeds in flat space with no gravity, and an instant turnaround in the twin trip; the travelling twin is the one who turns round, which is why the ages differ. What the crew would see through the windows is not modelled.",
  controls: [
    num("beta", "Ship speed", "c", 0.1, 0.999, 0.001, 0.9),
    num("distance", "Distance to the star", "light-years", 1, 100, 1, 12),
    num("length", "Ship's length at rest", "m", 10, 500, 10, 100),
    num("probe", "Probe speed relative to the ship", "c", 0, 0.99, 0.01, 0.6),
  ],
  describe: (v) => `${v.beta} c · star ${v.distance} ly · ship ${v.length} m · probe ${v.probe} c`,
  prediction: { prompt: "How many years will the travelling twin age on the round trip?", measurementId: "crew" },
  modes: { advancedControls: ["length", "probe"], beginnerSteps: ["Send the ship at 0.9 c to a star 12 light-years away.", "Predict how much the crew ages, then run.", "Which speed lets them age only 5 years?"] },
  run(v) {
    const beta = v.beta as number;
    const distance = v.distance as number;
    const trip = calculateTwinTrip(distance, beta);
    return {
      measurements: [
        createMeasurement("gamma", "Lorentz factor", calculateLorentzFactor(beta), ""),
        createMeasurement("home", "Years passed on Earth", trip.homeYears, "years"),
        createMeasurement("crew", "Years the crew ages", trip.travellerYears, "years"),
        createMeasurement("length", "Ship's length seen from Earth", calculateContractedLength(v.length as number, beta), "m"),
        createMeasurement("probe", "Probe speed seen from Earth", addVelocities(beta, v.probe as number), "c"),
      ],
      charts: [{ title: "Ageing against speed", description: `Years passed on Earth and years aged by the crew for a round trip to a star ${distance} light-years away.`, xLabel: "Speed (c)", yLabel: "Years", series: [{ label: "Crew", points: sample(0.5, 0.999, (b) => calculateTwinTrip(distance, b).travellerYears) }, { label: "Earth", dashed: true, points: sample(0.5, 0.999, (b) => calculateTwinTrip(distance, b).homeYears) }] }],
      explanations: [
        { title: "Moving clocks run slow", text: "The speed of light is the same for everyone, so time and length must change instead. A moving clock ticks slower by γ = 1/√(1 − β²), and lengths along the motion shrink by the same factor." },
        { title: "Speeds never add past c", text: "Speeds combine as (u + v)/(1 + uv/c²). These effects are measured every day in particle accelerators and satellite clocks." },
        { title: "Both views agree", text: "For Earth, the ship is short and its clocks slow. For the crew, the distance to the star is short, so they need less time. Both predict the same age at the reunion." },
      ],
    };
  },
};

export const photoelectricEffectLab: LabDefinition = {
  id: "photoelectric-effect-lab",
  name: "Photoelectric Effect",
  eyebrow: "EXPERIMENT LAB · MODERN PHYSICS",
  introduction: "Shine light on a metal. Find the colour at which electrons first leave, how fast they fly, and the voltage that stops them.",
  assumptions: "One photon frees at most one electron, the surface is clean, and the energy is the largest an electron can leave with. Work functions are typical values; space charge and contact potentials are ignored.",
  controls: [num("wavelength", "Wavelength", "nm", 150, 700, 1, 400), choice("metal", "Metal", [["2.28", "Sodium (2.28 eV)"], ["2.3", "Potassium (2.30 eV)"], ["4.3", "Zinc (4.30 eV)"], ["4.7", "Copper (4.70 eV)"]])],
  describe: (v) => `${v.wavelength} nm on metal with work function ${v.metal} eV`,
  prediction: { prompt: "What reverse voltage will just stop the electrons?", measurementId: "stopping" },
  modes: { advancedControls: [], beginnerSteps: ["Shine 400 nm light on sodium.", "Predict the stopping voltage, then run.", "Change to zinc: which wavelength first frees electrons?"] },
  run(v) {
    const wavelength = v.wavelength as number;
    const work = Number(v.metal);
    const kinetic = calculateMaximumKineticEnergyEv(wavelength, work);
    return {
      measurements: [
        createMeasurement("photon", "Photon energy", calculatePhotonEnergyEv(wavelength), "eV"),
        createMeasurement("kinetic", "Largest electron energy", kinetic, "eV"),
        createMeasurement("stopping", "Stopping voltage", calculateStoppingPotential(wavelength, work), "V"),
        createMeasurement("threshold", "Longest wavelength that frees electrons", calculateThresholdWavelengthNm(work), "nm"),
      ],
      charts: [{ title: "Electron energy against wavelength", description: "Largest electron energy in electron volts against wavelength: zero beyond the threshold wavelength.", xLabel: "Wavelength (nm)", yLabel: "Energy (eV)", series: [{ label: "K max", points: sample(150, 700, (l) => calculateMaximumKineticEnergyEv(l, work), 150) }, marker(wavelength, kinetic)] }],
      explanations: [
        { title: kinetic > 0 ? "Electrons leave" : "No electrons, however bright", text: `Light arrives in photons of energy hf = hc/λ. An electron needs ${work} eV to escape; what is left over is its motion energy. Brighter light means more electrons, never faster ones.` },
        { title: "Stopping the electrons", text: "A reverse voltage of V volts takes V electron volts from each electron, so the voltage that stops the current measures their largest energy." },
        { title: "Einstein's explanation", text: "A wave picture would let any colour free electrons if it were bright enough. The sharp threshold showed that light comes in photons." },
      ],
    };
  },
};

const AMERICIUM_HALF_LIFE_YEARS = 432.2;
const ISOTOPES: Readonly<Record<string, { name: string; halfLifeDays: number }>> = { iodine: { name: "Iodine-131", halfLifeDays: 8.02 }, cobalt: { name: "Cobalt-60", halfLifeDays: 5.27 * 365.25 }, radon: { name: "Radon-222", halfLifeDays: 3.82 } };

export const halfLifeLab: LabDefinition = {
  id: "half-life-lab",
  name: "Half-Life",
  eyebrow: "EXPERIMENT LAB · NUCLEAR PHYSICS",
  introduction: "Wait for a radioactive sample to decay, count the survivors nucleus by nucleus, and work out how active a smoke detector's source is.",
  assumptions: "A single isotope whose daughters are ignored. The counting experiment simulates each nucleus with a seeded random number generator, so the same settings give the same run.",
  controls: [
    choice("isotope", "Isotope", Object.entries(ISOTOPES).map(([id, i]) => [id, i.name] as const)),
    num("halves", "Waiting time in half-lives", "", 0, 8, 0.1, 1),
    num("nuclei", "Nuclei in the counted sample", "", 100, 5000, 100, 1000),
    num("seed", "Run number", "", 1, 50, 1, 1),
    num("micrograms", "Americium-241 in a smoke detector", "µg", 0.1, 5, 0.1, 1),
  ],
  describe: (v) => `${ISOTOPES[v.isotope as string]!.name} · ${v.halves} half-lives · ${v.nuclei} nuclei · run ${v.seed}`,
  prediction: { prompt: "How many of the counted nuclei will be left?", measurementId: "left" },
  modes: { advancedControls: ["micrograms", "seed"], beginnerSteps: ["Wait one half-life with 1000 nuclei.", "Predict how many are left, then run.", "Change the run number: why is the count not exactly the same?"] },
  run(v) {
    const isotope = ISOTOPES[v.isotope as string]!;
    const halves = v.halves as number;
    const nuclei = v.nuclei as number;
    const fraction = calculateRemainingFraction(1, halves);
    const left = simulateDecay(nuclei, 1, halves, createSeededRandom(v.seed as number));
    const atoms = calculateNucleiInMass((v.micrograms as number) * 1e-9, 0.241);
    return {
      measurements: [
        createMeasurement("days", "Waiting time", halves * isotope.halfLifeDays, "days"),
        createMeasurement("fraction", "Fraction expected to remain", fraction * 100, "%"),
        createMeasurement("expected", "Nuclei expected", nuclei * fraction, ""),
        createMeasurement("left", "Nuclei counted in this run", left, ""),
        createMeasurement("sigma", "Typical scatter (standard deviation)", calculateStandardDeviation(nuclei, fraction), ""),
        createMeasurement("activity", "Smoke detector source activity", calculateActivity(calculateDecayConstant(AMERICIUM_HALF_LIFE_YEARS * JULIAN_YEAR), atoms) / 1000, "kBq"),
      ],
      charts: [{ title: "Remaining fraction against time", description: "The fraction of nuclei remaining halves with every half-life.", xLabel: "Half-lives", yLabel: "Remaining (%)", series: [{ label: "Expected", points: sample(0, 8, (t) => calculateRemainingFraction(1, t) * 100) }, marker(halves, fraction * 100)] }],
      explanations: [
        { title: "Chance, then law", text: "No one can say when a particular nucleus will decay, only that half decay in each half-life. With many nuclei the law is smooth; with few, the counts scatter by about √(Np(1−p))." },
        { title: "Activity", text: "Activity counts decays each second: the number of nuclei times ln 2 divided by the half-life. A long half-life means few decays from each nucleus." },
        { title: "Dating and safety", text: "Knowing a half-life turns the fraction left into an age, and tells how long a material must be stored." },
      ],
    };
  },
};

export const tunnellingLab: LabDefinition = {
  id: "tunnelling-lab",
  name: "Quantum Tunnelling",
  eyebrow: "EXPERIMENT LAB · MODERN PHYSICS",
  introduction: "An electron can pass a barrier it has no energy to climb. Change the barrier, and also trap the electron in a box to set the colour of a quantum dot.",
  assumptions: "One dimension, a perfectly rectangular barrier and an infinitely deep box, and a free-electron mass. Real devices are only roughly like this, so the numbers show the physics, not device specifications.",
  controls: [
    num("energy", "Electron energy", "eV", 0.1, 3, 0.1, 1),
    num("height", "Barrier height", "eV", 3.5, 8, 0.1, 5),
    num("width", "Barrier width", "nm", 0.05, 1, 0.005, 0.3),
    num("box", "Width of the quantum-dot box", "nm", 0.3, 2, 0.01, 1),
  ],
  describe: (v) => `E ${v.energy} eV · barrier ${v.height} eV × ${v.width} nm · box ${v.box} nm`,
  prediction: { prompt: "What percentage of electrons get through the barrier?", measurementId: "transmission", tolerance: 0.25 },
  modes: { advancedControls: ["box"], beginnerSteps: ["Send a 1 eV electron at a 5 eV barrier 0.3 nm wide.", "Predict the percentage that gets through, then run.", "Add 0.1 nm of width: how many times fewer get through?"] },
  run(v) {
    const through = (width: number) => calculateBarrierTransmissionEv(v.energy as number, v.height as number, width, ELECTRON_MASS) * 100;
    const t = through(v.width as number);
    return {
      measurements: [
        createMeasurement("transmission", "Electrons transmitted", t, "%"),
        createMeasurement("reflected", "Electrons turned back", 100 - t, "%"),
        createMeasurement("sensitivity", "Times fewer with 0.1 nm more barrier", t / through((v.width as number) + 0.1), "×"),
        createMeasurement("colour", "Light from the box (level 2 to 1)", calculateBoxTransitionWavelength(2, 1, ELECTRON_MASS, (v.box as number) * 1e-9) * 1e9, "nm"),
      ],
      charts: [{ title: "Transmission against barrier width", description: "The percentage transmitted falls roughly exponentially as the barrier widens.", xLabel: "Barrier width (nm)", yLabel: "Transmitted (%)", series: [{ label: "Transmission", points: sample(0.05, 1, through) }, marker(v.width as number, t)] }],
      explanations: [
        { title: "A wave leaks through", text: "Inside the barrier the electron's wave does not stop at once but dies away exponentially. If the barrier is thin enough, some of it is still there on the far side. Scanning tunnelling microscopes use this sensitivity to feel single atoms." },
        { title: "Confinement sets energy", text: "A box allows only standing waves, so a smaller box means larger energy steps and bluer light." },
        { title: "Why it matters", text: "Tunnelling lets protons fuse in the Sun and stores bits in flash memory. For everyday objects the chance is far too small to ever see." },
      ],
    };
  },
};
