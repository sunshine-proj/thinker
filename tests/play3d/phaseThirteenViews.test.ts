import { describe, expect, it } from "vitest";
import { createPull, fieldPoles, magneticPull, stepPull } from "../../src/features/games3d/magnetic-pull/game";
import { COURSES, HEIGHT, WIDTH } from "../../src/features/games3d/magnetic-pull/courses";
import { LAUNCH_CAMERA_HEIGHT, ORBIT_VIEW_HEIGHT, balanceCues, createRocket, rocketBuilder, stepRocket, toPad, addPart, type RocketState } from "../../src/features/games3d/rocket-builder/game";
import { MISSIONS, worldOf } from "../../src/features/games3d/rocket-builder/missions";
import { ARENAS } from "../../src/features/games3d/space-duel/arenas";
import { createDuel, spaceDuel, type DuelState } from "../../src/features/games3d/space-duel/game";
import { FIELD_OF_VIEW, NO_ORBIT, cameraShot, type CameraPose, type Point3 } from "../../src/game-engine/play3d/camera";
import type { Input3D } from "../../src/game-engine/play3d/types";
import { traceFieldLines } from "../../src/physics/electromagnetism/magneticPull";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const STEP = 1 / 60;

/** A one-tank rocket on the pad of the first mission. */
const onPad = (): RocketState => toPad(["spark", "small", "nose"].reduce((state, id) => addPart(state, id), createRocket(0)));

describe("Rocket cameras, sound and hangar cues", () => {
  it("watches the launch from beside the pad, then follows side-on", () => {
    const ready = onPad();
    const launch = rocketBuilder.focus(ready, 0);
    expect(launch.heading).not.toBeCloseTo(-Math.PI / 2);
    let state = stepRocket(ready, press("go"), STEP);
    for (let i = 0; i < 4000 && state.best < LAUNCH_CAMERA_HEIGHT * 2 && state.phase === "flight"; i += 1) state = stepRocket(state, idle, STEP);
    expect(rocketBuilder.focus(state, 0).heading).toBeCloseTo(-Math.PI / 2);
  });

  it("switches to the orbit camera and back without changing the flight", () => {
    const ready = onPad();
    const viewed = stepRocket(ready, press("view"), STEP);
    expect(viewed.orbitView).toBe(true);
    expect(viewed.craft).toEqual(ready.craft);
    expect(rocketBuilder.focus(viewed, 0).target.height).toBe(ORBIT_VIEW_HEIGHT);
    expect(rocketBuilder.actionLabel!(viewed, "view")).toBe("Follow view");
    expect(stepRocket(viewed, press("view"), STEP).orbitView).toBe(false);
  });

  it("sounds the engine only while it burns", () => {
    const rumbles = (state: RocketState) => state.events.filter((event) => event.effect === "rumble");
    let state = onPad();
    expect(rumbles(stepRocket(state, idle, STEP))).toHaveLength(0);
    state = stepRocket(state, press("go"), STEP);
    expect(rumbles(state)).toHaveLength(1);
    const cut = stepRocket(state, press("full"), STEP);
    let quiet = cut;
    for (let i = 0; i < 60; i += 1) quiet = stepRocket(quiet, idle, STEP);
    expect(rumbles(quiet).at(-1)?.id).toBe(rumbles(cut).at(-1)?.id);
  });

  it("states thrust and balance in words", () => {
    const world = worldOf(MISSIONS[0]!);
    expect(balanceCues([], world)).toEqual([]);
    expect(balanceCues(["spark", "fins", "small", "nose"], world)[0]).toMatch(/^Thrust \d+\.\d× weight$/);
    expect(balanceCues(["spark", "fins", "small", "nose"], world)[1]).toMatch(/stable$/);
    expect(balanceCues(["spark", "small", "nose", "big-fins"], world)[1]).toMatch(/may tumble$/);
    expect(balanceCues(["small"], world)[0]).toBe("No thrust yet");
  });
});

