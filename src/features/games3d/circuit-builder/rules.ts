import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { createBuild, type Build } from "../../../game-engine/play3d/mechanics/build";
import { CIRCUIT_ACTIONS, readCircuit, stepCircuit, type CircuitReading, type CircuitSpec, type Component } from "../../../game-engine/play3d/mechanics/circuit";
import { stageToPlan } from "../../../game-engine/play3d/stageRules";
import { calculateResistance } from "../../../physics/electromagnetism";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Circuit Builder (ROADMAP task 284): tap resistors and wires into a board and close the switch. Stages are in series,
 * the sockets of a stage in parallel. The first three boards are the rounds of the game this replaces.
 */
export interface Board {
  readonly title: string;
  readonly goal: string;
  readonly volts: number;
  /** Sockets side by side in each stage. */
  readonly stages: readonly number[];
  /** The resistors in the box, Ω; each can be used once. */
  readonly box: readonly number[];
  readonly targetOhms: number;
  /** Most power each resistor can turn into heat, W. */
  readonly ratingWatts: number;
  readonly tolerance: number;
}

const board = (title: string, goal: string, volts: number, stages: readonly number[], box: readonly number[], targetOhms: number, ratingWatts: number, tolerance = 0.01): Board => ({ title, goal, volts, stages, box, targetOhms, ratingWatts, tolerance });

export const BOARDS: readonly Board[] = Object.freeze([
  board("A single loop", "Make the 9 V battery drive exactly 30 mA.", 9, [1, 1, 1], [100, 100, 100, 200, 470], 300, 0.25, 0.02),
  board("A parallel branch", "Build 75 Ω on the 12 V supply. No single resistor has that value.", 12, [2, 2], [100, 200, 300, 600], 75, 2),
  board("Share the load", "Build 100 Ω on 12 V, but each resistor stands only 0.5 W.", 12, [2, 2], [100, 100, 100, 100, 200, 200, 300], 100, 0.5),
  board("Gentle current", "Draw exactly 40 mA from 12 V without a 300 Ω resistor.", 12, [2, 2], [100, 200, 600, 600], 300, 1),
  board("Half again", "Build 150 Ω on 9 V.", 9, [2, 2], [100, 100, 100, 300], 150, 0.5),
  board("Fine tuning", "Build 250 Ω on 12 V.", 12, [2, 2], [100, 100, 200, 300, 600], 250, 0.5),
  board("Three stages", "Build 300 Ω on 24 V. One 300 Ω resistor would burn!", 24, [2, 2, 2], [200, 200, 200, 200, 200, 200, 300], 300, 0.5),
  board("Unequal shares", "Build 220 Ω on 18 V, each resistor below 1 W.", 18, [2, 2], [100, 240, 240, 300, 600], 220, 1),
  board("Cool running", "Draw 60 mA from 12 V with resistors that stand only 0.25 W.", 12, [2, 2], [100, 200, 200, 200, 200, 400], 200, 0.25),
  board("Master electrician", "Draw 90 mA from 36 V. Every resistor stands 0.5 W.", 36, [2, 2, 2, 2], [200, 200, 200, 200, 200, 200, 200, 200, 400, 100], 400, 0.5),
]);

export const ATTEMPTS = 3;
export const SPACING = 3;
const COLOURS: Readonly<Record<number, string>> = { 100: "#e8590c", 200: "#2f9e44", 240: "#0c8599", 300: "#1971c2", 400: "#7048e8", 470: "#ae3ec9", 600: "#c2255c" };

export const boardOf = (level: number): Board => BOARDS[Math.min(BOARDS.length - 1, Math.max(0, level))] as Board;

