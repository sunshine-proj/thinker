import { afterEach, describe, expect, it } from "vitest";
import { drawBackdrop, drawParticles } from "../../src/game-engine/arcade/art/backdrop";
import { LOW_DETAIL_PARTICLES, artDetail, setArtDetail } from "../../src/game-engine/arcade/art/detail";
import { FRAME_MONITOR_DEFAULTS, createFrameMonitor, initialDetail } from "../../src/game-engine/arcade/frameMonitor";
import type { Particle } from "../../src/game-engine/arcade/art/motion";
import { recordingContext } from "../helpers/recordingCanvas";

/** Feeds `count` frames `interval` ms apart and returns the final level. */
function run(monitor: ReturnType<typeof createFrameMonitor>, interval: number, count: number, from = 0) {
  let time = from;
  for (let i = 0; i < count; i += 1) {
    time += interval;
    monitor.frame(time);
  }
  return { level: monitor.level, time };
}

describe("automatic detail level", () => {
  afterEach(() => setArtDetail("full"));
  const enough = FRAME_MONITOR_DEFAULTS.warmupFrames + FRAME_MONITOR_DEFAULTS.windowFrames + 2;

  it("stays at full detail at 60 and 50 frames per second", () => {
    expect(run(createFrameMonitor(), 1000 / 60, enough * 3).level).toBe("full");
    expect(run(createFrameMonitor(), 1000 / 50, enough * 3).level).toBe("full");
  });

  it("drops to low detail when the median frame is slower than 45 fps, and never goes back", () => {
    const monitor = createFrameMonitor();
    const slow = run(monitor, 1000 / 30, enough);
    expect(slow.level).toBe("low");
    run(monitor, 1000 / 60, enough * 3, slow.time);
    expect(monitor.level).toBe("low");
  });

  it("ignores the warm-up, a few slow frames, pauses and the slow redraws of reduced motion", () => {
    const monitor = createFrameMonitor();
    // A janky start, then smooth play.
    const start = run(monitor, 80, FRAME_MONITOR_DEFAULTS.warmupFrames);
    let time = start.time;
    for (let i = 0; i < FRAME_MONITOR_DEFAULTS.windowFrames * 2; i += 1) {
      time += i % 10 === 0 ? 60 : 1000 / 60;
      monitor.frame(time);
    }
    expect(monitor.level).toBe("full");
    // Gaps longer than 250 ms (a pause, or a redraw every 0.2 s … plus a little) are not counted as frames.
    expect(run(createFrameMonitor(), 400, enough * 2).level).toBe("full");
    // Clocks that go backwards are ignored.
    const odd = createFrameMonitor();
    odd.frame(1000);
    odd.frame(500);
    expect(odd.level).toBe("full");
  });

  it("starts low on very small devices", () => {
    expect(initialDetail({ hardwareConcurrency: 2 })).toBe("low");
    expect(initialDetail({ hardwareConcurrency: 8, deviceMemory: 1 })).toBe("low");
    expect(initialDetail({ hardwareConcurrency: 8, deviceMemory: 4 })).toBe("full");
    expect(initialDetail({})).toBe("full");
    expect(createFrameMonitor("low").frame(16)).toBe("low");
  });

  it("low detail draws much less decoration but keeps the scene", () => {
    for (const theme of ["day", "night", "space", "underwater"] as const) {
      const full = recordingContext();
      drawBackdrop(full.context, theme, { width: 960, height: 540, horizon: 400, time: 3, reducedMotion: false });
      setArtDetail("low");
      expect(artDetail()).toBe("low");
      const low = recordingContext();
      drawBackdrop(low.context, theme, { width: 960, height: 540, horizon: 400, time: 3, reducedMotion: false });
      setArtDetail("full");
      expect(low.log.length, theme).toBeLessThan(full.log.length * 0.6);
      // The sky is still painted first.
      expect(low.log.some((line) => line.startsWith("fillRect(0,0,960"))).toBe(true);
    }
  });

  it("draws at most a couple of dozen particles in low detail", () => {
    const particles: Particle[] = Array.from({ length: 80 }, (_, i) => ({ x: i, y: i, vx: 10, vy: 0, age: 0, life: 1, size: 4, colour: "#fff", shape: "star" }) as Particle);
    setArtDetail("low");
    const low = recordingContext();
    drawParticles(low.context, particles);
    expect(low.log.filter((line) => line.startsWith("fillRect")).length).toBe(LOW_DETAIL_PARTICLES);
    setArtDetail("full");
    const full = recordingContext();
    drawParticles(full.context, particles);
    expect(full.log.filter((line) => line.startsWith("fill(")).length).toBe(80);
  });
});
