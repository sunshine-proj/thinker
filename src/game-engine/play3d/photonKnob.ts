import type { ArcadeAction } from "../arcade/arcadeTypes";
import type { Knob } from "./stageTune";

/**
 * Tuning a lamp or laser by its wavelength, shared by the games that fire photons: drag across for big changes and up
 * or down for fine ones, or hold ← → (fine) and ↑ ↓ (coarse). Spectral lines are narrow, hence the two gears.
 */
export const WAVELENGTH_KNOB: Knob = Object.freeze<Knob>({
  minimum: 80,
  maximum: 700,
  step: 0.1,
  drag: { x: 0.6, y: 0.1 },
  keys: [["shorter", "longer", 0.1], ["much-shorter", "much-longer", 5]],
});

export const WAVELENGTH_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "shorter", label: "Shorter wave", keys: ["ArrowLeft", "a"], hold: true },
  { id: "longer", label: "Longer wave", keys: ["ArrowRight", "d"], hold: true },
  { id: "much-shorter", label: "Much shorter", keys: ["ArrowDown", "s"], hold: true },
  { id: "much-longer", label: "Much longer", keys: ["ArrowUp", "w"], hold: true },
]);

export function colourName(wavelengthNm: number): string {
  if (wavelengthNm < 380) return "ultraviolet";
  if (wavelengthNm < 450) return "violet";
  if (wavelengthNm < 495) return "blue";
  if (wavelengthNm < 570) return "green";
  if (wavelengthNm < 590) return "yellow";
  if (wavelengthNm < 620) return "orange";
  if (wavelengthNm <= 750) return "red";
  return "infrared";
}

const COLOURS: Readonly<Record<string, string>> = { ultraviolet: "#cc5de8", violet: "#7048e8", blue: "#1c7ed6", green: "#37b24d", yellow: "#fcc419", orange: "#fd7e14", red: "#e03131", infrared: "#862e2e" };
/** The colour light of this wavelength is drawn in (invisible light gets a stand-in). */
export const lightColour = (wavelengthNm: number): string => COLOURS[colourName(wavelengthNm)]!;
