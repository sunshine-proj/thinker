import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateBrakingGForce, calculateCentripetalAcceleration, calculateFreeFallSpeed, calculatePeriodForAcceleration, calculateRotorMinimumAngularSpeed, calculateWallGForce, rpmToRadiansPerSecond } from "../../../physics/mechanics";

/** The three rides that Amusement Park Physics brought with it (ROADMAP task 316). */
export const CAROUSEL_RADIUS = 5;
export const TOWER_HEIGHT = 40;
export const ROTOR_RADIUS = 2.5;
export const ROTOR_FRICTION = 0.4;

const TOWER_SPEED = calculateFreeFallSpeed(TOWER_HEIGHT);
const TOWER_ANSWER = TOWER_SPEED ** 2 / (4 * STANDARD_GRAVITY);
const MINIMUM_RPM = (calculateRotorMinimumAngularSpeed(ROTOR_RADIUS, ROTOR_FRICTION) * 60) / (2 * Math.PI);

export const RIDE_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "the-carousel",
    title: "The carousel",
    goal: `Riders sit ${CAROUSEL_RADIUS} m from the middle of a carousel. Set the seconds per turn so they feel half a g sideways.`,
    knobs: { value: { minimum: 2, maximum: 15, step: 0.1, drag: { x: 0.03 }, keys: [["tighter", "wider", 0.1], ["down", "up", 1]] } },
    start: { value: 10 },
    answer: Math.round(calculatePeriodForAcceleration(CAROUSEL_RADIUS, 0.5 * STANDARD_GRAVITY) * 10) / 10,
    text: (value) => `One turn in ${value.toFixed(1)} s`,
    judge(value) {
      const g = calculateCentripetalAcceleration(CAROUSEL_RADIUS, value) / STANDARD_GRAVITY;
      if (Math.abs(value - calculatePeriodForAcceleration(CAROUSEL_RADIUS, 0.5 * STANDARD_GRAVITY)) <= 0.2) return { ok: true, message: `Ride approved: ${g.toFixed(2)} g sideways.` };
      return { ok: false, message: `That is ${g.toFixed(2)} g: ${g > 0.5 ? "too wild, slow it down" : "too tame, spin it faster"}.` };
    },
    explain: (value) => [
      { label: "Speed of a rider", value: `${((2 * Math.PI * CAROUSEL_RADIUS) / value).toFixed(1)} m/s` },
      { label: "a = 4π²r/T²", value: `${calculateCentripetalAcceleration(CAROUSEL_RADIUS, value).toFixed(2)} m/s²` },
    ],
  },
  {
    id: "the-drop-tower",
    title: "The drop tower",
    goal: `Riders fall freely ${TOWER_HEIGHT} m, then brakes stop them. Drag the braking distance so they feel 3 g.`,
    knobs: { value: { minimum: 5, maximum: 40, step: 0.5, drag: { y: 0.12 }, keys: [["tighter", "wider", 0.5], ["down", "up", 5]] } },
    start: { value: 10 },
    answer: Math.round(TOWER_ANSWER * 2) / 2,
    text: (value) => `Brakes over ${value.toFixed(1)} m`,
    judge(value) {
      const g = calculateBrakingGForce(TOWER_SPEED, value);
      if (Math.abs(value - TOWER_ANSWER) <= 1.5) return { ok: true, message: `Ride approved: ${g.toFixed(1)} g on the brakes.` };
      return { ok: false, message: `Riders felt ${g.toFixed(1)} g: ${g > 3 ? "too harsh, brake over a longer run" : "gentler than asked, use a shorter run"}.` };
    },
    explain: (value) => [
      { label: "Speed after the fall", value: `${TOWER_SPEED.toFixed(1)} m/s` },
      { label: "g-force 1 + v²/(2sg)", value: `${calculateBrakingGForce(TOWER_SPEED, value).toFixed(2)} g` },
    ],
  },
  {
    id: "the-rotor",
    title: "The Rotor",
    goal: `Riders stand against the wall of a ${ROTOR_RADIUS} m drum (μ = ${ROTOR_FRICTION}). Spin it fast enough to drop the floor, but no more than 10 % faster than needed.`,
    knobs: { value: { minimum: 10, maximum: 60, step: 0.5, drag: { x: 0.12 }, keys: [["tighter", "wider", 0.5], ["down", "up", 5]] } },
    start: { value: 20 },
    answer: Math.ceil(MINIMUM_RPM * 2) / 2,
    text: (value) => `${value.toFixed(1)} turns a minute`,
    judge(value) {
      if (value < MINIMUM_RPM) return { ok: false, message: "Riders slid down the wall: friction could not hold their weight. Spin faster." };
      if (value > MINIMUM_RPM * 1.1) return { ok: false, message: `They stick, but at ${calculateWallGForce(ROTOR_RADIUS, rpmToRadiansPerSecond(value)).toFixed(1)} g: slow down a little.` };
      return { ok: true, message: `Floor down, riders stuck: ${calculateWallGForce(ROTOR_RADIUS, rpmToRadiansPerSecond(value)).toFixed(2)} g on the wall.` };
    },
    explain: (value) => [
      { label: "Push of the wall ω²r", value: `${calculateWallGForce(ROTOR_RADIUS, rpmToRadiansPerSecond(value)).toFixed(2)} g` },
      { label: "Friction can hold", value: `${(ROTOR_FRICTION * calculateWallGForce(ROTOR_RADIUS, rpmToRadiansPerSecond(value))).toFixed(2)} of a rider's weight` },
      { label: "Slowest safe spin √(g/μr)", value: `${MINIMUM_RPM.toFixed(1)} turns a minute` },
    ],
  },
]);
