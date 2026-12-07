import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { calculateBicycleSpeed, calculateResistiveForce, calculateRiderPower, calculateSpeedForPower, calculateWheelTorque, type RideParameters } from "../../../physics/mechanics";

/** Gears, climbing and air drag: the three stages that Bicycle Physics brought with it (ROADMAP task 316). */
export const FRONT_TEETH = 48;
export const CADENCE = 90;
export const WHEEL_CIRCUMFERENCE = 2.1;
export const CLIMB: RideParameters = { massKg: 85, rollingResistance: 0.005, dragArea: 0.35, grade: 0.06 };
export const FLAT: Omit<RideParameters, "dragArea"> = { massKg: 80, rollingResistance: 0.004, grade: 0 };
const FLAT_SPEED = 40 / 3.6;

const gearSpeed = (rear: number) => calculateBicycleSpeed(CADENCE, FRONT_TEETH, rear, WHEEL_CIRCUMFERENCE) * 3.6;
/** The drag area that takes exactly 250 W at 40 km/h, by bisection. */
function bestDragArea(): number {
  let low = 0.1;
  let high = 0.6;
  for (let i = 0; i < 60; i += 1) {
    const middle = (low + high) / 2;
    if (calculateRiderPower(FLAT_SPEED, { ...FLAT, dragArea: middle }) < 250) low = middle;
    else high = middle;
  }
  return low;
}

export const GEAR_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "choose-the-gear",
    title: "Choose the gear",
    goal: `${FRONT_TEETH} teeth at the front, ${CADENCE} pedal turns a minute, a ${WHEEL_CIRCUMFERENCE} m wheel. Pick the rear sprocket that rides at 25 km/h.`,
    knobs: { value: { minimum: 11, maximum: 34, step: 1, drag: { x: 0.06 }, keys: [["lower", "higher", 1], ["brake", "pedal", 1]] } },
    start: { value: 15 },
    answer: 22,
    text: (value) => `Rear sprocket: ${value} teeth`,
    judge(value) {
      const speed = gearSpeed(value);
      if (Math.abs(speed - 25) <= 1) return { ok: true, message: `${speed.toFixed(1)} km/h: the wheel turns ${(FRONT_TEETH / value).toFixed(2)} times per pedal turn.` };
      return { ok: false, message: `That gear rides at ${speed.toFixed(1)} km/h: ${speed > 25 ? "use a bigger sprocket" : "use a smaller sprocket"}.` };
    },
    explain: (value) => [
      { label: "Speed", value: `${gearSpeed(value).toFixed(1)} km/h` },
      { label: "Wheel torque for 40 N·m at the pedals", value: `${calculateWheelTorque(40, FRONT_TEETH, value).toFixed(0)} N·m` },
    ],
  },
  {
    id: "up-the-hill",
    title: "Up the hill",
    goal: "An 85 kg rider and bike climb a 6 % hill with 200 W. Set the speed that takes just that power.",
    knobs: { value: { minimum: 3, maximum: 40, step: 0.2, drag: { x: 0.04 }, keys: [["lower", "higher", 0.2], ["brake", "pedal", 2]] } },
    start: { value: 20 },
    answer: Math.round(calculateSpeedForPower(200, CLIMB) * 3.6 * 5) / 5,
    text: (value) => `Climbing at ${value.toFixed(1)} km/h`,
    judge(value) {
      const power = calculateRiderPower(value / 3.6, CLIMB);
      if (Math.abs(power - 200) <= 10) return { ok: true, message: `Steady up the hill: ${power.toFixed(0)} W at ${value.toFixed(1)} km/h.` };
      return { ok: false, message: `That speed takes ${power.toFixed(0)} W: ${power > 200 ? "too much, ride slower" : "you have power to spare"}.` };
    },
    explain: (value) => [
      { label: "Force to overcome", value: `${calculateResistiveForce(value / 3.6, CLIMB).toFixed(0)} N` },
      { label: "Power needed", value: `${calculateRiderPower(value / 3.6, CLIMB).toFixed(0)} W` },
    ],
  },
  {
    id: "the-time-trial",
    title: "The time trial",
    goal: "Hold 40 km/h on the flat with 250 W. Drag the rider's position: how small must the drag area be?",
    knobs: { value: { minimum: 0.15, maximum: 0.5, step: 0.005, drag: { y: 0.0012 }, keys: [["lower", "higher", 0.005], ["brake", "pedal", 0.05]] } },
    start: { value: 0.45 },
    answer: Math.round(bestDragArea() / 0.005) * 0.005,
    text: (value) => `Drag area ${value.toFixed(3)} m²`,
    judge(value) {
      const power = calculateRiderPower(FLAT_SPEED, { ...FLAT, dragArea: value });
      if (Math.abs(power - 250) <= 8) return { ok: true, message: `Tucked in: ${power.toFixed(0)} W holds 40 km/h.` };
      return { ok: false, message: `40 km/h takes ${power.toFixed(0)} W like that: ${power > 250 ? "tuck in lower" : "you can sit up a little"}.` };
    },
    explain: (value) => [
      { label: "Air drag at 40 km/h", value: `${(calculateResistiveForce(FLAT_SPEED, { ...FLAT, dragArea: value }) - calculateResistiveForce(0, { ...FLAT, dragArea: value })).toFixed(1)} N` },
      { label: "Power needed", value: `${calculateRiderPower(FLAT_SPEED, { ...FLAT, dragArea: value }).toFixed(0)} W` },
    ],
  },
]);
