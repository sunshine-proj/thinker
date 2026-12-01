import { describe, expect, it } from "vitest";
import { EARTH_MEAN_RADIUS, EARTH_MOON_DISTANCE, SOLAR_EFFECTIVE_TEMPERATURE } from "../../src/physics/core";
import {
  MOON_APOGEE,
  MOON_PERIGEE,
  NODE_SHIFT_PER_MONTH,
  SOLAR_MASS,
  calculateDiscOverlap,
  calculateEarthShadowAtMoon,
  calculateHoleCircularAngularMomentum,
  calculateHoleCircularEnergy,
  calculateHoleCircularSpeed,
  calculateHoleEscapeSpeed,
  calculateIlluminatedFraction,
  calculateMainSequenceYears,
  calculateMassFromSchwarzschildRadius,
  calculateMoonShadowOnEarth,
  calculateRelativisticEscapeSpeed,
  calculateSatelliteEnergy,
  calculateShadowGroundSpeed,
  calculateShipClockRate,
  calculateShipEnergy,
  calculateSkyView,
  calculateStarDeathYears,
  calculateStarLuminosity,
  calculateStarTemperature,
  calculateTimeDilationFactor,
  calculateUmbraLength,
  calculateWhiteDwarfMass,
  isWaxing,
  lunarEclipseAtFullMoon,
  moonPhaseAt,
  phaseElongation,
  predictLaunch,
  solarEclipseAtNewMoon,
  starColourOf,
  starEndingOf,
  starStageAt,
  stepSatellite,
  stepShip,
  typicalBlackHoleRadiusKm,
  type SatelliteState,
} from "../../src/physics/astronomy";

const DEG = Math.PI / 180;

describe("satellite launches (two-body orbits)", () => {
  const mu = 520_000;
  const r = 150;
  const circular = Math.sqrt(mu / r);
  const launch = (speed: number, angle = 0): SatelliteState => ({ x: r, y: 0, vx: -speed * Math.sin(angle), vy: speed * Math.cos(angle) });

  /** Flies for `seconds` and reports the first event: crash, out of range, or still flying. */
  function fly(state: SatelliteState, seconds: number, crash: number, range: number) {
    let s = state;
    let min = Infinity;
    let max = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      s = stepSatellite(s, mu, 1 / 60);
      const radius = Math.hypot(s.x, s.y);
      min = Math.min(min, radius);
      max = Math.max(max, radius);
      if (radius <= crash) return { event: "crash", min, max, s };
      if (radius >= range) return { event: "out", min, max, s };
    }
    return { event: "flying", min, max, s };
  }

  it("a circular launch stays on its circle and conserves energy", () => {
    const start = launch(circular);
    const period = 2 * Math.PI * Math.sqrt(r ** 3 / mu);
    const result = fly(start, 3 * period, 1, 1e9);
    expect(result.min).toBeGreaterThan(r * 0.999);
    expect(result.max).toBeLessThan(r * 1.001);
    expect(calculateSatelliteEnergy(result.s, mu) / calculateSatelliteEnergy(start, mu)).toBeCloseTo(1, 6);
    expect(predictLaunch(mu, start, 85, 250).fate).toBe("orbit");
  });

  it("predicts each fate the simulation shows, including which comes first", () => {
    const cases: [number, number, string, string][] = [
      [circular, 0, "orbit", "flying"],
      [circular * 1.08, 0, "orbit", "flying"],
      [circular * 0.6, 0, "crash", "crash"],
      [circular * 1.3, 0, "out-of-range", "out"],
      [circular * Math.SQRT2 * 1.01, 0, "escape", "out"],
      [circular * 1.3, -60 * DEG, "out-of-range", "out"],
      [circular * 1.3, 60 * DEG, "crash", "crash"],
    ];
    for (const [speed, angle, fate, event] of cases) {
      const state = launch(speed, angle);
      expect(predictLaunch(mu, state, 85, 250).fate, `${speed.toFixed(1)} at ${angle}`).toBe(fate);
      expect(fly(state, 60, 85, 250).event, `${speed.toFixed(1)} at ${angle}`).toBe(event);
    }
  });

  it("a faster launch rises on the far side to the apoapsis the elements give", () => {
    const state = launch(circular * 1.1);
    const prediction = predictLaunch(mu, state, 85, 1e9);
    const result = fly(state, 60, 85, 1e9);
    expect(result.max / prediction.elements.apoapsis!).toBeCloseTo(1, 3);
    expect(prediction.elements.eccentricity).toBeCloseTo(1.1 ** 2 - 1, 9);
  });
});

