import { describe, expect, it } from "vitest";
import { STANDARD_GRAVITY } from "../../src/physics/core";
import { calculatePendulumPeriod, stepPendulum } from "../../src/physics/mechanics";
import {
  AIR_SOUND_SPEED,
  QUIET,
  SEAWATER_SOUND_SPEED,
  addPhasors,
  calculateAbsorptionLoss,
  calculateAmplification,
  calculateBeamHalfAngle,
  calculateCancellingPhasor,
  calculateDetuningWindow,
  calculateLengthForSwings,
  calculatePatternPosition,
  calculatePropagationPhase,
  calculateRingTime,
  calculateSeawaterAbsorption,
  calculateSoundTravelTime,
  calculateSteadySize,
  calculateSwingsInTime,
  envelopeSize,
  isInBeam,
  stepEnvelope,
  travellingDisplacement,
} from "../../src/physics/waves";

describe("resonance envelope (driven, lightly damped oscillator)", () => {
  const glass = { naturalHz: 800, dampingRatio: 0.008 };

  it("agrees with the exact steady-state amplification near resonance", () => {
    const omega0 = 2 * Math.PI * glass.naturalHz;
    for (const hz of [790, 796, 800, 804, 812]) {
      const envelope = calculateSteadySize(glass, hz, 1) * omega0 * omega0;
      expect(envelope / calculateAmplification(hz, glass.naturalHz, glass.dampingRatio)).toBeCloseTo(1, 1);
    }
    expect(calculateSteadySize(glass, 800, 1) * omega0 * omega0).toBeCloseTo(1 / (2 * glass.dampingRatio), 6);
  });

  it("follows a direct integration of x'' + 2ζω₀x' + ω₀²x = F cos ωt as the wobble builds up", () => {
    const drive = 803;
    const omega0 = 2 * Math.PI * glass.naturalHz;
    const omega = 2 * Math.PI * drive;
    let x = 0;
    let v = 0;
    const dt = 1 / (glass.naturalHz * 400);
    const end = 2 * calculateRingTime(glass);
    let peak = 0;
    for (let t = 0; t < end; t += dt) {
      const acceleration = (xx: number, vv: number, tt: number) => Math.cos(omega * tt) - 2 * glass.dampingRatio * omega0 * vv - omega0 * omega0 * xx;
      const k1v = acceleration(x, v, t);
      const k2v = acceleration(x + (dt / 2) * v, v + (dt / 2) * k1v, t + dt / 2);
      const k3v = acceleration(x + (dt / 2) * (v + (dt / 2) * k1v), v + (dt / 2) * k2v, t + dt / 2);
      const k4v = acceleration(x + dt * (v + (dt / 2) * k2v), v + dt * k3v, t + dt);
      x += dt * (v + (dt / 6) * (k1v + k2v + k3v));
      v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      if (t > end - 2 / drive) peak = Math.max(peak, Math.abs(x));
    }
    const envelope = envelopeSize(stepEnvelope(QUIET, glass, drive, 1, end));
    expect(peak / envelope).toBeCloseTo(1, 1);
  });

  it("is exact for any step: one big step equals many small ones, and free ringing dies as e^(−t/τ)", () => {
    const once = stepEnvelope(QUIET, glass, 801, 1, 0.05);
    let many = QUIET;
    for (let i = 0; i < 50; i += 1) many = stepEnvelope(many, glass, 801, 1, 0.001);
    expect(many.re).toBeCloseTo(once.re, 12);
    expect(many.im).toBeCloseTo(once.im, 12);
    const ringing = stepEnvelope({ re: 1, im: 0 }, glass, 640, 0, calculateRingTime(glass));
    expect(envelopeSize(ringing)).toBeCloseTo(Math.exp(-1), 12);
  });

  it("gives the detuning window inside which the wobble reaches a fraction of its peak", () => {
    const window = calculateDetuningWindow(glass, 0.8);
    expect(window).toBeCloseTo(0.008 * 800 * 0.75, 9);
    const peak = calculateSteadySize(glass, 800, 1);
    expect(calculateSteadySize(glass, 800 + window, 1) / peak).toBeCloseTo(0.8, 9);
    expect(() => calculateRingTime({ naturalHz: 800, dampingRatio: 0.3 })).toThrow(RangeError);
  });
});

