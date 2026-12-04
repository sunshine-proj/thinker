import { describe, expect, it, vi } from "vitest";
import { loadAssets } from "../../src/game-engine/play3d/assets";
import { FIELD_OF_VIEW, MAX_PITCH, MAX_ZOOM, MIN_ZOOM, NO_ORBIT, approachPose, cameraShot, placeSound, turnOrbit, type CameraPose } from "../../src/game-engine/play3d/camera";
import { classifyGesture } from "../../src/game-engine/play3d/gestures";
import { createModel3D, initialParameters3D } from "../../src/game-engine/play3d/model";
import { QUALITY, createAutoQuality } from "../../src/game-engine/play3d/quality";
import { MAX_REPLAY_FRAMES, createReplayRecorder } from "../../src/game-engine/play3d/replay";
import { DEFAULT_PLAY3D_SETTINGS, readPlay3DSettings, vibrate, writePlay3DSettings } from "../../src/game-engine/play3d/settings";
import { miniGolf } from "../../src/features/games3d/mini-golf/game";
import { summarizeArcadeGame } from "../../src/game-engine/progression/arcadeProgress";
import { REPLACED_GAMES } from "../../src/game-engine/progression/mergedGames";
import { upgradeResult } from "../../src/game-engine/progression/migration";
import { findArcadeGame } from "../../src/data/games/arcadeCatalog";
import { isStickerEarned } from "../../src/game-engine/progression/arcadeProgress";
import { SimulationEngine, type SimulationScheduler } from "../../src/simulation/engine";
import { downloadFiles, isReadyOffline, missingFiles, type OfflineEnvironment } from "../../src/services/pwa/offlineGames";
import type { GameResult } from "../../src/types/progress";

describe("fixed-step loop", () => {
  function manualClock() {
    let now = 0;
    let callback: FrameRequestCallback | null = null;
    const scheduler: SimulationScheduler = { now: () => now, requestFrame: (next) => ((callback = next), 1), cancelFrame: () => (callback = null) };
    return { scheduler, advance: (ms: number) => ((now += ms), callback?.(now)) };
  }

  it("reports how far the clock is into the next step, for interpolation", () => {
    const clock = manualClock();
    const engine = new SimulationEngine<number, null>({ createInitialState: () => 0, step: (s) => s + 1 }, null, { fixedTimeStepSeconds: 0.01, scheduler: clock.scheduler });
    expect(engine.getInterpolationAlpha()).toBe(1);
    engine.start();
    clock.advance(25);
    expect(engine.getSnapshot().state).toBe(2);
    expect(engine.getInterpolationAlpha()).toBeCloseTo(0.5, 6);
    engine.pause();
    expect(engine.getInterpolationAlpha()).toBe(1);
    engine.dispose();
  });

  it("keeps the previous state beside the current one and delivers each press and gesture once", () => {
    const model = createModel3D(miniGolf);
    let parameters = initialParameters3D(0);
    const first = model.createInitialState(parameters);
    parameters = { ...parameters, presses: { right: 1 } };
    const second = model.step(first, parameters, 1 / 60);
    expect(second.previous).toBe(first.current);
    expect(second.current.angle).toBeGreaterThan(first.current.angle);
    expect(model.step(second, parameters, 1 / 60).current.angle).toBe(second.current.angle);
  });
});

describe("gestures", () => {
  const line = (distance: number, ms: number) => Array.from({ length: 11 }, (_, i) => ({ x: (distance * i) / 10, y: 0, time: (ms * i) / 10 }));
  it("tells taps, holds, swipes and drags apart", () => {
    expect(classifyGesture([])).toBeNull();
    expect(classifyGesture(line(3, 100))?.kind).toBe("tap");
    expect(classifyGesture(line(3, 900))).toMatchObject({ kind: "hold", seconds: 0.9 });
    expect(classifyGesture(line(300, 200))).toMatchObject({ kind: "swipe", dx: 1, dy: 0, speed: 1500 });
    expect(classifyGesture(line(100, 1000))).toMatchObject({ kind: "drag", dx: 100 });
  });
});

