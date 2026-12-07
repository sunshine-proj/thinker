import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { FRESH_WATER_DENSITY } from "../../../physics/core";
import {
  calculateBernoulliPressureDrop,
  calculatePoiseuilleResistance,
  calculateReynoldsNumber,
  calculateSpeedFromFlow,
  isLaminar,
} from "../../../physics/fluids";

/**
 * Pipe Puzzle (ROADMAP task 308). Fit pipe pieces into the gaps of a pipeline, then open the valve. Water speeds up
 * where the pipe narrows (continuity) and its pressure falls (Bernoulli); thick oil in long pipes obeys Poiseuille's
 * law, pipes end to end adding their resistance and pipes side by side their flow (src/physics/fluids/pipes.ts).
 */
export const TRIES = 3;
export const OIL = Object.freeze({ density: 900, viscosity: 0.1 });
export const PUMP_PRESSURE = 50_000;

export type PipeJob =
  /** Water at a set flow; each gap is a piece whose speed (m/s) or pressure drop (kPa) is asked for. */
  | { readonly kind: "speed" | "drop"; readonly flow: number; readonly mainMm: number; readonly targets: readonly number[]; readonly within: number }
  /** Oil pushed by the pump; the total flow (L/s) is asked for. */
  | { readonly kind: "series" | "parallel"; readonly pieceMetres: number; readonly targetFlow: number; readonly within: number };

export interface PipeLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly job: PipeJob;
  readonly gaps: number;
  /** Inside diameters of the pieces on the rack, mm. */
  readonly rack: readonly number[];
}

export const PIPE_LEVELS: readonly PipeLevel[] = Object.freeze([
  { id: "the-nozzle", title: "The fire hose", goal: "2 litres a second flow. Fit the nozzle that shoots the water out at 20 m/s.", job: { kind: "speed", flow: 2, mainMm: 40, targets: [20], within: 1 }, gaps: 1, rack: [25, 8, 20, 11.5, 16] },
  { id: "sprinkler", title: "The sprinkler", goal: "1 litre a second. The garden wants a gentle 5 m/s.", job: { kind: "speed", flow: 1, mainMm: 40, targets: [5], within: 0.4 }, gaps: 1, rack: [30, 8, 22, 12, 16] },
  { id: "two-speeds", title: "Slow then fast", goal: "4 litres a second: 2 m/s through the first piece, 8 m/s through the second.", job: { kind: "speed", flow: 4, mainMm: 60, targets: [2, 8], within: 0.4 }, gaps: 2, rack: [16, 35, 25, 50] },
  { id: "venturi", title: "The suction throat", goal: "5 litres a second in a 50 mm pipe. Fit the throat where the pressure falls by 40 kPa.", job: { kind: "drop", flow: 5, mainMm: 50, targets: [40], within: 3 }, gaps: 1, rack: [40, 18, 32, 22, 26] },
  { id: "gentle-venturi", title: "The flow meter", goal: "The same flow, but the meter needs a drop of only 10 kPa.", job: { kind: "drop", flow: 5, mainMm: 50, targets: [10], within: 1 }, gaps: 1, rack: [28, 50, 22, 35, 42] },
  { id: "two-throats", title: "Two throats", goal: "3 litres a second in a 40 mm pipe: a 5 kPa drop first, then a 20 kPa drop.", job: { kind: "drop", flow: 3, mainMm: 40, targets: [5, 20], within: 2 }, gaps: 2, rack: [36, 20, 31, 24] },
  { id: "oil-line", title: "The oil line", goal: "The pump pushes thick oil through 10 m of pipe. Deliver 1 litre a second.", job: { kind: "series", pieceMetres: 10, targetFlow: 1, within: 0.05 }, gaps: 1, rack: [45, 20, 36, 25, 30] },
  { id: "end-to-end", title: "End to end", goal: "Two 5 m pieces in a row. Deliver 0.65 litres a second.", job: { kind: "series", pieceMetres: 5, targetFlow: 0.65, within: 0.04 }, gaps: 2, rack: [36, 20, 30, 25] },
  { id: "side-by-side", title: "Side by side", goal: "Two 10 m pipes share the pump. Together they must carry 1.47 litres a second.", job: { kind: "parallel", pieceMetres: 10, targetFlow: 1.47, within: 0.04 }, gaps: 2, rack: [36, 20, 30, 25] },
  { id: "grand-pipeline", title: "The grand pipeline", goal: "Three 5 m pieces in a row. Deliver 0.8 litres a second.", job: { kind: "series", pieceMetres: 5, targetFlow: 0.8, within: 0.04 }, gaps: 3, rack: [36, 25, 30] },
]);