describe("Magnetic Pull field lines", () => {
  const area = { width: WIDTH, height: HEIGHT };

  it("leave a north pole and curve into a south pole", () => {
    const lines = traceFieldLines([{ x: 5, y: 5, sign: 1, strength: 1 }, { x: 9, y: 5, sign: -1, strength: 1 }], area);
    const near = (point: { x: number; y: number }, x: number) => Math.hypot(point.x - x, point.y - 5) < 0.6;
    const joined = lines.filter((line) => near(line.points[0]!, 5) && near(line.points.at(-1)!, 9));
    expect(joined.length).toBeGreaterThan(4);
  });

  it("bend away between two like poles, and point inwards around a lone south pole", () => {
    const like = traceFieldLines([{ x: 5, y: 5, sign: 1, strength: 1 }, { x: 9, y: 5, sign: 1, strength: 1 }], area);
    for (const line of like) for (const point of line.points.slice(1)) expect(Math.min(Math.hypot(point.x - 5, point.y - 5), Math.hypot(point.x - 9, point.y - 5))).toBeGreaterThan(0.3);
    const lone = traceFieldLines([{ x: 8, y: 5, sign: -1, strength: 1 }], area);
    expect(lone.length).toBe(12);
    for (const line of lone) expect(Math.hypot(line.points.at(-1)!.x - 8, line.points.at(-1)!.y - 5)).toBeLessThan(Math.hypot(line.points[0]!.x - 8, line.points[0]!.y - 5));
    expect(() => traceFieldLines([], { width: 0, height: 1 })).toThrow();
  });

  it("are off until asked for, and show what faces the magnet on each kind of ball", () => {
    const start = createPull(0);
    expect(start.fieldLines).toBe(false);
    expect(stepPull(start, press("field"), STEP).fieldLines).toBe(true);
    COURSES.forEach((course, level) => {
      const state = createPull(level);
      const [coil, ball] = fieldPoles(state);
      if (course.material === "aluminium") expect(ball).toBeUndefined();
      else expect(ball!.sign).toBe(course.material === "magnet" ? 1 : -coil!.sign);
    });
  });

  it("offers a replay after a loss", () => {
    expect(magneticPull.worthReplaying!({ ...createPull(0), released: true, status: "lost" }, 0)).toBe(true);
    expect(magneticPull.worthReplaying!(createPull(0), 0)).toBe(false);
  });
});

/** Where a world point appears for a camera pose, in −1…1 each way; null behind the camera. */
function onScreen(pose: CameraPose, point: Point3, aspect: number) {
  const sub = (a: Point3, b: Point3) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z;
  const unit = (a: Point3) => {
    const size = Math.hypot(a.x, a.y, a.z);
    return { x: a.x / size, y: a.y / size, z: a.z / size };
  };
  const cross = (a: Point3, b: Point3) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const forward = unit(sub(pose.target, pose.position));
  const right = unit(cross(forward, { x: 0, y: 1, z: 0 }));
  const up = cross(right, forward);
  const to = sub(point, pose.position);
  const depth = dot(to, forward);
  const half = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  return depth > 0 ? { x: dot(to, right) / (depth * half * aspect), y: dot(to, up) / (depth * half) } : null;
}

describe("Space Duel camera", () => {
  // Phone upright, phone on its side, tablet and desktop stages.
  const aspects = [0.46, 0.7, 1.33, 1.78, 2.16];
  const apart: readonly (readonly [number, number, number, number])[] = [[-35, 0, 35, 0], [0, -35, 0, 35], [-25, -25, 25, 25], [-4, 0, 4, 0]];

  it("keeps both ships on screen however they are placed", () => {
    const states: DuelState[] = ARENAS.map((_arena, level) => createDuel(level));
    for (const [ax, ay, bx, by] of apart) {
      const base = createDuel(0);
      states.push({ ...base, ships: [{ ...base.ships[0], x: ax, y: ay }, { ...base.ships[1], x: bx, y: by }] });
    }
    let worst = 0;
    let where = "";
    for (const state of states) {
      for (const aspect of aspects) {
        const focus = spaceDuel.focus(state, state.arena);
        const pose = cameraShot(focus.moving ? "follow" : "aim", focus, spaceDuel.framing(state.arena), NO_ORBIT, aspect);
        for (const ship of state.ships) {
          const seen = onScreen(pose, { x: ship.x, y: 0, z: ship.y }, aspect)!;
          const out = Math.max(Math.abs(seen.x), Math.abs(seen.y));
          if (out > worst) [worst, where] = [out, `arena ${state.arena + 1}, aspect ${aspect}`];
        }
      }
    }
    expect(worst, where).toBeLessThan(0.95);
  });
});
