import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeScienceItem } from "../../../game-engine/play3d/arcadeTypes";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { calculateOrbitalElements, integrateOrbit, type OrbitalElements } from "../../../physics/astronomy";
import { EARTH_GRAVITATIONAL_PARAMETER as MU, EARTH_MEAN_RADIUS, Vector2 } from "../../../physics/core";

/**
 * The Earth missions of Satellite Juggler, taken over from Orbit Simulator (ROADMAP task 300): real kilometres and
 * kilometres per second round a point-mass Earth. The satellite is let go level with the Earth's middle, moving
 * sideways; drag up and down to set its speed and, where allowed, left and right to set its height. Two-body gravity
 * (src/physics/astronomy/orbits.ts) decides the orbit.
 */

/** Orbits that dip below this altitude meet the air and decay. */
export const ATMOSPHERE_ALTITUDE_KM = 100;
export const EARTH_LAUNCHES = 5;
/** Seconds one lap takes on screen. */
export const FLIGHT_SECONDS = 4;
export const EARTH_CENTRE = Object.freeze({ x: 480, y: 288 });
const KM = 1000;
const EARTH_RADIUS_KM = EARTH_MEAN_RADIUS / KM;
/** Stage pixels per kilometre: the Earth, the heights and the paths are all to this one scale. */
export const PX_PER_KM = 110 / EARTH_RADIUS_KM;
export const ARROW = Object.freeze({ base: 26, perKmPerSecond: 45 });
const SPEED_STEP = 0.01;
const ALTITUDE_STEP = 10;
const SPEED_PER_PIXEL = 1 / 150;
const ALTITUDE_PER_PIXEL = 20;

export type OrbitGoal =
  | { readonly kind: "circular"; readonly maximumEccentricity: number }
  | { readonly kind: "apoapsis"; readonly targetAltitudeKm: number; readonly toleranceKm: number }
  | { readonly kind: "period"; readonly targetMinutes: number; readonly toleranceFraction: number; readonly maximumEccentricity: number };

export interface OrbitMission {
  readonly altitude: { readonly start: number; readonly fixed: boolean; readonly minimum: number; readonly maximum: number };
  readonly speed: { readonly start: number; readonly minimum: number; readonly maximum: number };
  readonly goal: OrbitGoal;
  readonly hint: string;
}

export const EARTH_MISSIONS: Readonly<Record<"low-earth-orbit" | "transfer-ellipse" | "three-hour-orbit", OrbitMission>> = Object.freeze({
  "low-earth-orbit": {
    altitude: { start: 500, fixed: true, minimum: 500, maximum: 500 },
    speed: { start: 6.8, minimum: 6, maximum: 9 },
    goal: { kind: "circular", maximumEccentricity: 0.02 },
    hint: "Circle speed is √(μ / r), with r measured from the Earth's middle.",
  },
  "transfer-ellipse": {
    altitude: { start: 400, fixed: true, minimum: 400, maximum: 400 },
    speed: { start: 7.8, minimum: 7, maximum: 10 },
    goal: { kind: "apoapsis", targetAltitudeKm: 5000, toleranceKm: 250 },
    hint: "A little extra speed here raises the far side of the orbit a long way.",
  },
  "three-hour-orbit": {
    altitude: { start: 1000, fixed: false, minimum: 300, maximum: 8000 },
    speed: { start: 7.35, minimum: 5, maximum: 9 },
    goal: { kind: "period", targetMinutes: 180, toleranceFraction: 0.015, maximumEccentricity: 0.03 },
    hint: "Higher circles take longer. Find the height first, keeping the speed right for a circle there.",
  },
});

export interface OrbitSetting {
  readonly altitudeKm: number;
  readonly speedKmPerSecond: number;
}

export interface OrbitResult {
  readonly elements: OrbitalElements;
  readonly periapsisKm: number;
  readonly apoapsisKm: number | null;
  readonly periodMinutes: number | null;
  readonly success: boolean;
  readonly message: string;
}

const startState = (setting: OrbitSetting) => ({
  position: new Vector2(EARTH_MEAN_RADIUS + setting.altitudeKm * KM, 0),
  velocity: new Vector2(0, setting.speedKmPerSecond * KM),
});