export function specOf(level: number): CircuitSpec {
  const { volts, stages, box } = boardOf(level);
  const values = [...new Set(box)].sort((a, b) => a - b);
  const parts: Component[] = values.map((ohms) => ({ id: `r${ohms}`, label: `${ohms} Ω`, kind: "resistor", ohms, stock: box.filter((v) => v === ohms).length, colour: COLOURS[ohms] ?? "#495057" }));
  parts.push({ id: "wire", label: "Wire", kind: "wire", ohms: 0, stock: stages.length - 1, colour: "#f2b705" });
  return { sourceVolts: volts, stages, parts, spacing: SPACING };
}

/** The tray under the board, in stage pixels: tap a part to choose it. */
export const TRAY_Y = 435;
export const traySpot = (count: number, index: number) => ({ x: 480 + (index - (count - 1) / 2) * 120, y: TRAY_Y });

export interface Judgement {
  readonly outcome: "success" | "open" | "short" | "overheated" | "off";
  readonly reading: CircuitReading;
  readonly ohms: number;
  /** Sockets whose resistor is beyond its rating. */
  readonly hot: readonly number[];
  readonly message: string;
}

export function judgeBoard(level: number, placed: readonly (string | null)[]): Judgement {
  const goal = boardOf(level);
  const reading = readCircuit(specOf(level), placed);
  if (reading.state === "open") return { outcome: "open", reading, ohms: Infinity, hot: [], message: "The loop is open: every stage needs a resistor or a wire." };
  if (reading.state === "short") return { outcome: "short", reading, ohms: 0, hot: [], message: "Short circuit! With a wire in every stage nothing limits the current." };
  const ohms = calculateResistance(goal.volts, reading.amps);
  const hot = reading.sockets.flatMap((socket, index) => (socket.watts > goal.ratingWatts * (1 + 1e-9) ? [index] : []));
  if (hot.length) return { outcome: "overheated", reading, ohms, hot, message: `Smoke! A resistor takes ${Math.max(...hot.map((i) => reading.sockets[i]!.watts)).toFixed(2)} W, but stands only ${goal.ratingWatts} W. Share the voltage.` };
  if (Math.abs(ohms - goal.targetOhms) / goal.targetOhms > goal.tolerance) return { outcome: "off", reading, ohms, hot, message: `The circuit is ${ohms.toFixed(0)} Ω and draws ${(reading.amps * 1000).toFixed(1)} mA: too ${ohms > goal.targetOhms ? "little" : "much"} current.` };
  return { outcome: "success", reading, ohms, hot, message: `${ohms.toFixed(0)} Ω and ${(reading.amps * 1000).toFixed(1)} mA: exactly right, and nothing overheats.` };
}