describe("superposition of waves", () => {
  it("adds in-step waves and cancels waves half a cycle apart", () => {
    expect(addPhasors([{ amplitude: 1, phase: 0.3 }, { amplitude: 1, phase: 0.3 }]).amplitude).toBeCloseTo(2, 12);
    const wave = { amplitude: 0.7, phase: 1.1 };
    expect(addPhasors([wave, calculateCancellingPhasor(wave)]).amplitude).toBeLessThan(1e-12);
    expect(addPhasors([{ amplitude: 1, phase: 0 }, { amplitude: 1, phase: Math.PI / 2 }]).amplitude).toBeCloseTo(Math.SQRT2, 12);
  });

  it("shifts a wave by half a cycle over half a wavelength, and nothing arrives before the front", () => {
    expect(calculatePropagationPhase(1.5, 3)).toBeCloseTo(Math.PI, 12);
    expect(calculatePropagationPhase(3, 3)).toBeCloseTo(0, 12);
    const wave = { amplitude: 2, phase: 0 };
    expect(travellingDisplacement(wave, 1, 3, 0, 0, 6, 1.9)).toBe(0);
    expect(travellingDisplacement(wave, 1, 3, 0, 0, 6, 2.25)).toBeCloseTo(2 * Math.cos(2 * Math.PI * 0.25), 12);
    expect(() => addPhasors([{ amplitude: -1, phase: 0 }])).toThrow(RangeError);
  });
});

describe("sound under water and in air", () => {
  it("has the same pitch make longer waves in water, and a pitch-independent travel time", () => {
    expect(SEAWATER_SOUND_SPEED / 200 / (AIR_SOUND_SPEED / 200)).toBeCloseTo(1500 / 343, 12);
    expect(calculateSoundTravelTime(6000, "water")).toBeCloseTo(4, 12);
    expect(calculateSoundTravelTime(6000, "air")).toBeCloseTo(6000 / 343, 12);
  });

  it("absorbs high notes far more than low ones (Thorp)", () => {
    expect(calculateSeawaterAbsorption(1000)).toBeCloseTo(0.11 / 2 + 44 / 4101 + 2.75e-4 + 0.003, 12);
    expect(calculateSeawaterAbsorption(100)).toBeLessThan(0.005);
    expect(calculateAbsorptionLoss(1000, 1_000_000)).toBeGreaterThan(10 * calculateAbsorptionLoss(100, 1_000_000));
  });

  it("spreads long waves widely through a gap and short waves into a narrow beam", () => {
    expect(calculateBeamHalfAngle(12, 10)).toBe(Math.PI / 2);
    expect(calculateBeamHalfAngle(5, 10)).toBeCloseTo(Math.PI / 6, 12);
    expect(isInBeam(5, 10, (25 * Math.PI) / 180)).toBe(true);
    expect(isInBeam(5, 10, (35 * Math.PI) / 180)).toBe(false);
    expect(() => calculateBeamHalfAngle(1, 0)).toThrow(RangeError);
  });
});

describe("pendulum wave", () => {
  it("chooses lengths for whole numbers of swings with T = 2π√(L/g)", () => {
    const length = calculateLengthForSwings(30, 20);
    expect(20 * calculatePendulumPeriod(length, STANDARD_GRAVITY)).toBeCloseTo(30, 9);
    expect(calculateSwingsInTime(length, 30)).toBeCloseTo(20, 9);
    expect(calculateLengthForSwings(30, 10) / calculateLengthForSwings(30, 20)).toBeCloseTo(4, 12);
  });

  it("neighbours one swing apart are on opposite sides at half-time; the full pendulum agrees closely", () => {
    expect(calculatePatternPosition(16, 0.5)).toBeCloseTo(1, 12);
    expect(calculatePatternPosition(17, 0.5)).toBeCloseTo(-1, 12);
    expect(calculatePatternPosition(17, 0.25)).toBeCloseTo(0, 12);
    const length = calculateLengthForSwings(30, 17);
    const amplitude = (8 * Math.PI) / 180;
    let state = { angle: amplitude, angularVelocity: 0 };
    for (let i = 0; i < 15 * 400; i += 1) state = stepPendulum(state, length, STANDARD_GRAVITY, 1 / 400);
    expect(state.angle / amplitude).toBeLessThan(-0.95);
  });
});
