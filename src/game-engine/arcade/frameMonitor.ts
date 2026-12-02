/**
 * Automatic detail level for the arcade (ROADMAP task 216). The shell feeds the time of every drawn
 * frame; if the device cannot keep up (the median frame takes longer than `slowFrameMs`, i.e. below
 * about 45 frames per second), it switches to low detail for the rest of the visit: the canvas draws at
 * one pixel per CSS pixel and the art kit leaves out decoration (see `art/detail.ts`). It never switches
 * back, so the picture does not flicker between the two.
 *
 * Gaps longer than `gapMs` (a paused game, a hidden tab, the reduced-motion redraw interval) are not frames
 * the device was struggling with and are ignored.
 */
export type DetailLevel = "full" | "low";

export interface FrameMonitorOptions {
  /** Frames skipped at the start, while the page settles. */
  readonly warmupFrames: number;
  /** Frame intervals in one judgement. */
  readonly windowFrames: number;
  readonly slowFrameMs: number;
  readonly gapMs: number;
}

export const FRAME_MONITOR_DEFAULTS: FrameMonitorOptions = Object.freeze({ warmupFrames: 20, windowFrames: 45, slowFrameMs: 1000 / 45, gapMs: 250 });

export interface FrameMonitor {
  /** Records a drawn frame (a `performance.now()` time, ms) and returns the detail level to use. */
  frame(timeMs: number): DetailLevel;
  readonly level: DetailLevel;
}

export function createFrameMonitor(start: DetailLevel = "full", options: FrameMonitorOptions = FRAME_MONITOR_DEFAULTS): FrameMonitor {
  let level = start;
  let last: number | null = null;
  let seen = 0;
  let intervals: number[] = [];
  return {
    get level() {
      return level;
    },
    frame(timeMs) {
      if (level === "low") return level;
      const previous = last;
      last = timeMs;
      if (previous === null) return level;
      const interval = timeMs - previous;
      if (!(interval > 0) || interval > options.gapMs) return level;
      seen += 1;
      if (seen <= options.warmupFrames) return level;
      intervals.push(interval);
      if (intervals.length >= options.windowFrames) {
        const sorted = [...intervals].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)]!;
        if (median > options.slowFrameMs) level = "low";
        intervals = [];
      }
      return level;
    },
  };
}

/** A first guess before any frame is drawn: very small devices start in low detail. */
export function initialDetail(device: { readonly hardwareConcurrency?: number; readonly deviceMemory?: number }): DetailLevel {
  if ((device.hardwareConcurrency ?? 8) <= 2) return "low";
  if ((device.deviceMemory ?? 8) <= 1) return "low";
  return "full";
}