export interface BuilderState {
  readonly level: number;
  readonly build: Build;
  readonly tries: number;
  readonly judged: Judgement | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const createBuilder = (level: number): BuilderState => {
  const spec = specOf(level);
  return { level, build: createBuild({ slots: spec.stages.flatMap((n) => Array.from({ length: n }, () => ({ x: 0, y: 0 }))), parts: spec.parts, reach: 0 }), tries: 0, judged: null, events: [] };
};

const finished = (state: BuilderState) => state.judged?.outcome === "success" || state.tries >= ATTEMPTS;

export function stepBuilder(state: BuilderState, input: ArcadeInput, _dt: number, level: number): BuilderState {
  if (finished(state)) return state;
  const spec = specOf(level);
  let { build, judged, tries, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const pointer = input.pointer;
  let pressed = input.pressed;
  if (pressed.has(POINTER_DOWN) && pointer) {
    const tray = spec.parts.findIndex((_, i) => Math.abs(traySpot(spec.parts.length, i).x - pointer.x) < 60 && Math.abs(TRAY_Y - pointer.y) < 40);
    if (tray >= 0) {
      build = { ...build, part: tray };
      pressed = new Set([...pressed].filter((id) => id !== POINTER_DOWN));
      sound("tap");
    }
  }
  const stepped = stepCircuit(spec, build, { pointer: pointer ? { ground: stageToPlan("floor", pointer), down: pointer.down, claimed: true } : null, held: input.held, pressed, gesture: null, guess: null });
  build = stepped.build;
  if (stepped.event === "placed" || stepped.event === "removed") {
    judged = null;
    sound(stepped.event === "placed" ? "pop" : "tap");
  } else if (stepped.event === "refused") sound("bounce");
  else if (stepped.event === "test") {
    const result = judgeBoard(level, build.placed);
    // An unchanged circuit is not tried twice, and an open loop costs nothing.
    if (judged === null) {
      judged = result;
      if (result.outcome !== "open") tries += 1;
      sound(result.outcome === "success" ? "star" : result.outcome === "open" ? "bounce" : "lose");
    }
  }
  return { level, build, judged, tries, events };
}

export function builderVerdict(state: BuilderState, level: number) {
  if (state.judged?.outcome === "success") return { status: "won" as const, message: state.judged.message };
  if (state.tries >= ATTEMPTS) return { status: "lost" as const, message: `Out of tries. ${state.judged?.message ?? ""}` };
  return { status: "playing" as const, message: state.judged?.message ?? boardOf(level).goal };
}

export const circuitBuilder: ArcadeRules<BuilderState> = {
  id: "circuit-builder",
  title: "Circuit Builder",
  worldId: "electromagnetism",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a part in the tray, then tap a socket to put it in or take it out, and switch on. Keys: Left and Right choose a socket, Up and Down a part, Space places, Enter switches on.",
  levels: BOARDS.map(({ title, goal }, index) => ({ id: `board-${index + 1}`, title, goal })),
  actions: CIRCUIT_ACTIONS,
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createBuilder,
  step: stepBuilder,
  verdict: builderVerdict,
  stars: (state) => (state.tries <= 1 ? 3 : state.tries === 2 ? 2 : 1),
  hud: (state) => ({ lives: ATTEMPTS - state.tries, maxLives: ATTEMPTS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const spec = specOf(level);
    let socket = 0;
    const stages = spec.stages.map((count, i) => `Stage ${i + 1}: ${Array.from({ length: count }, () => spec.parts.find((p) => p.id === state.build.placed[socket++])?.label ?? "empty").join(" beside ")}`);
    return `${spec.sourceVolts} volt battery. ${stages.join(". ")}. Selected socket ${state.build.slot + 1}, part ${spec.parts[state.build.part]!.label}. ${state.judged?.message ?? ""}`;
  },
  science: {
    idea: "A battery pushes the same current through every stage of a series chain, so their resistances add. Resistors side by side share one voltage and split the current, so adding a branch lowers the resistance. Each resistor turns electrical power into heat, and spreading the voltage over several parts keeps each cool.",
    formula: "V = I R.  Series: R = R₁ + R₂.  Parallel: 1/R = 1/R₁ + 1/R₂.  Heat: P = V I.",
    explain: (state, level) => {
      const goal = boardOf(level);
      const items = [
        { label: "Target", value: `${goal.targetOhms.toFixed(0)} Ω (${((goal.volts / goal.targetOhms) * 1000).toFixed(0)} mA)` },
        { label: "Each resistor stands", value: `${goal.ratingWatts} W` },
      ];
      const judged = state.judged;
      if (judged && judged.reading.state === "closed") {
        items.push({ label: "Your circuit", value: `${judged.ohms.toFixed(1)} Ω, ${(judged.reading.amps * 1000).toFixed(1)} mA` });
        judged.reading.sockets.forEach((s, i) => s.watts > 0 && items.push({ label: `Socket ${i + 1}`, value: `${s.volts.toFixed(2)} V, ${(s.amps * 1000).toFixed(1)} mA, ${s.watts.toFixed(3)} W` }));
      }
      return items;
    },
    assumptions: "Steady direct current from an ideal battery through ideal wires and ohmic resistors whose values do not change as they heat. Capacitors, coils and switching effects are not modelled.",
  },
};