export function judgeOrbit(mission: OrbitMission, setting: OrbitSetting): OrbitResult {
  const state = startState(setting);
  const elements = calculateOrbitalElements(MU, state.position, state.velocity);
  const periapsisKm = (elements.periapsis - EARTH_MEAN_RADIUS) / KM;
  const apoapsisKm = elements.apoapsis === null ? null : (elements.apoapsis - EARTH_MEAN_RADIUS) / KM;
  const periodMinutes = elements.period === null ? null : elements.period / 60;
  const base = { elements, periapsisKm, apoapsisKm, periodMinutes };
  const fail = (message: string): OrbitResult => ({ ...base, success: false, message });
  const win = (message: string): OrbitResult => ({ ...base, success: true, message });
  if (!elements.bound || apoapsisKm === null || periodMinutes === null) return fail("At or above escape speed: it leaves the Earth for good. Slower!");
  if (periapsisKm < ATMOSPHERE_ALTITUDE_KM) return fail(`It dips to ${periapsisKm.toFixed(0)} km, into the air, and burns up. Too slow lowers the far side.`);
  const { goal } = mission;
  const stretch = elements.eccentricity.toFixed(3);
  if (goal.kind === "circular") {
    return elements.eccentricity <= goal.maximumEccentricity
      ? win(`A circle! One lap takes ${periodMinutes.toFixed(0)} minutes.`)
      : fail(`An oval from ${periapsisKm.toFixed(0)} to ${apoapsisKm.toFixed(0)} km (stretch ${stretch}). ${apoapsisKm > setting.altitudeKm + 1 && periapsisKm >= setting.altitudeKm - 1 ? "A bit slower." : "A bit faster."}`);
  }
  if (goal.kind === "apoapsis") {
    return Math.abs(apoapsisKm - goal.targetAltitudeKm) <= goal.toleranceKm
      ? win(`The far side reaches ${apoapsisKm.toFixed(0)} km. Mission done!`)
      : fail(`The highest point is ${apoapsisKm.toFixed(0)} km, not ${goal.targetAltitudeKm} km. ${apoapsisKm < goal.targetAltitudeKm ? "Faster." : "Slower."}`);
  }
  if (elements.eccentricity > goal.maximumEccentricity) return fail(`One lap takes ${periodMinutes.toFixed(0)} minutes, but it's an oval (stretch ${stretch}). It must be a circle: change the speed for this height.`);
  return Math.abs(periodMinutes - goal.targetMinutes) <= goal.targetMinutes * goal.toleranceFraction
    ? win(`A lap of ${periodMinutes.toFixed(0)} minutes: three hours!`)
    : fail(`A circle, but a lap takes ${periodMinutes.toFixed(0)} minutes, not ${goal.targetMinutes}. ${periodMinutes < goal.targetMinutes ? "Go higher." : "Go lower."}`);
}

export const earthStage = (xMetres: number, yMetres: number) => ({
  x: EARTH_CENTRE.x + (xMetres / KM) * PX_PER_KM,
  y: EARTH_CENTRE.y - (yMetres / KM) * PX_PER_KM,
});

export const launchPoint = (altitudeKm: number) => earthStage(EARTH_MEAN_RADIUS + altitudeKm * KM, 0);
export const speedTip = (setting: OrbitSetting) => {
  const at = launchPoint(setting.altitudeKm);
  return { x: at.x, y: at.y - ARROW.base - (setting.speedKmPerSecond - 5) * ARROW.perKmPerSecond };
};

/**
 * The path in stage pixels, at equal steps of time (so a satellite drawn along it is slow far out and fast close in):
 * one lap for a bound orbit, until it hits the Earth or leaves the picture otherwise.
 */
export function orbitPoints(setting: OrbitSetting, count = 240): readonly { readonly x: number; readonly y: number }[] {
  const state = startState(setting);
  const elements = calculateOrbitalElements(MU, state.position, state.velocity);
  const { points } = integrateOrbit(MU, state, elements.period ?? 40_000, { collisionRadius: EARTH_MEAN_RADIUS, escapeRadius: 6e7 });
  const total = points[points.length - 1]!.timeSeconds;
  let index = 0;
  return Array.from({ length: count + 1 }, (_, step) => {
    const time = (step / count) * total;
    while (index < points.length - 2 && points[index + 1]!.timeSeconds < time) index += 1;
    const from = points[index]!;
    const to = points[index + 1]!;
    const share = Math.min(1, Math.max(0, (time - from.timeSeconds) / (to.timeSeconds - from.timeSeconds || 1)));
    const at = from.position.add(to.position.subtract(from.position).scale(share));
    return earthStage(at.x, at.y);
  });
}

interface Anchor {
  readonly x: number;
  readonly y: number;
  readonly setting: OrbitSetting;
  readonly axis: "speed" | "altitude" | null;
}

