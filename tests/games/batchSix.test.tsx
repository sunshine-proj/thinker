import { describe, expect, it } from "vitest";
import { MICROSCOPE_META, MICROSCOPE_ROUNDS, runMicroscope, type MicroscopeRound } from "../../src/features/games/microscope-builder/microscopeBuilder";
import { MicroscopeBuilderPage } from "../../src/features/games/microscope-builder/MicroscopeBuilderPage";
import { E4_HZ, GUITAR_META, GUITAR_ROUNDS, runGuitar, type GuitarRound } from "../../src/features/games/virtual-guitar/virtualGuitar";
import { VirtualGuitarPage } from "../../src/features/games/virtual-guitar/VirtualGuitarPage";
import { ECHO_META, ECHO_ROUNDS, runEcho, type EchoRound } from "../../src/features/games/echo-explorer/echoExplorer";
import { EchoExplorerPage } from "../../src/features/games/echo-explorer/EchoExplorerPage";
import { PLANET_META, PLANET_ROUNDS, runPlanet, type PlanetRound } from "../../src/features/games/planet-designer/planetDesigner";
import { PlanetDesignerPage } from "../../src/features/games/planet-designer/PlanetDesignerPage";
import { SYSTEM_META, SYSTEM_ROUNDS, runSystem, type SystemRound } from "../../src/features/games/solar-system-builder/solarSystemBuilder";
import { SolarSystemBuilderPage } from "../../src/features/games/solar-system-builder/SolarSystemBuilderPage";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [magnify, resolve, fit] = MICROSCOPE_ROUNDS as [MicroscopeRound, MicroscopeRound, MicroscopeRound];
const [tune, fret, harmonic] = GUITAR_ROUNDS as [GuitarRound, GuitarRound, GuitarRound];
const [canyon, cold, thermometer] = ECHO_ROUNDS as [EchoRound, EchoRound, EchoRound];
const [gravity, atmosphere, giant] = PLANET_ROUNDS as [PlanetRound, PlanetRound, PlanetRound];
const [year, star, comet] = SYSTEM_ROUNDS as [SystemRound, SystemRound, SystemRound];

describe("Microscope Builder (worked by hand)", () => {
  it("round 1: 4 mm objective and 25 mm eyepiece give 40 × 10 = 400×", () => {
    const o = runMicroscope(magnify, { tube: 160, objective: 4, eyepiece: 25 });
    expect(o.objectiveMagnification).toBeCloseTo(40, 8);
    expect(o.eyepieceMagnification).toBeCloseTo(10, 8);
    expect(o.totalMagnification).toBeCloseTo(400, 6);
    expect(o.success).toBe(true);
    expect(runMicroscope(magnify, { tube: 160, objective: 10, eyepiece: 40 }).feedback).toMatch(/Shorten a focal length/);
    expect(runMicroscope(magnify, { tube: 160, objective: 2, eyepiece: 10 }).feedback).toMatch(/Lengthen/);
  });

  it("round 2: resolving 0.5 µm needs NA ≥ 0.67; more magnification cannot make up for it", () => {
    const good = runMicroscope(resolve, { tube: 160, na: 0.9, objective: 4, eyepiece: 12 });
    expect(good.resolutionNanometers).toBeCloseTo(372.8, 1);
    expect(good.totalMagnification).toBeCloseTo(833.3, 0);
    expect(good.success).toBe(true);
    const blurry = runMicroscope(resolve, { tube: 160, na: 0.5, objective: 4, eyepiece: 12 });
    expect(blurry.feedback).toMatch(/blur into one/);
    expect(blurry.success).toBe(false);
    expect(runMicroscope(resolve, { tube: 160, na: 0.9, objective: 4, eyepiece: 5 }).feedback).toMatch(/empty magnification/);
    expect(runMicroscope(resolve, { tube: 160, na: 0.9, objective: 10, eyepiece: 25 }).feedback).toMatch(/too small to see/);
  });

  it("round 3: the stand limits the tube to 200 mm", () => {
    expect(runMicroscope(fit, { eyepiece: 20, objective: 3.5, tube: 170 }).success).toBe(true);
    const long = runMicroscope(fit, { eyepiece: 20, objective: 5, tube: 240 });
    expect(long.totalMagnification).toBeCloseTo(600, 6);
    expect(long.success).toBe(false);
    expect(long.feedback).toMatch(/longer than the 200 mm/);
  });

  it("registers in the catalog and plays through", async () => {
    expect(findCatalogEntry("microscope-builder")?.path).toBe("/worlds/optics/microscope-builder");
    checkGuards(MicroscopeBuilderPage, MICROSCOPE_META, { sliders: { "Objective focal length": 10, "Eyepiece focal length": 40 }, prediction: 100, feedback: /not the 400× required/ });
  });

  it("plays through", async () => {
    await playThrough(MicroscopeBuilderPage, MICROSCOPE_META, [
      { sliders: { "Objective focal length": 4, "Eyepiece focal length": 25 }, prediction: 400 },
      { sliders: { "Numerical aperture of the objective": 0.9, "Objective focal length": 4, "Eyepiece focal length": 12 }, prediction: 833 },
      { sliders: { "Objective focal length": 3.5, "Tube length": 170 }, prediction: 607 },
    ]);
  });
});