export const pipeLevelOf = (level: number): PipeLevel => PIPE_LEVELS[Math.min(PIPE_LEVELS.length - 1, Math.max(0, level))] as PipeLevel;

export interface PipeResult {
  readonly ok: boolean;
  /** Speed (m/s) and, for water, pressure drop (kPa) in each gap. */
  readonly speeds: readonly number[];
  readonly drops: readonly number[];
  /** Total flow, L/s. */
  readonly flow: number;
  readonly message: string;
}

/** What flows when these rack pieces (mm) fill the gaps. */
export function runPipes(level: PipeLevel, pieces: readonly number[]): PipeResult {
  const job = level.job;
  if ("targets" in job) {
    const speeds = pieces.map((mm) => calculateSpeedFromFlow(job.flow / 1000, mm / 1000));
    const main = calculateSpeedFromFlow(job.flow / 1000, job.mainMm / 1000);
    const drops = speeds.map((speed) => calculateBernoulliPressureDrop(main, speed, FRESH_WATER_DENSITY) / 1000);
    const measured = job.kind === "speed" ? speeds : drops;
    const wrong = measured.findIndex((value, index) => Math.abs(value - job.targets[index]!) > job.within);
    const unit = job.kind === "speed" ? "m/s" : "kPa";
    const ok = wrong < 0;
    const message = ok
      ? `Just right: ${measured.map((value) => `${value.toFixed(1)} ${unit}`).join(" and ")}.`
      : `Piece ${wrong + 1} gives ${measured[wrong]!.toFixed(1)} ${unit}, not ${job.targets[wrong]} ${unit}: use a ${measured[wrong]! > job.targets[wrong]! ? "wider" : "narrower"} one.`;
    return { ok, speeds, drops, flow: job.flow, message };
  }
  const resistances = pieces.map((mm) => calculatePoiseuilleResistance(mm / 1000, job.pieceMetres, OIL.viscosity));
  const total = resistances.reduce((sum, r) => sum + r, 0);
  const flows = job.kind === "series" ? resistances.map(() => PUMP_PRESSURE / total) : resistances.map((r) => PUMP_PRESSURE / r);
  const flowM3 = job.kind === "series" ? PUMP_PRESSURE / total : flows.reduce((sum, q) => sum + q, 0);
  const speeds = pieces.map((mm, index) => calculateSpeedFromFlow(flows[index]!, mm / 1000));
  const smooth = pieces.every((mm, index) => isLaminar(calculateReynoldsNumber(OIL.density, speeds[index]!, mm / 1000, OIL.viscosity)));
  const flow = flowM3 * 1000;
  const ok = smooth && Math.abs(flow - job.targetFlow) <= job.within * job.targetFlow;
  const message = ok
    ? `${flow.toFixed(2)} litres a second arrive: exactly the order.`
    : `${flow.toFixed(2)} litres a second arrive, ${flow > job.targetFlow ? "too much: use narrower pipe" : "too little: use wider pipe"}.`;
  return { ok, speeds, drops: [], flow, message };
}

/** Stage places of the gaps. */
export function gapSpot(level: PipeLevel, index: number): { x: number; y: number } {
  if (level.job.kind === "parallel") return { x: 480, y: 200 + index * 150 };
  return { x: 480 + (index - (level.gaps - 1) / 2) * 190, y: 260 };
}

