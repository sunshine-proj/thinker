import { createFrameMonitor, initialDetail, type FrameMonitor } from "../arcade/frameMonitor";

/**
 * Graphics quality for 3D games (ROADMAP task 228). "Auto" starts from a guess about the device and steps down one
 * level each time real frames come too slowly (below about 45 fps); it never steps back up, so the picture does not
 * flicker. The player can also fix a level.
 */
export type QualityLevel = "high" | "medium" | "low";
export type QualityChoice = "auto" | QualityLevel;

export interface QualitySettings {
  /** Largest canvas pixels per CSS pixel. */
  readonly pixelRatio: number;
  /** Shadow map size; 0 draws a simple contact shadow instead. */
  readonly shadowMap: number;
  readonly particles: number;
  readonly decorations: boolean;
  readonly antialias: boolean;
}

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = Object.freeze({
  high: { pixelRatio: 2, shadowMap: 1024, particles: 160, decorations: true, antialias: true },
  medium: { pixelRatio: 1.5, shadowMap: 512, particles: 70, decorations: true, antialias: true },
  low: { pixelRatio: 1, shadowMap: 0, particles: 24, decorations: false, antialias: false },
});

const below: Readonly<Record<QualityLevel, QualityLevel>> = { high: "medium", medium: "low", low: "low" };

export function createAutoQuality(device: { readonly hardwareConcurrency?: number; readonly deviceMemory?: number }) {
  let level: QualityLevel = initialDetail(device) === "low" ? "low" : "high";
  let monitor: FrameMonitor = createFrameMonitor();
  return {
    get level() {
      return level;
    },
    /** Records a drawn frame (`performance.now()`, ms) and returns the level to use. */
    frame(timeMs: number): QualityLevel {
      if (level !== "low" && monitor.frame(timeMs) === "low") {
        level = below[level];
        monitor = createFrameMonitor();
      }
      return level;
    },
  };
}
