import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../arcade/arcadeTypes";

/**
 * Dragging on the flat stage to change a value (PRD §5.2: direct manipulation, no typed numbers or sliders). The drag
 * counts from where it began, and its first clear movement picks the axis, so changing one thing never nudges another.
 * A value spanning a wide range grows by equal factors for equal distances (`dragged`).
 */
const CLEAR = 8;

export interface StageGrip<Value> {
  readonly x: number;
  readonly y: number;
  /** The value when the drag began. */
  readonly value: Value;
  readonly axis: "x" | "y" | null;
}

export function stageDrag<Value>(
  grip: StageGrip<Value> | null,
  value: Value,
  input: ArcadeInput,
): { readonly grip: StageGrip<Value> | null; /** Pixels moved along the axis, right or up positive. */ readonly pixels: number; readonly axis: "x" | "y" | null; readonly from: Value } {
  const pointer = input.pointer;
  let next = input.pressed.has(POINTER_DOWN) && pointer ? { x: pointer.x, y: pointer.y, value, axis: null as "x" | "y" | null } : grip;
  let pixels = 0;
  if (next && pointer) {
    const across = pointer.x - next.x;
    const up = next.y - pointer.y;
    if (next.axis === null && Math.hypot(across, up) > CLEAR) next = { ...next, axis: Math.abs(across) >= Math.abs(up) ? "x" : "y" };
    pixels = next.axis === "x" ? across : next.axis === "y" ? up : 0;
  }
  const axis = next?.axis ?? null;
  const from = next ? next.value : value;
  return { grip: input.pressed.has(POINTER_UP) || !pointer?.down ? null : next, pixels, axis, from };
}

/** `from`, scaled by an equal factor for every pixel dragged. */
export const dragged = (from: number, pixels: number, perPixel = 0.006): number => from * Math.exp(pixels * perPixel);
