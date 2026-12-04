import { describe, expect, it } from "vitest";
import { calculateProjectileTrajectory, scoreProjectileShot } from "../../src/physics/mechanics/projectileMotion";

describe("Projectile motion model", () => {
  it("calculates the analytical range, flight time, height, and endpoints", () => {
    const trajectory = calculateProjectileTrajectory(
      { speedMetersPerSecond: 20, angleDegrees: 45 },
      20,
    );

    expect(trajectory.horizontalRangeMeters).toBeCloseTo(400 / 9.80665, 8);
    expect(trajectory.flightTimeSeconds).toBeCloseTo(
      (2 * 20 * Math.sin(Math.PI / 4)) / 9.80665,
      8,
    );
    expect(trajectory.maximumHeightMeters).toBeCloseTo(
      20 ** 2 / (4 * 9.80665),
      8,
    );
    expect(trajectory.points).toHaveLength(21);
    expect(trajectory.points[0]?.x).toBe(0);
    expect(trajectory.points[0]?.y).toBe(0);
    expect(trajectory.points.at(-1)?.x).toBeCloseTo(
      trajectory.horizontalRangeMeters,
      8,
    );
    expect(trajectory.points.at(-1)?.y).toBe(0);
  });

  it("gives complementary launch angles the same ideal range", () => {
    const shallow = calculateProjectileTrajectory({
      speedMetersPerSecond: 18,
      angleDegrees: 30,
    });
    const steep = calculateProjectileTrajectory({
      speedMetersPerSecond: 18,
      angleDegrees: 60,
    });

    expect(shallow.horizontalRangeMeters).toBeCloseTo(
      steep.horizontalRangeMeters,
      8,
    );
  });

  it("includes launch height and lands at the surface", () => {
    const trajectory = calculateProjectileTrajectory({
      speedMetersPerSecond: 12,
      angleDegrees: 20,
      launchHeightMeters: 1.5,
    });

    expect(trajectory.flightTimeSeconds).toBeGreaterThan(0);
    expect(trajectory.points.at(-1)?.y).toBe(0);
  });

  it.each([
    [{ speedMetersPerSecond: 0, angleDegrees: 45 }],
    [{ speedMetersPerSecond: 10, angleDegrees: 91 }],
    [{ speedMetersPerSecond: 10, angleDegrees: 45, gravityMetersPerSecondSquared: 0 }],
    [{ speedMetersPerSecond: 10, angleDegrees: 45, launchHeightMeters: -1 }],
    [{ speedMetersPerSecond: 10, angleDegrees: 0 }],
  ])("rejects invalid or non-flying launch parameters: %o", (parameters) => {
    expect(() => calculateProjectileTrajectory(parameters)).toThrow(RangeError);
  });

  it("rejects an invalid trajectory sampling resolution", () => {
    expect(() =>
      calculateProjectileTrajectory(
        { speedMetersPerSecond: 10, angleDegrees: 45 },
        1,
      ),
    ).toThrow(/sampleIntervals/);
  });

  it("scores a precise hit and gives no points for a miss", () => {
    const trajectory = calculateProjectileTrajectory({
      speedMetersPerSecond: Math.sqrt(25 * 9.80665),
      angleDegrees: 45,
    });
    const hit = scoreProjectileShot(trajectory, 25, 1.5, 25);
    const miss = scoreProjectileShot(trajectory, 40, 1.5, 25);

    expect(hit.hit).toBe(true);
    expect(hit.accuracyPoints).toBeGreaterThan(0);
    expect(hit.predictionPoints).toBe(20);
    expect(hit.score).toBe(hit.accuracyPoints + hit.predictionPoints);
    expect(miss.hit).toBe(false);
    expect(miss.score).toBe(0);
  });
});