describe("Virtual Guitar (worked by hand)", () => {
  it("round 1: 91.8 N tunes a 0.65 m, 0.5 g/m string to E4", () => {
    const o = runGuitar(tune, { length: 0.65, tension: 91.8 });
    expect(o.frequencyHz).toBeCloseTo(E4_HZ, 0);
    expect(o.waveSpeed).toBeCloseTo(428.5, 0);
    expect(o.success).toBe(true);
    expect(runGuitar(tune, { length: 0.65, tension: 60 }).feedback).toMatch(/flat by .* Tighten/);
    expect(runGuitar(tune, { length: 0.65, tension: 120 }).feedback).toMatch(/sharp by .* Loosen/);
  });

  it("round 2: pressing 16.3 cm from the nut turns E2 into A2", () => {
    const o = runGuitar(fret, { open: 82.41, length: 0.65, finger: 0.163 });
    expect(o.vibratingLengthMeters).toBeCloseTo(0.487, 3);
    expect(o.frequencyHz).toBeCloseTo(110, 0);
    expect(o.success).toBe(true);
    expect(runGuitar(fret, { open: 82.41, length: 0.65, finger: 0.1 }).feedback).toMatch(/below A2/);
  });

  it("round 3: a light touch at 1/3 rings the third harmonic, 330 Hz", () => {
    const o = runGuitar(harmonic, { open: 110, length: 0.65, touch: 0.335 });
    expect(o.mode).toBe(3);
    expect(o.frequencyHz).toBe(330);
    expect(o.success).toBe(true);
    expect(runGuitar(harmonic, { open: 110, length: 0.65, touch: 0.5 }).feedback).toMatch(/harmonic 2/);
    expect(runGuitar(harmonic, { open: 110, length: 0.65, touch: 0.37 }).feedback).toMatch(/not near a node/);
  });

  it("completes all rounds", async () => {
    checkGuards(VirtualGuitarPage, GUITAR_META, { sliders: { Tension: 60 }, prediction: 90, feedback: /flat by/ });
  });

  it("plays through", async () => {
    await playThrough(VirtualGuitarPage, GUITAR_META, [
      { sliders: { Tension: 91.8 }, prediction: 91.8 },
      { sliders: { "Finger distance from the nut": 0.163 }, prediction: 0.163 },
      { sliders: { "Touch position (fraction of length)": 0.335 }, prediction: 330 },
    ]);
  });
});

describe("Echo Explorer (worked by hand)", () => {
  it("round 1: 1.8 s at 20 °C is 309 m", () => {
    const o = runEcho(canyon, { temperature: 20, delay: 1.8, distance: 309 });
    expect(o.speedOfSound).toBeCloseTo(343.2, 1);
    expect(o.predictionActual).toBeCloseTo(308.9, 0);
    expect(o.success).toBe(true);
    expect(runEcho(canyon, { temperature: 20, delay: 1.8, distance: 400 }).feedback).toMatch(/91 m off/);
  });

  it("round 2: in the cold the wall is closer than 343 m/s suggests", () => {
    const right = runEcho(cold, { temperature: -10, delay: 2.4, distance: 390 });
    expect(right.predictionActual).toBeCloseTo(390.2, 0);
    expect(right.success).toBe(true);
    const wrong = runEcho(cold, { temperature: -10, delay: 2.4, distance: 412 });
    expect(wrong.success).toBe(false);
    expect(wrong.feedback).toMatch(/343 m\/s is the speed at 20 °C/);
  });

  it("round 3: a 100 m echo of 0.573 s means 349 m/s, which is 30 °C", () => {
    const o = runEcho(thermometer, { distance: 100, delay: 0.573, temperature: 30 });
    expect(o.predictionActual).toBeCloseTo(349.04, 1);
    expect(o.success).toBe(true);
    expect(runEcho(thermometer, { distance: 100, delay: 0.573, temperature: 20 }).feedback).toMatch(/warmer/);
    expect(runEcho(thermometer, { distance: 100, delay: 0.573, temperature: 40 }).feedback).toMatch(/colder/);
  });

  it("guards the controls", () => {
    checkGuards(EchoExplorerPage, ECHO_META, { sliders: { "Estimated distance to the wall": 400 }, prediction: 300, feedback: /off/ });
  });

  it("plays through", async () => {
    await playThrough(EchoExplorerPage, ECHO_META, [
      { sliders: { "Estimated distance to the wall": 309 }, prediction: 309 },
      { sliders: { "Estimated distance to the wall": 390 }, prediction: 390 },
      { sliders: { "Estimated air temperature": 30 }, prediction: 349 },
    ]);
  });
});