export interface EarthState {
  readonly setting: OrbitSetting;
  readonly anchor: Anchor | null;
  readonly holdFor: number;
  readonly flight: { readonly at: number; readonly setting: OrbitSetting; readonly points: readonly { readonly x: number; readonly y: number }[]; readonly done: boolean } | null;
  readonly result: OrbitResult | null;
}

export function createEarth(mission: OrbitMission): EarthState {
  return { setting: { altitudeKm: mission.altitude.start, speedKmPerSecond: mission.speed.start }, anchor: null, holdFor: 0, flight: null, result: null };
}

const clampTo = (value: number, range: { readonly minimum: number; readonly maximum: number }, step: number) =>
  +(Math.round(Math.min(range.maximum, Math.max(range.minimum, value)) / step) * step).toFixed(2);

/** One frame: aiming, launching and the lap in flight. `landed` is true on the frame a flight finishes. */
export function stepEarth(
  mission: OrbitMission,
  state: EarthState,
  input: ArcadeInput,
  time: number,
  dt: number,
  mayLaunch: boolean,
): { readonly earth: EarthState; readonly launched: boolean; readonly landed: OrbitResult | null } {
  let { setting, anchor, holdFor, flight, result } = state;
  const flying = flight !== null && !flight.done;
  const set = (altitudeKm: number, speedKmPerSecond: number) => {
    setting = {
      altitudeKm: mission.altitude.fixed ? mission.altitude.start : clampTo(altitudeKm, mission.altitude, ALTITUDE_STEP),
      speedKmPerSecond: clampTo(speedKmPerSecond, mission.speed, SPEED_STEP),
    };
  };
  const faster = (input.held.has("faster") ? 1 : 0) - (input.held.has("slower") ? 1 : 0);
  const higher = (input.held.has("turn-right") ? 1 : 0) - (input.held.has("turn-left") ? 1 : 0);
  if (faster !== 0 || higher !== 0) {
    const steps = holdSteps(holdFor, dt, 5);
    if (steps > 0) set(setting.altitudeKm + higher * steps * ALTITUDE_STEP, setting.speedKmPerSecond + faster * steps * SPEED_STEP);
    holdFor += dt;
  } else holdFor = 0;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) anchor = { x: pointer.x, y: pointer.y, setting, axis: null };
  if (anchor && pointer) {
    const dx = pointer.x - anchor.x;
    const dy = anchor.y - pointer.y;
    // The first clear movement decides what the drag changes, so setting one value never nudges the other.
    if (anchor.axis === null && Math.hypot(dx, dy) > 8) anchor = { ...anchor, axis: !mission.altitude.fixed && Math.abs(dx) > Math.abs(dy) ? "altitude" : "speed" };
    if (anchor.axis === "speed") set(anchor.setting.altitudeKm, anchor.setting.speedKmPerSecond + dy * SPEED_PER_PIXEL);
    if (anchor.axis === "altitude") set(anchor.setting.altitudeKm + dx * ALTITUDE_PER_PIXEL, anchor.setting.speedKmPerSecond);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) anchor = null;
  let launched = false;
  if (input.pressed.has("launch") && mayLaunch && !flying) {
    flight = { at: time, setting, points: orbitPoints(setting), done: false };
    result = null;
    launched = true;
  }
  let landed: OrbitResult | null = null;
  if (flight && !flight.done && time - flight.at >= FLIGHT_SECONDS) {
    flight = { ...flight, done: true };
    result = judgeOrbit(mission, flight.setting);
    landed = result;
  }
  return { earth: { setting, anchor, holdFor, flight, result }, launched, landed };
}

export function explainEarth(state: EarthState): ArcadeScienceItem[] {
  const items: ArcadeScienceItem[] = [
    { label: "The Earth's pull", value: `μ = GM = ${(MU / 1e14).toFixed(3)} × 10¹⁴ m³/s²; radius ${EARTH_RADIUS_KM.toFixed(0)} km` },
    { label: "Let go at", value: `${state.setting.altitudeKm} km up, ${state.setting.speedKmPerSecond.toFixed(2)} km/s sideways` },
  ];
  const result = state.result;
  if (result) {
    items.push({ label: "Closest and farthest", value: `${result.periapsisKm.toFixed(0)} and ${result.apoapsisKm === null ? "∞" : result.apoapsisKm.toFixed(0)} km up` });
    if (result.periodMinutes !== null) items.push({ label: "One lap", value: `${result.periodMinutes.toFixed(1)} minutes (Kepler: bigger orbits take longer)` });
  }
  return items;
}