export interface PipeState {
  /** Rack index fitted in each gap, or −1 while it is empty. */
  readonly pieces: readonly number[];
  readonly selected: number;
  readonly tries: number;
  readonly result: PipeResult | null;
  readonly time: number;
  /** Seconds since the valve opened. */
  readonly flowing: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const createPipes = (level: number): PipeState => ({ pieces: Array.from({ length: pipeLevelOf(level).gaps }, () => -1), selected: 0, tries: 0, result: null, time: 0, flowing: 0, events: [] });

export function stepPipes(state: PipeState, input: ArcadeInput, dt: number, level: number): PipeState {
  const entry = pipeLevelOf(level);
  const time = state.time + dt;
  const flowing = state.result ? state.flowing + dt : 0;
  if (state.result?.ok || state.tries >= TRIES) return { ...state, time, flowing };
  let { pieces, selected, tries, result, events } = state;
  const fit = (index: number) => {
    pieces = pieces.map((piece, i) => (i === index ? (piece + 1) % entry.rack.length : piece));
    result = null;
    events = addSound(events, "tap");
  };
  if (input.pressed.has("next")) selected = (selected + 1) % entry.gaps;
  if (input.pressed.has("fit")) fit(selected);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const hit = pieces.findIndex((_, i) => Math.abs(pointer.x - gapSpot(entry, i).x) < 90 && Math.abs(pointer.y - gapSpot(entry, i).y) < 70);
    if (hit >= 0) {
      selected = hit;
      fit(hit);
    }
  }
  let opened = false;
  if (input.pressed.has("open") && pieces.every((piece) => piece >= 0)) {
    opened = true;
    tries += 1;
    result = runPipes(entry, pieces.map((piece) => entry.rack[piece]!));
    events = addSound(events, result.ok ? "win" : "splash");
  }
  return { pieces, selected, tries, result, time, flowing: opened ? 0 : flowing, events };
}

function verdict(state: PipeState, level: number) {
  if (state.result?.ok) return { status: "won" as const, message: state.result.message };
  if (state.tries >= TRIES) return { status: "lost" as const, message: `The valve is shut for today. ${state.result?.message ?? ""}`.trim() };
  if (state.result) return { status: "playing" as const, message: state.result.message };
  return { status: "playing" as const, message: state.pieces.some((piece) => piece < 0) ? "Fill every gap with a pipe piece." : pipeLevelOf(level).goal };
}

const widths = (state: PipeState, level: PipeLevel) => state.pieces.map((piece) => (piece < 0 ? "empty" : `${level.rack[piece]} mm`));

export const pipePuzzle: ArcadeRules<PipeState> = {
  id: "pipe-puzzle",
  title: "Pipe Puzzle",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a gap to fit the next pipe piece from the rack, until each gap has the width you want. Then press Open valve. Keys: N picks a gap, F fits the next piece, Space opens the valve.",
  levels: PIPE_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "next", label: "Next gap", keys: ["n", "N", "ArrowRight"] },
    { id: "fit", label: "Fit a piece", keys: ["f", "F", "ArrowUp"] },
    { id: "open", label: "Open valve", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPipes,
  step: stepPipes,
  verdict,
  stars: (state) => (state.tries <= 1 ? 3 : state.tries <= 2 ? 2 : 1),
  hud: (state) => ({ lives: TRIES - state.tries, maxLives: TRIES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = pipeLevelOf(level);
    return `${entry.goal} Gaps: ${widths(state, entry).join(", ")}. Gap ${state.selected + 1} is picked. ${TRIES - state.tries} tries left.`;
  },
  science: {
    idea: "The same water must pass every part each second, so it rushes where the pipe is narrow, and faster water presses less on the walls. Thick oil rubs against itself and the pipe: a pipe twice as wide carries sixteen times as much.",
    formula: "Q = A v.  P₁ − P₂ = ½ρ(v₂² − v₁²).  Q = πr⁴ΔP / (8μL).",
    explain: (state, level) => {
      const entry = pipeLevelOf(level);
      const fitted = widths(state, entry).map((width, index) => ({
        label: `Gap ${index + 1}`,
        value: state.result ? `${width}: ${state.result.speeds[index]!.toFixed(1)} m/s${state.result.drops.length ? `, ${state.result.drops[index]!.toFixed(1)} kPa drop` : ""}` : width,
      }));
      return state.result ? [...fitted, { label: "Flow", value: `${state.result.flow.toFixed(2)} L/s` }] : fitted;
    },
    assumptions: "Steady flow of liquids that do not compress. Bernoulli ignores friction in the short water pieces. The oil (0.1 Pa·s, 900 kg/m³) is in smooth laminar flow, pushed by a steady 50 kPa; joints, bends and the pipe's ends are ignored.",
  },
};