describe("camera", () => {
  const focus = { target: { x: 2, y: 3, height: 0.1 }, heading: 0, moving: false };
  const framing = { center: { x: 4.8, y: 2.9, height: 0 }, radius: 3.4 };
  const distance = (pose: CameraPose) => Math.hypot(pose.position.x - pose.target.x, pose.position.y - pose.target.y, pose.position.z - pose.target.z);

  it("aims from behind and above, maps plan y to world z, and backs off on tall screens", () => {
    const pose = cameraShot("aim", focus, framing, NO_ORBIT, 16 / 9);
    expect(pose.position.x).toBeLessThan(2);
    expect(pose.position.y).toBeGreaterThan(1);
    expect(pose.target.z).toBeCloseTo(3, 9);
    expect(distance(cameraShot("aim", focus, framing, NO_ORBIT, 0.5))).toBeGreaterThan(distance(pose));
  });

  it("fits the whole course in the overview", () => {
    for (const aspect of [16 / 9, 0.6]) {
      const pose = cameraShot("overview", focus, framing, NO_ORBIT, aspect);
      expect(pose.target).toEqual({ x: 4.8, y: 0, z: 2.9 });
      expect(distance(pose)).toBeGreaterThan(framing.radius / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * 0.9);
    }
  });

  it("limits what the player can turn and zoom", () => {
    expect(turnOrbit(NO_ORBIT, 0, 99, 99)).toEqual({ yaw: 0, pitch: MAX_PITCH, zoom: MAX_ZOOM });
    expect(turnOrbit(NO_ORBIT, 1, 0, 0.001).zoom).toBe(MIN_ZOOM);
  });

  it("moves smoothly, or cuts straight there when motion is reduced", () => {
    const from = cameraShot("overview", focus, framing, NO_ORBIT, 1.7);
    const to = cameraShot("follow", focus, framing, NO_ORBIT, 1.7);
    expect(approachPose(from, to, 0.016, true)).toBe(to);
    const part = approachPose(from, to, 0.1, false);
    expect(Math.abs(part.position.y - from.position.y)).toBeGreaterThan(0);
    expect(Math.abs(part.position.y - to.position.y)).toBeGreaterThan(0);
    // The replay and celebration shots move only with time, which is frozen under reduced motion.
    expect(cameraShot("celebrate", focus, framing, NO_ORBIT, 1.7, 0)).toEqual(cameraShot("celebrate", focus, framing, NO_ORBIT, 1.7, 0));
    expect(cameraShot("replay", focus, framing, NO_ORBIT, 1.7, 2).position).not.toEqual(cameraShot("replay", focus, framing, NO_ORBIT, 1.7, 0).position);
  });

  it("places sounds left or right and quieter when far away", () => {
    const pose = { position: { x: 0, y: 2, z: 5 }, target: { x: 0, y: 0, z: 0 } };
    expect(placeSound(pose, { x: 3, y: 0 }).pan).toBeGreaterThan(0.2);
    expect(placeSound(pose, { x: -3, y: 0 }).pan).toBeLessThan(-0.2);
    expect(placeSound(pose, { x: 0, y: -20 }).gain).toBeLessThan(placeSound(pose, { x: 0, y: 3 }).gain);
  });
});

describe("quality levels", () => {
  it("steps down while frames stay slow, and never back up", () => {
    const quality = createAutoQuality({ hardwareConcurrency: 8, deviceMemory: 8 });
    expect(quality.level).toBe("high");
    let now = 0;
    const run = (ms: number, frames: number) => {
      for (let i = 0; i < frames; i += 1) quality.frame((now += ms));
    };
    run(16, 200);
    expect(quality.level).toBe("high");
    run(40, 80);
    expect(quality.level).toBe("medium");
    run(40, 80);
    expect(quality.level).toBe("low");
    run(10, 400);
    expect(quality.level).toBe("low");
    expect(createAutoQuality({ hardwareConcurrency: 2 }).level).toBe("low");
    expect(QUALITY.low.shadowMap).toBe(0);
    expect(QUALITY.low.particles).toBeLessThan(QUALITY.high.particles);
  });
});