describe("Planet Designer (worked by hand)", () => {
  it("round 1: 2 Earth masses at 1.41 Earth radii gives Earth's gravity", () => {
    const o = runPlanet(gravity, { mass: 2, radius: 1.41 });
    expect(o.properties.surfaceGravity).toBeCloseTo(9.82 * 2 / 1.41 ** 2, 2);
    expect(o.success).toBe(true);
    expect(runPlanet(gravity, { mass: 2, radius: 1 }).feedback).toMatch(/too strong/);
    expect(runPlanet(gravity, { mass: 2, radius: 2 }).feedback).toMatch(/too weak/);
  });

  it("round 2: gravity must be comfortable and the escape speed high", () => {
    const ok = runPlanet(atmosphere, { mass: 2, radius: 1.4 });
    expect(ok.properties.surfaceGravity).toBeCloseTo(10.02, 1);
    expect(ok.properties.escapeSpeed / 1000).toBeCloseTo(13.37, 1);
    expect(ok.success).toBe(true);
    expect(runPlanet(atmosphere, { mass: 1, radius: 1 }).feedback).toMatch(/below 13 km\/s/);
    expect(runPlanet(atmosphere, { mass: 5, radius: 1 }).feedback).toMatch(/outside the 8–12/);
  });

  it("round 3: a Saturn-like giant is lighter than water yet hard to escape", () => {
    const o = runPlanet(giant, { mass: 93.5, radius: 9.05 });
    expect(o.properties.meanDensity).toBeCloseTo(696, -1);
    expect(o.properties.meanDensity).toBeLessThan(1000);
    expect(o.success).toBe(true);
    expect(runPlanet(giant, { mass: 20, radius: 4 }).success).toBe(false);
  });

  it("guards the controls", () => {
    checkGuards(PlanetDesignerPage, PLANET_META, { sliders: { Radius: 1 }, prediction: 1.4, feedback: /too strong/ });
  });

  it("plays through", async () => {
    await playThrough(PlanetDesignerPage, PLANET_META, [
      { sliders: { Radius: 1.41 }, prediction: 1.41 },
      { sliders: { Mass: 2, Radius: 1.4 }, prediction: 13.4 },
      { sliders: { Mass: 93.5, Radius: 9.05 }, prediction: 696 },
    ]);
  });
});

describe("Solar System Builder (N-body, worked by hand)", () => {
  it("round 1: a = 2^(2/3) = 1.587 AU gives a two-year orbit; Kepler's T² = a³ holds", () => {
    const o = runSystem(year, { star: 1, distance: 1.59 });
    expect(o.periodYears).toBeCloseTo(1.59 ** 1.5, 2);
    expect(o.success).toBe(true);
    expect(o.semiMajorAxisAu).toBeCloseTo(1.59, 2);
    expect(o.energyDrift).toBeLessThan(1e-6);
    expect(runSystem(year, { star: 1, distance: 1 }).feedback).toMatch(/too quick/);
    expect(runSystem(year, { star: 1, distance: 3 }).feedback).toMatch(/too slow/);
  });

  it("round 2: four solar masses halve the year at 1 AU", () => {
    const o = runSystem(star, { star: 4, distance: 1 });
    expect(o.periodYears).toBeCloseTo(0.5, 2);
    expect(o.success).toBe(true);
    expect(runSystem(star, { star: 1, distance: 1 }).success).toBe(false);
  });

  it("round 3: 39.4 km/s at 1 AU makes an 8-year ellipse with a = 4 AU; 42 km/s is also bound but 41 km/s is not as quick", () => {
    const o = runSystem(comet, { star: 1, distance: 1, speed: 39.4 });
    expect(o.periodYears).toBeCloseTo(8, 1);
    expect(o.semiMajorAxisAu).toBeCloseTo(4, 1);
    expect(o.success).toBe(true);
    expect(o.path.length).toBeGreaterThan(50);
    expect(runSystem(comet, { star: 1, distance: 1, speed: 36 }).success).toBe(false);
    expect(runSystem(comet, { star: 1, distance: 1, speed: 41 }).periodYears!).toBeGreaterThan(20);
  });

  it("guards the controls", () => {
    checkGuards(SolarSystemBuilderPage, SYSTEM_META, { sliders: { "Orbital radius": 1 }, prediction: 1.5, feedback: /too quick/ });
  });

  it("plays through", async () => {
    await playThrough(SolarSystemBuilderPage, SYSTEM_META, [
      { sliders: { "Orbital radius": 1.59 }, prediction: 1.59 },
      { sliders: { "Star mass": 4 }, prediction: 4 },
      { sliders: { "Launch speed": 39.4 }, prediction: 4 },
    ]);
  });
});

describe("catalog", () => {
  it("lists the games of this batch as playable and none as coming soon", () => {
    const ids = ["microscope-builder", "virtual-guitar", "echo-explorer", "planet-designer", "solar-system-builder"];
    for (const id of ids) {
      expect(findCatalogEntry(id)?.kind).toBe("game");
    }
    const waves = PHYSICS_WORLDS.find((w) => w.id === "waves")!;
    // Six games from this batch, Resonance Swing and Doppler Chase (Phase 8), and Bottle Band, Bat Night Hunt and Surf the Wave (Phase 9).
    expect(waves.entries.filter((e) => e.kind === "game")).toHaveLength(7);
    expect(waves.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "optics")!.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "astronomy")!.comingSoon).toEqual([]);
  });
});
