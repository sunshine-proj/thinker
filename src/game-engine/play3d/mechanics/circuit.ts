import { solveCircuitBoard, type BoardReading } from "../../../physics/electromagnetism/circuitBoard";
import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { BUILD_ACTIONS, stepBuild, type Build, type BuildEvent, type BuildSpec, type Part } from "./build";

/**
 * Circuit: a board of sockets wired as stages in series, the sockets of a stage side by side in parallel. Parts are
 * placed with the build mechanic; `src/physics/electromagnetism/circuitBoard.ts` says what flows.
 */
export interface Component extends Part {
  readonly kind: "resistor" | "lamp" | "wire";
  /** Ω; ignored for a wire. */
  readonly ohms: number;
  /** A lamp's power at full brightness, W. */
  readonly ratedWatts?: number;
}

export interface CircuitSpec {
  readonly sourceVolts: number;
  /** Sockets side by side in each stage, from the battery's + side. */
  readonly stages: readonly number[];
  readonly parts: readonly Component[];
  /** Distance between stages and between sockets of a stage, m. */
  readonly spacing: number;
}

/** A lamp given this much more than its rated power burns out. */
export const LAMP_LIMIT = 1.5;

export const CIRCUIT_ACTIONS: readonly ArcadeAction[] = Object.freeze(BUILD_ACTIONS.map((action) => (action.id === "test" ? { ...action, label: "Switch on!" } : action)));

/** Socket positions: stages run along x, the sockets of a stage are spread along y, centred on 0. */
export function socketPoints(spec: CircuitSpec): PlanPoint[] {
  return spec.stages.flatMap((sockets, stage) =>
    Array.from({ length: sockets }, (_, i) => ({ x: (stage - (spec.stages.length - 1) / 2) * spec.spacing, y: (i - (sockets - 1) / 2) * spec.spacing })),
  );
}

export const circuitBuild = (spec: CircuitSpec): BuildSpec => ({ slots: socketPoints(spec), parts: spec.parts, reach: spec.spacing * 0.45 });

export interface SocketReading {
  readonly volts: number;
  readonly amps: number;
  readonly watts: number;
  /** A lamp's power as a share of its rating; 0 for other parts. */
  readonly brightness: number;
  readonly burnt: boolean;
}

export interface CircuitReading {
  readonly state: BoardReading["state"];
  readonly amps: number;
  readonly sockets: readonly SocketReading[];
}

export function readCircuit(spec: CircuitSpec, placed: readonly (string | null)[]): CircuitReading {
  const component = (index: number) => spec.parts.find((part) => part.id === placed[index]);
  let socket = 0;
  const board = spec.stages.map((count) =>
    Array.from({ length: count }, () => {
      const part = component(socket++);
      return part ? (part.kind === "wire" ? 0 : part.ohms) : null;
    }),
  );
  const solved = solveCircuitBoard(spec.sourceVolts, board);
  const sockets = solved.sockets.map((reading, index) => {
    const part = component(index);
    const brightness = part?.kind === "lamp" && part.ratedWatts ? reading.watts / part.ratedWatts : 0;
    return { ...reading, brightness, burnt: brightness > LAMP_LIMIT };
  });
  return { state: solved.state, amps: solved.amps, sockets };
}

export const stepCircuit = (spec: CircuitSpec, build: Build, input: Input3D, locked?: ReadonlySet<number>): { readonly build: Build; readonly event: BuildEvent | null } =>
  stepBuild(circuitBuild(spec), build, input, locked);
