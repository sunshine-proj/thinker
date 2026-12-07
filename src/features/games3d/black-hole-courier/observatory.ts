import type { ArcadeInput, ArcadeScienceItem } from "../../../game-engine/play3d/arcadeTypes";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { dragged, stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import { SOLAR_MASS, calculateIscoRadius, calculateSchwarzschildRadius, calculateTimeDilationFactor, classifyCircularOrbit } from "../../../physics/astronomy";

/**
 * The observatory levels of Black Hole Courier, taken over from Black Hole Explorer (ROADMAP task 302): a real
 * non-rotating black hole's horizon, slow clocks and closest safe orbit (src/physics/astronomy/blackHole.ts).
 * Drag the hole to give it mass, or drag the clock and the station in and out, then test it.
 */
export const OBSERVATIONS = 4;
export const OBSERVED_MASS = 10;
export const HORIZON_KM = 30;
export const HORIZON_TOLERANCE_KM = 1;
export const CLOCK_RATE = 0.5;
export const CLOCK_TOLERANCE = 0.02;
export const ORBIT_TOLERANCE_KM = 3;

export interface Observation {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly kind: "horizon" | "clock" | "orbit";
  readonly range: { readonly minimum: number; readonly maximum: number };
  readonly step: number;
  readonly start: number;
}

export const OBSERVATION_LEVELS: readonly Observation[] = Object.freeze([
  { id: "horizon-size", title: "Make a horizon", goal: `Make a black hole whose event horizon is ${HORIZON_KM} km in radius (within ${HORIZON_TOLERANCE_KM} km). Drag up or down to change its mass, then test.`, kind: "horizon", range: { minimum: 1, maximum: 100 }, step: 0.1, start: 3 },
  { id: "half-speed-clock", title: "Half-speed clock", goal: "This hole holds 10 Suns. Drag a clock to the distance where it ticks half as fast as one far away (within 0.02).", kind: "clock", range: { minimum: 20, maximum: 300 }, step: 0.5, start: 120 },
  { id: "safe-station", title: "Safe station", goal: `Round the same 10-Sun hole, drag a station to the closest orbit that is still stable (within ${ORBIT_TOLERANCE_KM} km).`, kind: "orbit", range: { minimum: 20, maximum: 150 }, step: 0.5, start: 50 },
]);

export const horizonKm = (suns: number) => calculateSchwarzschildRadius(suns * SOLAR_MASS) / 1000;

export interface ObservationResult {
  readonly value: number;
  readonly ok: boolean;
  readonly message: string;
}

export function observe(entry: Observation, value: number): ObservationResult {
  if (entry.kind === "horizon") {
    const km = horizonKm(value);
    const ok = Math.abs(km - HORIZON_KM) <= HORIZON_TOLERANCE_KM;
    return { value, ok, message: ok ? `${value.toFixed(1)} Suns packed inside a ${km.toFixed(1)} km horizon: the size of a city!` : `${value.toFixed(1)} Suns make a horizon of ${km.toFixed(1)} km: ${km > HORIZON_KM ? "too big, less mass" : "too small, more mass"}.` };
  }
  const rs = horizonKm(OBSERVED_MASS);
  if (value <= rs) return { value, ok: false, message: `${value} km is inside the horizon (${rs.toFixed(1)} km). Nothing can stay there!` };
  if (entry.kind === "clock") {
    const rate = calculateTimeDilationFactor(value * 1000, rs * 1000);
    const ok = Math.abs(rate - CLOCK_RATE) <= CLOCK_TOLERANCE;
    return { value, ok, message: ok ? `At ${value} km the clock ticks at ${rate.toFixed(3)}: one hour there is ${(1 / rate).toFixed(1)} hours far away.` : `At ${value} km the clock ticks at ${rate.toFixed(3)}: ${rate > CLOCK_RATE ? "too fast, go closer" : "too slow, move out"}.` };
  }
  const isco = calculateIscoRadius(rs * 1000) / 1000;
  const orbit = classifyCircularOrbit(value * 1000, rs * 1000);
  const ok = orbit === "stable" && value - isco <= ORBIT_TOLERANCE_KM;
  if (ok) return { value, ok, message: `${value} km, three horizon radii: the closest orbit that stays put.` };
  if (orbit === "no-orbit") return { value, ok, message: "Closer than 1.5 horizon radii there is no circular orbit at all: the station falls in. Move out." };
  if (orbit === "unstable") return { value, ok, message: "An orbit exists here but it is unstable: the slightest nudge and the station plunges. Move out." };
  return { value, ok, message: `Stable, but ${value} km is not the closest such orbit. Move in.` };
}

export interface ObservatoryState {
  readonly value: number;
  readonly grip: StageGrip<number> | null;
  readonly holdFor: number;
  readonly result: ObservationResult | null;
  /** Seconds since the last test, for the clocks and the station. */
  readonly since: number;
}

export const createObservatory = (entry: Observation): ObservatoryState => ({ value: entry.start, grip: null, holdFor: 0, result: null, since: 0 });

const tidy = (entry: Observation, value: number) => +(Math.round(Math.min(entry.range.maximum, Math.max(entry.range.minimum, value)) / entry.step) * entry.step).toFixed(1);

export function stepObservatory(entry: Observation, state: ObservatoryState, input: ArcadeInput, dt: number, mayTest: boolean): { readonly observatory: ObservatoryState; readonly tested: ObservationResult | null } {
  let { value, holdFor, result, since } = state;
  since += dt;
  if (result?.ok || !mayTest) return { observatory: { ...state, since }, tested: null };
  const fine = (input.held.has("right") ? 1 : 0) - (input.held.has("left") ? 1 : 0);
  const coarse = (input.held.has("up") ? 1 : 0) - (input.held.has("down") ? 1 : 0);
  if (fine !== 0 || coarse !== 0) {
    const steps = holdSteps(holdFor, dt, 2);
    if (steps > 0) value = tidy(entry, value + steps * (fine * entry.step + coarse * 10 * entry.step));
    holdFor += dt;
  } else holdFor = 0;
  // Mass is dragged up and down on the hole; a distance is dragged out and in, away from it and towards it.
  const drag = stageDrag(state.grip, value, input);
  if (drag.axis === (entry.kind === "horizon" ? "y" : "x")) value = tidy(entry, dragged(drag.from, drag.pixels));
  let tested: ObservationResult | null = null;
  if (input.pressed.has("test")) {
    result = tested = observe(entry, value);
    since = 0;
  }
  return { observatory: { value, grip: drag.grip, holdFor, result, since }, tested };
}

export const formatSetting = (entry: Observation, value: number) => (entry.kind === "horizon" ? `${value.toFixed(1)} Suns` : `${value} km from the middle`);

export function explainObservatory(entry: Observation, state: ObservatoryState): ArcadeScienceItem[] {
  const items: ArcadeScienceItem[] = [{ label: "Your setting", value: formatSetting(entry, state.value) }];
  if (entry.kind !== "horizon") items.push({ label: `A ${OBSERVED_MASS}-Sun black hole`, value: `horizon ${horizonKm(OBSERVED_MASS).toFixed(1)} km` });
  items.push({ label: "Horizon per Sun of mass", value: `${horizonKm(1).toFixed(2)} km` });
  return items;
}