describe("replay, settings and files", () => {
  it("replays the latest shot only", () => {
    const recorder = createReplayRecorder<string>();
    expect(recorder.at(0)).toBeNull();
    recorder.record("old", 1, 0);
    recorder.record("a", 2, 1);
    recorder.record("b", 2, 2);
    recorder.record("b-again", 2, 2);
    expect(recorder.seconds).toBe(1);
    expect(recorder.at(0.5)).toBe("a");
    expect(recorder.at(9)).toBe("b");
    for (let i = 0; i < MAX_REPLAY_FRAMES + 10; i += 1) recorder.record("x", 2, 3 + i);
    expect(recorder.at(0)).toBe("x");
    recorder.clear();
    expect(recorder.seconds).toBe(0);
  });

  it("remembers settings, ignores damaged ones and vibrates only when allowed", () => {
    localStorage.setItem("physics-playground.play3d", "{oops");
    expect(readPlay3DSettings()).toEqual(DEFAULT_PLAY3D_SETTINGS);
    writePlay3DSettings({ ...DEFAULT_PLAY3D_SETTINGS, quality: "low", calmMotion: true, cosmetics: { "mini-golf": "gold" } });
    expect(readPlay3DSettings()).toMatchObject({ quality: "low", calmMotion: true, cosmetics: { "mini-golf": "gold" } });
    localStorage.clear();
    const buzz = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: buzz });
    expect(vibrate(20, { vibration: false })).toBe(false);
    expect(vibrate(20, { vibration: true })).toBe(true);
    expect(buzz).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(navigator, "vibrate");
  });

  it("downloads a game's files with progress, only from the asset folder", async () => {
    const files = [{ path: "/game-assets/x/a.glb", bytes: 300, kind: "model" as const }, { path: "/game-assets/x/b.webp", bytes: 100, kind: "texture" as const }];
    const progress: number[] = [];
    const loaded = await loadAssets(files, (f) => progress.push(f), async () => new Response(new ArrayBuffer(4)));
    expect(loaded.size).toBe(2);
    expect(progress.at(-1)).toBe(1);
    await expect(loadAssets(files, () => undefined, async () => new Response(null, { status: 404 }))).rejects.toThrow(/404/);
    await expect(loadAssets([{ path: "/elsewhere.glb", bytes: 1, kind: "model" }], () => undefined)).rejects.toThrow(RangeError);
  });

  it("knows which games work offline and fetches what is missing", async () => {
    const stored = new Set<string>(["/game-assets/x/a.glb"]);
    const environment: OfflineEnvironment = {
      installed: true,
      caches: {
        match: async (path) => (stored.has(String(path)) ? new Response() : undefined),
        open: async () => ({ add: async (path: RequestInfo | URL) => void stored.add(String(path)) }) as Cache,
      },
    };
    const files = ["a.glb", "b.webp"].map((name) => ({ path: `/game-assets/x/${name}`, bytes: 1, kind: "model" as const }));
    expect(await missingFiles(files, environment)).toHaveLength(1);
    expect(await isReadyOffline(files, environment)).toBe(false);
    const steps: string[] = [];
    await downloadFiles(files, environment, (done, total) => steps.push(`${done}/${total}`));
    expect(steps).toEqual(["0/1", "1/1"]);
    expect(await isReadyOffline(files, environment)).toBe(true);
    expect(await isReadyOffline([], { installed: false, caches: null })).toBe(false);
    await expect(downloadFiles(files, { installed: true, caches: null })).rejects.toThrow(/offline/);
  });
});

describe("progress from Mini Golf Planet", () => {
  const result = (gameId: string, stars = 3): GameResult => ({ gameId, score: stars * 100, difficulty: "Beginner", completionStatus: "completed", completedAt: "2026-11-01T00:00:00.000Z", stars, maxStars: 3 });

  it("reads old level and game results as Mini Golf results", () => {
    expect(REPLACED_GAMES["mini-golf-planet"]).toBe("mini-golf");
    expect(upgradeResult(result("mini-golf-planet@7")).gameId).toBe("mini-golf@7");
    expect(upgradeResult(result("mini-golf-planet")).gameId).toBe("mini-golf");
    const other = result("pulley-pals@2");
    expect(upgradeResult(other)).toBe(other);
  });

  it("keeps every sticker a player had already earned", () => {
    const old = Array.from({ length: 10 }, (_, i) => upgradeResult(result(`mini-golf-planet@${i + 1}`)));
    const progress = summarizeArcadeGame(old, "mini-golf", 18);
    expect(progress.levelsWon).toBe(10);
    expect(progress.unlocked[10]).toBe(true);
    const earned = findArcadeGame("mini-golf")!.stickers.filter((sticker) => isStickerEarned(sticker.rule, progress)).map((sticker) => sticker.id);
    expect(earned).toEqual(["first-putt", "bank-shot-pro", "course-champion", "under-par"]);
  });
});
