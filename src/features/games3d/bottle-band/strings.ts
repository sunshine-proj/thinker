import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { calculateFrettedFrequency, calculateNoteFrequency, calculateStringFrequency, calculateTouchedHarmonic } from "../../../physics/waves";

/**
 * The string levels of Bottle Band, taken over from Virtual Guitar (ROADMAP task 296): turn the tuning peg, press the
 * string at a fret, and touch it lightly to ring a harmonic (src/physics/waves/strings.ts).
 */
export const STRING_LENGTH = 0.65;
export const LINEAR_DENSITY = 0.0005;
export const E4_HZ = calculateNoteFrequency(64);
export const E2_HZ = calculateNoteFrequency(40);
export const A2_HZ = calculateNoteFrequency(45);
export const OPEN_HARMONIC_HZ = 110;
export const NOTE_TOLERANCE_HZ = 1;

/** The setting the player changes: tension (N), finger distance from the nut (m) or touch point (fraction). */
export interface StringSetting { readonly kind: "tune" | "fret" | "harmonic"; readonly value: number }

export interface StringRound {
  readonly id: string;
  readonly kind: StringSetting["kind"];
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly targetHz: number;
  readonly range: { readonly minimum: number; readonly maximum: number; readonly step: number; readonly start: number };
  /** Value change per stage pixel dragged. */
  readonly perPixel: number;
  describe(setting: StringSetting): string;
  explain(setting: StringSetting): readonly ArcadeScienceItem[];
}

export const STRING_ROUNDS: readonly StringRound[] = Object.freeze([
  {
    id: "string-tune", kind: "tune", title: "Tune the string", goal: `Drag the tuning peg up or down until the string sounds E (${E4_HZ.toFixed(1)} Hz), within ${NOTE_TOLERANCE_HZ} Hz.`,
    hint: "A tighter string sounds higher.", targetHz: E4_HZ, range: { minimum: 20, maximum: 150, step: 0.1, start: 60 }, perPixel: 0.2,
    describe: (s) => `The ${STRING_LENGTH} metre string is pulled with ${s.value.toFixed(1)} newtons.`,
    explain: (s) => [
      { label: "Tension", value: `${s.value.toFixed(1)} N` },
      { label: "Wave speed on the string", value: `${Math.sqrt(s.value / LINEAR_DENSITY).toFixed(0)} m/s` },
      { label: "Note", value: `${calculateStringFrequency(STRING_LENGTH, s.value, LINEAR_DENSITY).toFixed(1)} Hz (wanted ${E4_HZ.toFixed(1)} Hz)` },
    ],
  },
  {
    id: "string-fret", kind: "fret", title: "Place the finger", goal: `The open string sounds low E (${E2_HZ.toFixed(1)} Hz). Slide your finger along it until it sounds A (${A2_HZ.toFixed(0)} Hz).`,
    hint: "A shorter string sounds higher.", targetHz: A2_HZ, range: { minimum: 0, maximum: 0.4, step: 0.001, start: 0.05 }, perPixel: 0.001,
    describe: (s) => `A finger presses the string ${(s.value * 100).toFixed(1)} centimetres from the nut.`,
    explain: (s) => [
      { label: "Free string", value: `${((STRING_LENGTH - s.value) * 100).toFixed(1)} of ${STRING_LENGTH * 100} cm` },
      { label: "Note", value: `${calculateFrettedFrequency(E2_HZ, STRING_LENGTH, s.value).toFixed(1)} Hz (wanted ${A2_HZ.toFixed(1)} Hz)` },
    ],
  },
  {
    id: "string-harmonic", kind: "harmonic", title: "Ring a harmonic", goal: `The open string sounds ${OPEN_HARMONIC_HZ} Hz. Touch it lightly at the spot that rings ${3 * OPEN_HARMONIC_HZ} Hz, three times higher.`,
    hint: "The third harmonic stands still a third of the way along.", targetHz: 3 * OPEN_HARMONIC_HZ, range: { minimum: 0.05, maximum: 0.5, step: 0.005, start: 0.22 }, perPixel: 1 / 650,
    describe: (s) => `A fingertip touches the string ${(s.value * 100).toFixed(1)} percent of the way along.`,
    explain: (s) => {
      const mode = calculateTouchedHarmonic(s.value);
      return [
        { label: "Touch point", value: `${(s.value * 100).toFixed(1)} % of the string` },
        { label: "Rings", value: mode === null ? "only a weak dull note" : `harmonic ${mode}: ${mode * OPEN_HARMONIC_HZ} Hz` },
      ];
    },
  },
]);