describe("moon phases and eclipses", () => {
  it("lights none of the disc at new moon, half at the quarters and all at full moon", () => {
    expect(calculateIlluminatedFraction(0)).toBe(0);
    expect(calculateIlluminatedFraction(Math.PI / 2)).toBeCloseTo(0.5, 12);
    expect(calculateIlluminatedFraction(Math.PI)).toBe(1);
    expect(moonPhaseAt(0)).toBe("new");
    expect(moonPhaseAt(92 * DEG)).toBe("first-quarter");
    expect(moonPhaseAt(-90 * DEG)).toBe("last-quarter");
    expect(moonPhaseAt(350 * DEG)).toBe("new");
    expect(phaseElongation("waning-gibbous")).toBeCloseTo(225 * DEG, 12);
    expect(isWaxing(45 * DEG)).toBe(true);
    expect(isWaxing(200 * DEG)).toBe(false);
  });

  it("the Moon's umbra is about 375 000 km long, so it reaches Earth at perigee but not at apogee", () => {
    const length = calculateUmbraLength(1.7374e6);
    expect(length / 1e3).toBeGreaterThan(370_000);
    expect(length / 1e3).toBeLessThan(380_000);
    const near = calculateMoonShadowOnEarth(MOON_PERIGEE);
    const far = calculateMoonShadowOnEarth(MOON_APOGEE);
    expect(near.umbra / 1e3).toBeGreaterThan(80);
    expect(near.umbra / 1e3).toBeLessThan(140);
    expect(far.umbra).toBeLessThan(0);
    expect(near.penumbra / 1e3).toBeGreaterThan(3200);
    expect(near.penumbra / 1e3).toBeLessThan(3600);
  });

  it("the sky view agrees with the shadow radii: total inside the umbra, partial in the penumbra", () => {
    const near = calculateMoonShadowOnEarth(MOON_PERIGEE);
    expect(calculateSkyView(0, MOON_PERIGEE).kind).toBe("total");
    expect(calculateSkyView(0, MOON_PERIGEE).covered).toBe(1);
    expect(calculateSkyView(near.umbra * 0.99, MOON_PERIGEE).kind).toBe("total");
    expect(calculateSkyView(near.umbra * 1.01, MOON_PERIGEE).kind).toBe("partial");
    expect(calculateSkyView(near.penumbra * 0.99, MOON_PERIGEE).kind).toBe("partial");
    expect(calculateSkyView(near.penumbra * 1.01, MOON_PERIGEE).kind).toBe("none");
    const far = calculateMoonShadowOnEarth(MOON_APOGEE);
    const ring = calculateSkyView(-far.umbra * 0.99, MOON_APOGEE);
    expect(ring.kind).toBe("annular");
    expect(ring.covered).toBeGreaterThan(0.85);
    expect(ring.covered).toBeLessThan(1);
  });

  it("measures the overlap of two discs exactly in the simple cases", () => {
    expect(calculateDiscOverlap(1, 1, 2)).toBe(0);
    expect(calculateDiscOverlap(2, 1, 0.5)).toBeCloseTo(Math.PI, 12);
    // Two unit discs one radius apart share 2π/3 − √3/2.
    expect(calculateDiscOverlap(1, 1, 1)).toBeCloseTo((2 * Math.PI) / 3 - Math.sqrt(3) / 2, 12);
  });

  it("eclipses happen only near the nodes: about ±17° for the Sun and ±11° for the Moon", () => {
    expect(solarEclipseAtNewMoon(0)).toBe("annular");
    expect(solarEclipseAtNewMoon(0, MOON_PERIGEE)).toBe("total");
    expect(solarEclipseAtNewMoon(14 * DEG)).toBe("partial");
    expect(solarEclipseAtNewMoon(19 * DEG)).toBe("none");
    expect(solarEclipseAtNewMoon(90 * DEG)).toBe("none");
    expect(lunarEclipseAtFullMoon(0)).toBe("total");
    expect(lunarEclipseAtFullMoon(8 * DEG)).toBe("partial");
    expect(lunarEclipseAtFullMoon(13 * DEG)).toBe("penumbral");
    expect(lunarEclipseAtFullMoon(30 * DEG)).toBe("none");
    // Earth's umbra at the Moon is about 4600 km in radius, about 2.6 Moon radii.
    expect(calculateEarthShadowAtMoon(EARTH_MOON_DISTANCE).umbra / 1e3).toBeCloseTo(4600, -2);
    expect(NODE_SHIFT_PER_MONTH / DEG).toBeCloseTo(30.67, 1);
  });

  it("the shadow sweeps the equator at about half a kilometre per second", () => {
    const speed = calculateShadowGroundSpeed(MOON_PERIGEE);
    expect(speed).toBeGreaterThan(450);
    expect(speed).toBeLessThan(650);
    expect(calculateShadowGroundSpeed(MOON_APOGEE)).toBeLessThan(speed);
    expect(EARTH_MEAN_RADIUS).toBeGreaterThan(0);
  });
});

