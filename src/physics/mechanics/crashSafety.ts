import { assertNonNegative, assertPositive } from "../core";
import { calculateAverageCrashForce, calculateStoppingTime } from "./collisions";

/**
 * How crumple zones, seatbelts and airbags protect a passenger in a head-on crash into a wall.
 *
 * The passenger must lose all its momentum m v whatever happens (the impulse F Δt = m v is fixed). What the safety
 * parts change is the distance d, and so the time Δt = 2d/v, over which it happens: the average force is
 * F = m v² / (2 d) = m v / Δt.
 *
 * - Belted, the passenger slows down together with the car, so d is the car's crumple distance plus the stretch of
 *   the belt, plus a little more if an airbag catches the passenger as the belt stretches.
 * - Unbelted, the passenger keeps going at full speed while the car crumples and stops, then hits the dashboard (a few
 *   millimetres of give) or, if there is one, the airbag (its full cushion).
 *
 * Inputs SI (kg, m/s, m). Limitations: constant deceleration in each case (real crashes have force peaks, so peak
 * forces are higher than these averages), a passenger that reaches the dashboard only after the car has stopped (true
 * when the crumple distance is shorter than the gap to the dashboard), no rebound, and parts that always work.
 */
export interface Restraints {
  /** How far the car's front crumples, m. */
  readonly crumple: number;
  readonly seatbelt: boolean;
  readonly airbag: boolean;
}

/** Stretch of a seatbelt, m. */
export const BELT_STRETCH = 0.15;
/** Extra cushion from an airbag for a belted passenger, m. */
export const AIRBAG_WITH_BELT = 0.1;
/** Full airbag cushion for an unbelted passenger, m. */
export const AIRBAG_CUSHION = 0.25;
/** Give of a hard dashboard, m. */
export const DASHBOARD_GIVE = 0.005;

/** Distance over which the passenger stops, m. */
export function calculatePassengerStoppingDistance(restraints: Restraints): number {
  assertNonNegative(restraints.crumple, "crumple");
  if (restraints.seatbelt) return Math.max(0.001, restraints.crumple) + BELT_STRETCH + (restraints.airbag ? AIRBAG_WITH_BELT : 0);
  return restraints.airbag ? AIRBAG_CUSHION : DASHBOARD_GIVE;
}

export interface CrashResult {
  readonly stoppingDistance: number;
  readonly stoppingTime: number;
  readonly impulse: number;
  readonly averageForce: number;
}

export function calculateCrash(massKg: number, speed: number, restraints: Restraints): CrashResult {
  assertPositive(massKg, "massKg");
  assertPositive(speed, "speed");
  const stoppingDistance = calculatePassengerStoppingDistance(restraints);
  return {
    stoppingDistance,
    stoppingTime: calculateStoppingTime(speed, stoppingDistance),
    impulse: massKg * speed,
    averageForce: calculateAverageCrashForce(massKg, speed, stoppingDistance),
  };
}

export const kmhToMs = (kmh: number) => kmh / 3.6;
