import type { ArcadeInput, ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { dragged, stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import { calculatePeakWavelength, calculateSolarLuminosity, calculateSolarRadius, calculateTemperatureFromPeak, classifySpectralType } from "../../../physics/astronomy";

/**
 * The telescope levels of Star Garden, taken over from Star Classifier (ROADMAP task 302): read a star's temperature
 * from its colour (Wien's law), then size up a giant and a dwarf (Stefan–Boltzmann, src/physics/astronomy/stars.ts).
 * Drag on the star to change it, then point the telescope to find out.
 */
export const TELESCOPE_TRIES = 4;

export interface TelescopeLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly kind: "temperature" | "radius" | "luminosity";
  readonly range: { readonly minimum: number; readonly maximum: number };
  readonly start: number;
  /** Allowed relative error. */
  readonly tolerance: number;
  readonly truth: number;
}

export const PEAK_NM = 290;
export const GIANT = Object.freeze({ temperature: 3600, luminosity: 1e5 });
export const DWARF = Object.freeze({ temperature: 25_000, radius: 0.0084 });

export const TELESCOPE_LEVELS: readonly TelescopeLevel[] = Object.freeze([
  { id: "colour-thermometer", title: "Colour thermometer", goal: `A blue-white star's light peaks at ${PEAK_NM} nm. Drag left or right to set its surface temperature (within 2%), then point the telescope.`, kind: "temperature", range: { minimum: 2000, maximum: 40_000 }, start: 6000, tolerance: 0.02, truth: calculateTemperatureFromPeak(PEAK_NM * 1e-9) },
  { id: "red-supergiant", title: "Red supergiant", goal: "A red star at 3600 K shines like 100 000 Suns. Drag left or right to give it its radius (within 5%).", kind: "radius", range: { minimum: 50, maximum: 2000 }, start: 120, tolerance: 0.05, truth: calculateSolarRadius(GIANT.luminosity, GIANT.temperature) },
  { id: "tiny-and-white", title: "Tiny and white-hot", goal: "A white dwarf at 25 000 K is only 0.0084 Suns in radius. Drag up or down to how bright it is (within 5%).", kind: "luminosity", range: { minimum: 0.001, maximum: 0.1 }, start: 0.004, tolerance: 0.05, truth: calculateSolarLuminosity(DWARF.radius, DWARF.temperature) },
]);

export interface TelescopeResult {
  readonly value: number;
  readonly ok: boolean;
  readonly message: string;
}

export interface TelescopeState {
  readonly value: number;
  readonly grip: StageGrip<number> | null;
  readonly result: TelescopeResult | null;
}

export const createTelescope = (entry: TelescopeLevel): TelescopeState => ({ value: entry.start, grip: null, result: null });

const tidy = (entry: TelescopeLevel, value: number) => Number(Math.min(entry.range.maximum, Math.max(entry.range.minimum, value)).toPrecision(entry.kind === "radius" ? 3 : 4));

export function formatValue(entry: TelescopeLevel, value: number): string {
  if (entry.kind === "temperature") return `${Math.round(value).toLocaleString("en-GB")} K`;
  if (entry.kind === "radius") return `${value} Suns in radius`;
  return `${Number(value.toPrecision(3))} Suns bright`;
}

export function judgeStar(entry: TelescopeLevel, value: number): TelescopeResult {
  const ok = Math.abs(value - entry.truth) <= entry.tolerance * entry.truth;
  const high = value > entry.truth;
  let message: string;
  if (entry.kind === "temperature") {
    const peak = calculatePeakWavelength(value) * 1e9;
    message = ok ? `${formatValue(entry, value)}: a class ${classifySpectralType(entry.truth)} star, nearly twice as hot as the Sun!` : `At ${formatValue(entry, value)} the light would peak at ${peak.toFixed(0)} nm, ${high ? "too blue: cooler" : "too red: hotter"}.`;
  } else if (entry.kind === "radius") {
    const light = calculateSolarLuminosity(value, GIANT.temperature);
    message = ok ? `Right: so wide that, put where the Sun is, it would swallow the Earth's orbit!` : `That wide, it would shine like ${Math.round(Number(light.toPrecision(2))).toLocaleString("en-GB")} Suns: ${high ? "too bright, so smaller" : "too faint, so bigger"}.`;
  } else {
    message = ok ? "Right: each patch of it is far brighter than the Sun's, but there is very little of it." : `${formatValue(entry, value)} is ${high ? "too bright" : "too faint"}. The radius counts squared and the temperature to the fourth power.`;
  }
  return { value, ok, message };
}

/** One frame of dialling and pointing. `pointed` is the result on the frame the telescope is used. */
export function stepTelescope(entry: TelescopeLevel, state: TelescopeState, input: ArcadeInput, mayPoint: boolean): { readonly scope: TelescopeState; readonly pointed: TelescopeResult | null } {
  let { value, result } = state;
  if (result?.ok || !mayPoint) return { scope: state, pointed: null };
  // ← → turn the dial finely (0.5%), ↑ ↓ in big steps (10%).
  const nudge = (factor: number) => {
    const next = tidy(entry, value * factor);
    value = next !== value ? next : tidy(entry, value * factor ** 2);
  };
  if (input.pressed.has("next")) nudge(1.005);
  if (input.pressed.has("previous")) nudge(1 / 1.005);
  if (input.pressed.has("dig")) nudge(1.1);
  if (input.pressed.has("plant")) nudge(1 / 1.1);
  // The dwarf is brightened by dragging up and down; the others are changed from side to side.
  const drag = stageDrag(state.grip, value, input);
  if (drag.axis === (entry.kind === "luminosity" ? "y" : "x")) value = tidy(entry, dragged(drag.from, drag.pixels));
  let pointed: TelescopeResult | null = null;
  if (input.pressed.has("grow")) result = pointed = judgeStar(entry, value);
  return { scope: { value, grip: drag.grip, result }, pointed };
}

export function explainTelescope(entry: TelescopeLevel, state: TelescopeState): ArcadeScienceItem[] {
  const items: ArcadeScienceItem[] = [{ label: "Your setting", value: formatValue(entry, state.value) }];
  if (entry.kind === "temperature") items.push({ label: "Wien's law", value: `peak wavelength = 2.898 × 10⁻³ m·K ÷ T; here ${PEAK_NM} nm` });
  if (entry.kind === "radius") items.push({ label: "The star", value: `${GIANT.temperature} K and ${GIANT.luminosity.toLocaleString("en-GB")} Suns bright; R = √L × (5772 K ÷ T)²` });
  if (entry.kind === "luminosity") items.push({ label: "The star", value: `${DWARF.temperature.toLocaleString("en-GB")} K and ${DWARF.radius} Suns in radius; L = R² × (T ÷ 5772 K)⁴` });
  return items;
}