describe("star lives by mass", () => {
  it("the Sun lives 10 billion years at 5772 K, and heavy stars burn out fast", () => {
    expect(calculateMainSequenceYears(1)).toBe(1e10);
    expect(calculateStarTemperature(1)).toBeCloseTo(SOLAR_EFFECTIVE_TEMPERATURE, 9);
    expect(calculateStarLuminosity(10)).toBeCloseTo(3162.3, 0);
    expect(calculateMainSequenceYears(10)).toBeCloseTo(1e10 / 316.23, -3);
    // t ∝ M / L: the fuel is the mass, the burn rate the brightness.
    for (const mass of [0.3, 2, 7, 40]) expect(calculateMainSequenceYears(mass)).toBeCloseTo((1e10 * mass) / calculateStarLuminosity(mass), -2);
  });

  it("names the colour from the temperature and the ending from the mass", () => {
    expect(starColourOf(calculateStarTemperature(1))).toBe("yellow");
    expect(starColourOf(calculateStarTemperature(0.3))).toBe("red");
    expect(starColourOf(calculateStarTemperature(0.5))).toBe("orange");
    expect(starColourOf(calculateStarTemperature(2))).toBe("white");
    expect(starColourOf(calculateStarTemperature(5))).toBe("blue");
    expect(starEndingOf(7)).toBe("white-dwarf");
    expect(starEndingOf(8)).toBe("neutron-star");
    expect(starEndingOf(25)).toBe("black-hole");
  });

  it("goes from main sequence to giant to remnant", () => {
    const life = calculateMainSequenceYears(5);
    expect(starStageAt(5, life * 0.99).kind).toBe("main-sequence");
    expect(starStageAt(5, life * 1.05)).toEqual({ kind: "giant", supergiant: false });
    expect(starStageAt(15, calculateStarDeathYears(15) * 1.01)).toEqual({ kind: "remnant", ending: "neutron-star" });
    expect(calculateWhiteDwarfMass(1)).toBeCloseTo(0.503, 3);
    expect(typicalBlackHoleRadiusKm()).toBeCloseTo(29.5, 0);
    expect(() => starStageAt(0, 1)).toThrow(RangeError);
  });
});

describe("flying near a black hole (pseudo-Newtonian)", () => {
  const hole = { rs: 40, c: 200 };

  it("puts the innermost stable orbit at 3 r_s and the marginally bound orbit at 2 r_s", () => {
    expect(calculateHoleCircularEnergy(hole, 2 * hole.rs)).toBeCloseTo(0, 9);
    expect(calculateHoleCircularEnergy(hole, 2.5 * hole.rs)).toBeLessThan(0);
    const l = (r: number) => calculateHoleCircularAngularMomentum(hole, r);
    expect(l(3 * hole.rs)).toBeLessThan(l(2.9 * hole.rs));
    expect(l(3 * hole.rs)).toBeLessThan(l(3.1 * hole.rs));
  });

  it("keeps a circular orbit circular and conserves energy without thrust", () => {
    const r = 5 * hole.rs;
    let ship = { x: r, y: 0, vx: 0, vy: calculateHoleCircularSpeed(hole, r), tau: 0 };
    const energy = calculateShipEnergy(hole, ship);
    for (let i = 0; i < 1200; i += 1) ship = stepShip(hole, ship, { ax: 0, ay: 0 }, 1 / 120).ship;
    expect(Math.hypot(ship.x, ship.y) / r).toBeCloseTo(1, 4);
    expect(calculateShipEnergy(hole, ship) / energy).toBeCloseTo(1, 6);
  });

  it("a ship dropped from rest falls through the horizon; one at escape speed gets away", () => {
    let ship = { x: 4 * hole.rs, y: 0, vx: 0, vy: 0, tau: 0 };
    let fell = false;
    for (let i = 0; i < 600 && !fell; i += 1) {
      const step = stepShip(hole, ship, { ax: 0, ay: 0 }, 1 / 120);
      ship = step.ship;
      fell = step.fellIn;
    }
    expect(fell).toBe(true);
    let away = { x: 4 * hole.rs, y: 0, vx: calculateHoleEscapeSpeed(hole, 4 * hole.rs) * 1.01, vy: 0, tau: 0 };
    for (let i = 0; i < 2400; i += 1) away = stepShip(hole, away, { ax: 0, ay: 0 }, 1 / 120).ship;
    expect(away.vx).toBeGreaterThan(0);
    expect(calculateShipEnergy(hole, away)).toBeGreaterThan(0);
  });

  it("hovering with thrust equal to the pull runs the ship clock at √(1 − r_s/r)", () => {
    const r = 2.5 * hole.rs;
    const pull = (hole.rs * hole.c ** 2) / 2 / (r - hole.rs) ** 2;
    let ship = { x: r, y: 0, vx: 0, vy: 0, tau: 0 };
    for (let i = 0; i < 240; i += 1) ship = stepShip(hole, ship, { ax: pull, ay: 0 }, 1 / 120).ship;
    expect(ship.tau / 2).toBeCloseTo(calculateTimeDilationFactor(r, hole.rs), 6);
    expect(calculateShipClockRate(hole, r, 0)).toBeCloseTo(Math.sqrt(0.6), 12);
    expect(calculateShipClockRate(hole, 1e9, 0.6 * hole.c)).toBeCloseTo(0.8, 6);
    expect(calculateShipClockRate(hole, hole.rs, 0)).toBe(0);
    expect(calculateRelativisticEscapeSpeed(hole, hole.rs)).toBe(hole.c);
  });

  it("in real time, the game's hole is like one of about 20 000 Suns", () => {
    const realRs = (hole.rs / hole.c) * 299_792_458;
    expect(calculateMassFromSchwarzschildRadius(realRs) / SOLAR_MASS).toBeCloseTo(20_300, -3);
  });
});
