import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { calculateDistanceForIlluminance, calculateIlluminance, calculateRotationAngleDegrees, calculateTiltFromReading, calculateTiltedAccelerometerReading } from "../../../physics/mechanics/sensors";

/** The three sensor cases that Smartphone Detective brought with it (ROADMAP task 318). */
export const TILT_READING = 4.9;
export const GYRO_RATE = 90;
export const GYRO_TIME = 2;
export const LAMP = 400;
export const TARGET_LUX = 100;

export const PHONE_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "the-tilted-phone",
    title: "The tilted phone",
    goal: `A phone resting on a ramp reads ${TILT_READING} m/s² along its long edge. Tilt the ramp to the angle that gives that reading.`,
    knobs: { value: { minimum: 0, maximum: 90, step: 0.5, drag: { x: 0.2 }, keys: [["less", "more", 0.5], ["down", "up", 5]] } },
    start: { value: 10 },
    answer: Math.round(calculateTiltFromReading(TILT_READING) * 2) / 2,
    text: (value) => `Ramp at ${value.toFixed(1)}°`,
    judge(value) {
      const reading = calculateTiltedAccelerometerReading(value);
      if (Math.abs(value - calculateTiltFromReading(TILT_READING)) <= 1) return { ok: true, message: `Case solved: a ${value.toFixed(1)}° ramp reads ${reading.toFixed(2)} m/s².` };
      return { ok: false, message: `At ${value.toFixed(1)}° it would read ${reading.toFixed(2)} m/s², ${reading > TILT_READING ? "more" : "less"} than ${TILT_READING}.` };
    },
    explain: (value) => [
      { label: "Reading g sin θ", value: `${calculateTiltedAccelerometerReading(value).toFixed(2)} m/s²` },
      { label: "The clue", value: `${TILT_READING} m/s² means ${calculateTiltFromReading(TILT_READING).toFixed(1)}°` },
    ],
  },
  {
    id: "the-turning-phone",
    title: "The turning phone",
    goal: `The gyroscope read a steady ${GYRO_RATE}°/s for ${GYRO_TIME} s. Turn the phone through the angle it really turned.`,
    knobs: { value: { minimum: 0, maximum: 360, step: 1, drag: { x: 0.8 }, keys: [["less", "more", 1], ["down", "up", 15]] } },
    start: { value: 45 },
    answer: calculateRotationAngleDegrees(GYRO_RATE, GYRO_TIME),
    text: (value) => `Turned ${value.toFixed(0)}°`,
    judge(value) {
      const truth = calculateRotationAngleDegrees(GYRO_RATE, GYRO_TIME);
      if (Math.abs(value - truth) <= 3) return { ok: true, message: `Case solved: ${GYRO_RATE}°/s for ${GYRO_TIME} s is half a turn.` };
      return { ok: false, message: `${value.toFixed(0)}° is ${value > truth ? "further" : "less far"} than the gyroscope's rate and time say.` };
    },
    explain: (value) => [
      { label: "Rate × time", value: `${GYRO_RATE}°/s × ${GYRO_TIME} s = ${calculateRotationAngleDegrees(GYRO_RATE, GYRO_TIME)}°` },
      { label: "Your angle would take", value: `${(value / GYRO_RATE).toFixed(2)} s` },
    ],
  },
  {
    id: "the-lamp-distance",
    title: "The lamp distance",
    goal: `A ${LAMP} cd lamp gives ${LAMP} lux at 1 m. Hold the phone where its light sensor reads ${TARGET_LUX} lux.`,
    knobs: { value: { minimum: 0.5, maximum: 5, step: 0.05, drag: { x: 0.008 }, keys: [["less", "more", 0.05], ["down", "up", 0.25]] } },
    start: { value: 1 },
    answer: calculateDistanceForIlluminance(LAMP, TARGET_LUX),
    text: (value) => `Phone ${value.toFixed(2)} m from the lamp`,
    judge(value) {
      const truth = calculateDistanceForIlluminance(LAMP, TARGET_LUX);
      const lux = calculateIlluminance(LAMP, value);
      if (Math.abs(value - truth) / truth <= 0.03) return { ok: true, message: `Case solved: at ${value.toFixed(2)} m the sensor reads ${lux.toFixed(0)} lux.` };
      return { ok: false, message: `The sensor reads ${lux.toFixed(0)} lux there: ${lux > TARGET_LUX ? "too bright, move away" : "too dim, come closer"}.` };
    },
    explain: (value) => [
      { label: "Reading I/d²", value: `${calculateIlluminance(LAMP, value).toFixed(0)} lux` },
      { label: "A quarter of the light", value: `at twice the distance, ${calculateDistanceForIlluminance(LAMP, TARGET_LUX)} m` },
    ],
  },
]);
