import { describe, expect, it } from "vitest";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import type { Input3D } from "../../src/game-engine/play3d/types";
import { FIXED_STEP, bottleRange, buildProblem, createRocket, rocketBuilder, squeeze, stepRocket, trayPoint, type RocketState } from "../../src/features/games3d/rocket-builder/game";
import { MISSIONS, type LaunchMission } from "../../src/features/games3d/rocket-builder/missions";
import { downrangeOf, heightOf, localVelocity, orbitOf, stageEnd, stageFuel } from "../../src/physics/astronomy/launch";
import { worldOf } from "../../src/features/games3d/rocket-builder/missions";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });

const ONE = ["spark", "fins", "small", "nose"];
const STAGED = ["boost", "big-fins", "large", "decoupler", "vacuum", "small", "nose"];
const BUILDS: Readonly<Record<string, readonly string[]>> = {
  "mission-1": ["spark", "small", "nose"],
  "mission-3": ONE,
  "mission-4": ["spark", "fins", "small", "capsule", "chute"],
  "mission-9": ["boost", "big-fins", "large", "nose"],
  "mission-11": ["boost", "big-fins", "large", "large", "nose"],
  "mission-12": STAGED,
  "mission-14": STAGED,
  "mission-15": ["boost", "big-fins", "large", "large", "decoupler", "vacuum", "small", "small", "nose"],
};

const toward = (state: RocketState, wanted: number): string[] => (wanted - state.wanted > 0.01 ? ["steer-right"] : state.wanted - wanted > 0.01 ? ["steer-left"] : []);

/** A scripted pilot that only presses keys. */
function pilot(level: number) {
  const mission = MISSIONS[level]!;
  const queue = mission.kind === "launch" ? [...BUILDS[mission.id]!] : [];
  let tick = 0;
  let bottle: { water: number; pumps: number; angle: number } | null = null;
  let circularising = false;
  return (_time: number, state: RocketState): PlanStep3D => {
    tick += 1;
    if (state.phase === "hangar") {
      const parts = (mission as LaunchMission).parts;
      const next = queue[state.build.length];
      if (!next) return { press: ["go"] };
      return { press: [parts[state.choice] === next ? "up" : "right"] };
    }
    if (mission.kind === "water") {
      if (state.phase !== "ready") return {};
      if (!bottle) {
        let best = Infinity;
        for (let angle = 45; angle >= 30; angle -= 5) {
          for (let pumps = 4; pumps <= 30; pumps += 1) {
            const miss = Math.abs(bottleRange({ water: 0.6, pumps, angle }) - mission.pad.at);
            if (miss < best) {
              best = miss;
              bottle = { water: 0.6, pumps, angle };
            }
          }
        }
      }
      const b = state.bottle!;
      if (Math.abs(b.water - bottle!.water) > 0.01) return { press: [b.water < bottle!.water ? "more-water" : "less-water"] };
      if (b.pumps !== bottle!.pumps) return { press: [b.pumps < bottle!.pumps ? "up" : "down"] };
      if (b.angle !== bottle!.angle) return { press: [b.angle < bottle!.angle ? "left" : "right"] };
      return { press: ["go"] };
    }
    if (mission.kind === "drop") {
      const d = state.drop!;
      if (state.phase === "ready") return { press: [d.canopy === 0 ? "right" : "go"] };
      // With the large canopy the wind carries the capsule about 0.8 m along per metre of descent.
      const rate = Math.sqrt((2 * 90 * 9.80665) / (1.225 * 24.6));
      return !d.open && mission.pad.at - d.x >= ((d.y - 10) / rate) * mission.wind * 0.96 ? { press: ["chute"] } : {};
    }
    const world = worldOf(mission);
    const craft = state.craft!;
    const height = heightOf(world, craft);
    const v = localVelocity(craft);
    const keys: string[] = [];
    const held: string[] = [];
    const throttle = (value: number) => {
      const target = Math.round(Math.min(1, Math.max(0, value)) * 10) / 10;
      if (Math.abs(state.throttle - target) > 0.05 && tick % 2 === 0) keys.push(state.throttle < target ? "up" : "down");
    };
    if (mission.kind === "lander") {
      if (state.phase === "ready") return { press: ["go"] };
      const weight = craft.stack.fuel.reduce((s, f) => s + f, 0) + 500;
      const hover = (weight * world.gravity) / 18_000;
      // Sideways: aim for the pad, slowing as it nears; stop the drift before touching down.
      const ahead = (mission.pad?.at ?? downrangeOf(world, craft)) - downrangeOf(world, craft);
      const time = Math.max(8, height / Math.max(3, -v.up));
      const wantAlong = height < 40 ? 0 : Math.max(-60, Math.min(60, (ahead / time) * 1.6));
      const sideways = Math.max(-0.8, Math.min(0.8, (wantAlong - v.along) * 0.06));
      const lean = height < 15 ? 0 : sideways;
      held.push(...toward(state, lean));
      const sink = -Math.min(mission.world.id === "asteroid" ? 6 : 25, 2.5 + Math.sqrt(Math.max(0, height) * world.gravity * 0.5));
      const demand = hover + (sink - v.up) * 0.12 + Math.abs(lean) * 0.25;
      throttle(Math.max(demand, Math.abs(wantAlong - v.along) > 4 && height > 40 ? 0.35 : 0));
      return { press: keys, held };
    }
    if (state.phase === "ready") return { press: ["go"] };
    if (state.warp < 1) keys.push("warp");
    if (stageFuel(craft.stack) <= 0 && stageEnd(craft.stack) < craft.stack.parts.length) keys.push("stage");
    const target = mission.target;
    if (target.type === "recover" && state.climbed && v.up < 0 && !craft.chute) keys.push("chute");
    if (target.type === "orbit") {
      const orbit = orbitOf(world, craft);
      if (!circularising && orbit.apoapsis > 45_000 && height > 20_000) circularising = true;
      if (!circularising) {
        held.push(...toward(state, height < 800 ? 0 : Math.min(1.25, ((height - 800) / 22_000) ** 0.6 * 1.25)));
        throttle(1);
      } else {
        held.push(...toward(state, Math.PI / 2 - Math.max(-0.35, Math.min(0.35, v.up / 600))));
        throttle(height > 36_000 && v.up < 120 ? 1 : orbit.apoapsis < 42_000 ? 0.5 : 0);
        if (state.throttle > 0 && state.warp !== 0) keys.push("warp");
      }
    } else if (target.type === "escape") {
      held.push(...toward(state, height < 3000 ? 0 : Math.min(0.9, (height - 3000) / 30_000)));
      throttle(1);
    } else if (state.throttle === 0 && !craft.chute && !(target.type === "recover" && state.climbed)) keys.push("full");
    if (target.type === "recover" && state.climbed && state.throttle > 0) keys.push("full");
    return { press: keys, held };
  };
}

