import { assertNonNegative, assertPositive } from "../core";
import { solveSeriesParallelCircuit } from "./circuit";

/**
 * A board of sockets wired as stages in series, the sockets of a stage in parallel, where sockets may be empty or hold
 * a plain wire.
 *
 * Inputs: the source voltage (V) and, for each socket, its resistance (Ω): a positive number for a resistor or lamp,
 * 0 for a wire, null for an empty socket. Outputs: the state of the board, the current from the source (A) and the
 * voltage, current and power of every socket, in order.
 *
 * - A stage with every socket empty breaks the loop: the board is "open" and nothing flows.
 * - A wire in a stage takes all of that stage's current: the stage has no voltage and its other parts get nothing.
 * - If every stage has a wire, the source is shorted: the board is "short". The ideal source and wires would give an
 *   unlimited current, so no current is reported.
 *
 * The rest is solved by `solveSeriesParallelCircuit`, with its assumptions: ideal source, ideal wires, ohmic parts
 * whose resistance does not change as they heat. Limitation: where one stage holds two wires, the current is shared
 * between them equally.
 */
export interface SocketCurrent {
  readonly volts: number;
  readonly amps: number;
  readonly watts: number;
}

export interface BoardReading {
  readonly state: "closed" | "open" | "short";
  readonly amps: number;
  readonly sockets: readonly SocketCurrent[];
}

const DEAD: SocketCurrent = Object.freeze({ volts: 0, amps: 0, watts: 0 });

export function solveCircuitBoard(sourceVolts: number, stages: readonly (readonly (number | null)[])[]): BoardReading {
  assertPositive(sourceVolts, "sourceVolts");
  if (stages.length === 0) throw new RangeError("At least one stage is required.");
  for (const ohms of stages.flat()) if (ohms !== null) assertNonNegative(ohms, "resistanceOhms");
  const dead = (state: BoardReading["state"]): BoardReading => ({ state, amps: 0, sockets: stages.flat().map(() => DEAD) });
  if (stages.some((stage) => stage.every((ohms) => ohms === null))) return dead("open");
  const resisting = stages.filter((stage) => !stage.includes(0)).map((stage) => stage.filter((ohms): ohms is number => ohms !== null));
  if (resisting.length === 0) return dead("short");
  const solved = solveSeriesParallelCircuit(sourceVolts, resisting);
  const amps = solved.totalCurrentAmperes;
  let next = 0;
  const sockets = stages.flatMap((stage) => {
    const wires = stage.filter((ohms) => ohms === 0).length;
    if (wires > 0) return stage.map((ohms) => (ohms === 0 ? { volts: 0, amps: amps / wires, watts: 0 } : DEAD));
    return stage.map((ohms) => {
      if (ohms === null) return DEAD;
      const reading = solved.resistors[next++]!;
      return { volts: reading.voltageVolts, amps: reading.currentAmperes, watts: reading.powerWatts };
    });
  });
  return { state: "closed", amps, sockets };
}
