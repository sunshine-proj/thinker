import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateAverageCrashForce, calculateCrashGForce, calculateImpulseForce, calculateInelasticVelocity, calculateKineticEnergyLoss, calculateStoppingDistanceForGForce } from "../../../physics/mechanics";

/** The three crash tests that Car Safety Engineer brought with it (ROADMAP task 318). */
export const CAR_MASS = 1200;
export const CRASH_SPEED = 15;
export const OCCUPANT_MASS = 70;
export const HEAVY_MASS = 1500;
export const HEAVY_SPEED = 20;
export const LIGHT_MASS = 1000;

export const CAR_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "the-crumple-zone",
    title: "The crumple zone",
    goal: `A ${CAR_MASS} kg car hits a wall at ${CRASH_SPEED} m/s. Drag the crumple zone to a length that slows the car at 12 to 20 g.`,
    knobs: { value: { minimum: 0.2, maximum: 2, step: 0.01, drag: { x: 0.004 }, keys: [["less", "more", 0.01], ["down", "up", 0.1]] } },
    start: { value: 0.2 },
    answer: calculateStoppingDistanceForGForce(CRASH_SPEED, 16),
    text: (value) => `Crumple zone ${value.toFixed(2)} m`,
    judge(value) {
      const g = calculateCrashGForce(CRASH_SPEED, value);
      if (g > 20) return { ok: false, message: `${g.toFixed(0)} g is not survivable: the crumple zone is too short.` };
      if (g < 12) return { ok: false, message: `${g.toFixed(1)} g is gentle, but ${value.toFixed(2)} m of crumple zone makes the car too long.` };
      return { ok: true, message: `Passed: the car stops over ${value.toFixed(2)} m at ${g.toFixed(1)} g.` };
    },
    explain: (value) => [
      { label: "Deceleration v²/(2s)", value: `${calculateCrashGForce(CRASH_SPEED, value).toFixed(1)} g` },
      { label: "Average force on the car", value: `${(calculateAverageCrashForce(CAR_MASS, CRASH_SPEED, value) / 1000).toFixed(0)} kN` },
    ],
  },
  {
    id: "the-airbag",
    title: "The airbag",
    goal: `A ${OCCUPANT_MASS} kg passenger at ${CRASH_SPEED} m/s is stopped by the airbag. Set the stopping time so the average force is 8 to 10 kN.`,
    knobs: { value: { minimum: 20, maximum: 300, step: 1, drag: { x: 0.5 }, keys: [["less", "more", 1], ["down", "up", 10]] } },
    start: { value: 40 },
    answer: Math.round((OCCUPANT_MASS * CRASH_SPEED * 1000) / 9000),
    text: (value) => `Stop in ${value.toFixed(0)} ms`,
    judge(value) {
      const force = calculateImpulseForce(OCCUPANT_MASS, CRASH_SPEED, value / 1000);
      if (force > 10_000) return { ok: false, message: `${(force / 1000).toFixed(1)} kN is too harsh: let the bag deflate over a longer time.` };
      if (force < 8000) return { ok: false, message: `${(force / 1000).toFixed(1)} kN is soft, but so slow a stop ends on the dashboard.` };
      return { ok: true, message: `Passed: stopping in ${value.toFixed(0)} ms takes ${(force / 1000).toFixed(1)} kN.` };
    },
    explain: (value) => [
      { label: "Momentum to remove", value: `${OCCUPANT_MASS * CRASH_SPEED} kg·m/s` },
      { label: "Average force m Δv / Δt", value: `${(calculateImpulseForce(OCCUPANT_MASS, CRASH_SPEED, value / 1000) / 1000).toFixed(1)} kN (${(calculateImpulseForce(OCCUPANT_MASS, CRASH_SPEED, value / 1000) / (OCCUPANT_MASS * STANDARD_GRAVITY)).toFixed(0)} g)` },
    ],
  },
  {
    id: "the-head-on-collision",
    title: "The head-on collision",
    goal: `A ${HEAVY_MASS} kg car at ${HEAVY_SPEED} m/s meets a ${LIGHT_MASS} kg car head-on and they stick. How fast must the light car come for the wreck to stop dead?`,
    knobs: { value: { minimum: 5, maximum: 40, step: 0.1, drag: { x: 0.08 }, keys: [["less", "more", 0.1], ["down", "up", 2]] } },
    start: { value: 10 },
    answer: (HEAVY_MASS * HEAVY_SPEED) / LIGHT_MASS,
    text: (value) => `Light car ${value.toFixed(1)} m/s`,
    judge(value) {
      const after = calculateInelasticVelocity(HEAVY_MASS, HEAVY_SPEED, LIGHT_MASS, -value);
      if (Math.abs(after) <= 0.5) return { ok: true, message: `Passed: the two momenta cancel and the wreck stops.` };
      return { ok: false, message: `The wreck slides on at ${Math.abs(after).toFixed(1)} m/s ${after > 0 ? "the heavy car's way" : "the light car's way"}.` };
    },
    explain: (value) => [
      { label: "Momenta", value: `${HEAVY_MASS * HEAVY_SPEED} and ${(LIGHT_MASS * value).toFixed(0)} kg·m/s, opposite ways` },
      { label: "Speed of the wreck", value: `${calculateInelasticVelocity(HEAVY_MASS, HEAVY_SPEED, LIGHT_MASS, -value).toFixed(2)} m/s` },
      { label: "Kinetic energy into deformation", value: `${(calculateKineticEnergyLoss(HEAVY_MASS, HEAVY_SPEED, LIGHT_MASS, -value) / 1000).toFixed(0)} kJ` },
    ],
  },
]);