/** Does something foolish. */
function careless(level: number) {
  const mission = MISSIONS[level]!;
  return (_time: number, state: RocketState): PlanStep3D => {
    if (state.phase === "hangar") {
      const parts = (mission as LaunchMission).parts;
      // The weakest flyable rocket: spark engine (or booster), one small tank (or large), no nose.
      const want = parts.includes("spark") ? ["spark", "small"] : ["boost", "small"];
      const next = want[state.build.length];
      if (!next) return { press: ["go"] };
      return { press: [parts[state.choice] === next ? "up" : "right"] };
    }
    if (mission.kind === "water") return state.phase === "ready" ? { press: state.bottle!.pumps > 1 ? ["down"] : ["go"] } : {};
    if (mission.kind === "drop") return state.phase === "ready" ? { press: ["go"] } : {};
    if (state.phase === "ready") return { press: ["go"] };
    // The engine is cut straight away: landers fall, rockets never leave the pad.
    if (state.throttle > 0) return { press: ["full"] };
    return { press: state.warp < 2 ? ["warp"] : [] };
  };
}

describe("Rocket missions", () => {
  it("has at least ten missions across every kind", () => {
    expect(MISSIONS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(MISSIONS.map((mission) => mission.kind))).toEqual(new Set(["launch", "lander", "water", "drop"]));
  });

  it.each(MISSIONS.map((mission, level) => [level + 1, mission.title, level] as const))("mission %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runGame3DLevel(rocketBuilder, level, pilot(level), 2000);
    expect(result.verdict.status, `${result.verdict.message} best=${result.state.best.toFixed(0)}`).toBe("won");
  }, 60_000);

  it.each(MISSIONS.map((mission, level) => [level + 1, mission.title, level] as const))("mission %i (%s) can be lost", (_n, _title, level) => {
    const result = runGame3DLevel(rocketBuilder, level, careless(level), 2000);
    expect(result.verdict.status, result.verdict.message).toBe("lost");
    expect(result.verdict.message.length).toBeGreaterThan(20);
    expect(rocketBuilder.worthReplaying?.(result.state, level)).toBe(true);
  }, 60_000);
});

describe("Rocket hangar", () => {
  it("drags parts from the tray onto the stack, in order of height, and off again", () => {
    let state = createRocket(2);
    const drag = (from: { x: number; y: number }, to: { x: number; y: number }) => {
      expect(rocketBuilder.claimsPointer(state, from)).toBe(true);
      state = stepRocket(state, { ...press(POINTER_DOWN), pointer: { ground: from, down: true, claimed: true } }, FIXED_STEP);
      state = stepRocket(state, { ...idle, pointer: { ground: to, down: true, claimed: true } }, FIXED_STEP);
      state = stepRocket(state, { ...press(POINTER_UP), pointer: { ground: to, down: false, claimed: true } }, FIXED_STEP);
    };
    const parts = (MISSIONS[2] as LaunchMission).parts;
    drag(trayPoint(parts.indexOf("small")), { x: 0, y: 0.5 });
    drag(trayPoint(parts.indexOf("spark")), { x: 0, y: 0.1 });
    drag(trayPoint(parts.indexOf("nose")), { x: 0, y: 6 });
    expect(state.build).toEqual(["spark", "small", "nose"]);
    drag({ x: 0, y: 2.8 }, { x: 5, y: 3 });
    expect(state.build).toEqual(["spark", "small"]);
  });

  it("explains why a build cannot fly", () => {
    expect(buildProblem([])).toMatch(/empty/);
    expect(buildProblem(["small"])).toMatch(/engine/);
    expect(buildProblem(["spark", "nose"])).toMatch(/tank/);
    expect(buildProblem(["spark", "large", "capsule"])).toMatch(/heavy/i);
    const stuck = stepRocket(createRocket(0), press("go"), FIXED_STEP);
    expect(stuck.phase).toBe("hangar");
  });

  it("squeezes heights without reordering them", () => {
    expect(squeeze(10)).toBe(10);
    expect(squeeze(1000)).toBeGreaterThan(squeeze(100));
    expect(squeeze(-1000)).toBe(-squeeze(1000));
  });
});