export const createString = (round: number): StringSetting => ({ kind: STRING_ROUNDS[round]!.kind, value: STRING_ROUNDS[round]!.range.start });

/** The note the string sounds with this setting, Hz. */
export function stringHz(_round: number, setting: StringSetting): number {
  if (setting.kind === "tune") return calculateStringFrequency(STRING_LENGTH, setting.value, LINEAR_DENSITY);
  if (setting.kind === "fret") return calculateFrettedFrequency(E2_HZ, STRING_LENGTH, setting.value);
  return (calculateTouchedHarmonic(setting.value) ?? 1) * OPEN_HARMONIC_HZ;
}

/** What is wrong with this setting, or null when it plays the note. */
export function stringProblem(round: number, setting: StringSetting): string | null {
  const target = STRING_ROUNDS[round]!.targetHz;
  const hz = stringHz(round, setting);
  if (setting.kind === "harmonic") {
    const mode = calculateTouchedHarmonic(setting.value);
    if (mode === 3) return null;
    return mode === null ? "That spot only damps the string: it isn't a still point of any low harmonic." : `That rings harmonic ${mode}, ${hz} Hz. You want the third.`;
  }
  if (Math.abs(hz - target) <= NOTE_TOLERANCE_HZ) return null;
  return `${hz.toFixed(1)} Hz is ${hz > target ? "too high" : "too low"}. ${STRING_ROUNDS[round]!.hint}`;
}

// ---------- the stage ----------
export const NECK = Object.freeze({ x0: 150, x1: 800, y: 280, grab: 80 });
export const pegY = 190;
/** Where the finger or fingertip sits on the stage, for the fret and harmonic levels. */
export const touchX = (setting: StringSetting) => NECK.x0 + (setting.kind === "fret" ? setting.value / STRING_LENGTH : setting.value) * (NECK.x1 - NECK.x0);

type Dragged = { readonly string: StringSetting; readonly anchor: { readonly x: number; readonly y: number; readonly value: number } | null; readonly holdFor: number };

/**
 * Changes the string by a drag (up and down on the peg level, along the string on the others, both relative to where it
 * started) or by the arrow keys.
 */
export function adjustString(round: number, state: Dragged, input: ArcadeInput, dt: number): Dragged {
  const { range, perPixel, kind } = STRING_ROUNDS[round]!;
  const snap = (value: number) => +(Math.round(Math.min(range.maximum, Math.max(range.minimum, value)) / range.step) * range.step).toFixed(3);
  let { string, anchor, holdFor } = state;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const way = (down("more") || down("next") ? 1 : 0) - (down("less") || down("previous") ? 1 : 0);
  if (way === 0) holdFor = 0;
  else {
    string = { ...string, value: snap(string.value + way * holdSteps(holdFor, dt, 5) * range.step) };
    holdFor += dt;
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer && pointer.y > 110 && pointer.y < 420) anchor = { x: pointer.x, y: pointer.y, value: string.value };
  if (anchor && pointer?.down) {
    const moved = kind === "tune" ? anchor.y - pointer.y : pointer.x - anchor.x;
    if (moved !== 0) string = { ...string, value: snap(anchor.value + moved * perPixel) };
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) anchor = null;
  return { string, anchor, holdFor };
}
