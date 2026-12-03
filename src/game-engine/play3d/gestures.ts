/**
 * Pointer gestures (ROADMAP task 224), as pure functions of screen samples. Drags are used live (the pointer's
 * ground position); taps, swipes and holds are recognised when the press ends.
 */
export interface PointerSample {
  /** CSS pixels. */
  readonly x: number;
  readonly y: number;
  /** Milliseconds. */
  readonly time: number;
}

export type Gesture =
  | { readonly kind: "tap"; readonly x: number; readonly y: number }
  | { readonly kind: "hold"; readonly x: number; readonly y: number; readonly seconds: number }
  /** A quick flick: direction as a unit vector (screen, y downwards) and speed in px/s. */
  | { readonly kind: "swipe"; readonly dx: number; readonly dy: number; readonly speed: number }
  | { readonly kind: "drag"; readonly dx: number; readonly dy: number };

export const TAP_SLOP_PX = 10;
export const TAP_MAX_MS = 300;
export const SWIPE_MIN_SPEED = 600;
/** Only the end of a press decides whether it was a flick. */
const SWIPE_WINDOW_MS = 100;

export function classifyGesture(samples: readonly PointerSample[]): Gesture | null {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return null;
  const duration = last.time - first.time;
  const travelled = Math.max(...samples.map((sample) => Math.hypot(sample.x - first.x, sample.y - first.y)));
  if (travelled <= TAP_SLOP_PX) {
    return duration <= TAP_MAX_MS ? { kind: "tap", x: first.x, y: first.y } : { kind: "hold", x: first.x, y: first.y, seconds: duration / 1000 };
  }
  const from = [...samples].reverse().find((sample) => last.time - sample.time >= SWIPE_WINDOW_MS) ?? first;
  const seconds = (last.time - from.time) / 1000;
  const distance = Math.hypot(last.x - from.x, last.y - from.y);
  if (seconds > 0 && distance / seconds >= SWIPE_MIN_SPEED) {
    return { kind: "swipe", dx: (last.x - from.x) / distance, dy: (last.y - from.y) / distance, speed: distance / seconds };
  }
  return { kind: "drag", dx: last.x - first.x, dy: last.y - first.y };
}
