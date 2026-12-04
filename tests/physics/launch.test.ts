import { describe, expect, it } from "vitest";
import { SEA_LEVEL_AIR_DENSITY } from "../../src/physics/mechanics/drag";
import { CHUTE_RIP_SPEED, PARTS, downrangeOf, stageCount, stageEnd, G0, HOME, MOON, activeEngine, airDensityAt, craftAt, createStack, gravityAtHeight, heightOf, isStable, localVelocity, massProperties, muOf, orbitOf, separate, stageDeltaV, stageFuel, stepCraft, thrustOf, thrustToWeight, type Craft, type World } from "../../src/physics/astronomy/launch";

const fly = (world: World, craft: Craft, seconds: number, throttle = 0, tilt = 0, dt = 1 / 60) => {
  let next = craft;
  for (let i = 0; i < Math.round(seconds / dt); i += 1) next = stepCraft(world, next, { throttle, tilt }, dt);
  return next;
};

describe("launch physics", () => {
  it("splits a stack at its decouplers and measures distance along the curved ground", () => {
    const parts = ["spark", "small", "decoupler", "vacuum", "small", "nose"];
    expect(stageCount(parts)).toBe(2);
    expect(stageEnd(createStack(parts))).toBe(2);
    expect(stageEnd(createStack(["spark", "small"]))).toBe(2);
    // A quarter of the way round the world is a quarter of its circumference.
    expect(downrangeOf(HOME, { x: HOME.radius, y: 0 })).toBeCloseTo((Math.PI / 2) * HOME.radius, 6);
    expect(PARTS.vacuum!.isp!).toBeGreaterThan(PARTS.spark!.isp!);
    expect(PARTS.small!.mass).toBeGreaterThan(0);
    // The parachute is given up for lost well below orbital speed, and the home air matches the standard atmosphere.
    expect(CHUTE_RIP_SPEED).toBeLessThan(Math.sqrt(muOf(HOME) / HOME.radius));
    expect(airDensityAt(HOME, 0)).toBeCloseTo(SEA_LEVEL_AIR_DENSITY, 6);
  });

  it("weakens gravity with height and thins the air", () => {
    expect(gravityAtHeight(HOME, 0)).toBeCloseTo(G0, 10);
    expect(gravityAtHeight(HOME, HOME.radius)).toBeCloseTo(G0 / 4, 10);
    expect(airDensityAt(HOME, HOME.scaleHeight)).toBeCloseTo(1.225 / Math.E, 8);
    expect(airDensityAt(HOME, HOME.airTop)).toBe(0);
    expect(airDensityAt(MOON, 0)).toBe(0);
  });

  it("gains the speed the rocket equation promises, in empty space with no gravity", () => {
    const nowhere: World = { ...MOON, gravity: 1e-12, radius: 1e9 };
    const stack = createStack(["spark", "small", "nose"]);
    const after = fly(nowhere, craftAt(nowhere, stack, 100), 80, 1);
    expect(stageFuel(after.stack)).toBe(0);
    expect(Math.hypot(after.vx, after.vy)).toBeCloseTo(stageDeltaV(stack.parts)[0]!, -1);
    expect(stageDeltaV(stack.parts)[0]).toBeCloseTo(230 * G0 * Math.log(790 / 290), 6);
  });

  it("keeps a circular orbit closed above the air", () => {
    const height = 40_000;
    const speed = Math.sqrt(muOf(HOME) / (HOME.radius + height));
    const start = craftAt(HOME, createStack(["nose"]), height, 0, 0, speed);
    const orbit = orbitOf(HOME, start);
    expect(orbit.eccentricity).toBeLessThan(1e-9);
    expect(orbit.periapsis).toBeCloseTo(height, 2);
    const end = fly(HOME, start, 600);
    expect(Math.abs(heightOf(HOME, end) - height)).toBeLessThan(150);
    expect(orbitOf(HOME, craftAt(HOME, start.stack, height, 0, 0, speed * 1.5)).apoapsis).toBe(Infinity);
  });

  it("splits motion into up and along", () => {
    const v = localVelocity(craftAt(HOME, createStack(["nose"]), 10, 5000, 7, 11));
    expect(v.up).toBeCloseTo(7, 8);
    expect(v.along).toBeCloseTo(11, 8);
  });

  it("is stable with fins and unstable without", () => {
    expect(isStable(massProperties(createStack(["spark", "small", "nose"])))).toBe(false);
    expect(isStable(massProperties(createStack(["spark", "fins", "small", "nose"])))).toBe(true);
  });

  it("an unstable rocket tumbles in thick air; a finned one flies straight", () => {
    const lean = (parts: string[]) => {
      let craft = { ...craftAt(HOME, createStack(parts), 0), tilt: 0.02 };
      let worst = 0;
      for (let i = 0; i < 60 * 25; i += 1) {
        craft = stepCraft(HOME, craft, { throttle: 1, tilt: 0 }, 1 / 60);
        worst = Math.max(worst, Math.abs(craft.tilt));
      }
      return worst;
    };
    expect(lean(["boost", "fins", "large", "nose"])).toBeLessThan(0.1);
    expect(lean(["boost", "large", "nose"])).toBeGreaterThan(1);
  });

  it("stages: drops the lowest stage and lights the next engine", () => {
    const stack = createStack(["boost", "big-fins", "large", "decoupler", "vacuum", "small", "nose"]);
    expect(activeEngine(stack)!.id).toBe("boost");
    const upper = separate(stack);
    expect(upper.parts).toEqual(["vacuum", "small", "nose"]);
    expect(activeEngine(upper)!.id).toBe("vacuum");
    expect(separate(upper)).toBe(upper);
    expect(thrustOf(upper, HOME, 0, 1)).toBeCloseTo(14_000 * 0.3, 0);
    expect(thrustOf(upper, HOME, 50_000, 1)).toBe(14_000);
    expect(thrustToWeight(stack, HOME)).toBeGreaterThan(1.3);
  });

  it("slows to a survivable speed under a parachute", () => {
    const craft = { ...craftAt(HOME, createStack(["capsule", "chute"]), 800), chute: true };
    expect(Math.abs(localVelocity(fly(HOME, craft, 30)).up)).toBeLessThan(8);
  });

  it("rejects unknown parts", () => {
    expect(() => createStack(["warp-drive"])).toThrow(RangeError);
  });
});
