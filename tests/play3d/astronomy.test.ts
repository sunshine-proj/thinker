import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { isChallengeComplete } from "../../src/game-engine/progression/challenges";
import { ACHIEVEMENTS } from "../../src/game-engine/progression/achievements";
import { retiredWorldLinks } from "../../src/game-engine/progression/migration";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { EARTH_MISSIONS, judgeOrbit, orbitPoints } from "../../src/features/games3d/satellite-juggler/earth";
import { TELESCOPE_LEVELS, TELESCOPE_TRIES, judgeStar } from "../../src/features/games3d/star-garden/telescope";
import { OBSERVATIONS, OBSERVATION_LEVELS, horizonKm, observe } from "../../src/features/games3d/black-hole-courier/observatory";
import { BAKES, RECIPES, createBakery, judgePlanet, jumpHeight, massRange, planetBakery, radiusRange, stepBakery, type BakeryState } from "../../src/features/games3d/planet-bakery/rules";
import { SYSTEM_LEVELS, controlSpot, createSystem, runSystem, solarSystemBuilder, stepSystem, tidy, type SystemState } from "../../src/features/games3d/solar-system-builder/rules";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../src/game-engine/arcade/arcadeTypes";
import {
  CIRCLE_SPEED,
  ESCAPE_SPEED,
  JUGGLER_LEVELS,
  arrowTip,
  createJuggler,
  orbitProblem,
  previewLaunch,
  satelliteJuggler,
  stationAt,
  stepJuggler,
  toStage,
  type Aim,
  type JugglerState,
} from "../../src/features/games3d/satellite-juggler/rules";
import {
  ECLIPSE_LEVELS,
  PLANE_PX_PER_S,
  PLANE_SPEED,
  createEclipse,
  eclipseChaser,
  elongationAt,
  judgeLook,
  meetingPoint,
  moonSpot,
  nodeAfter,
  shadowCentre,
  shadowSpeed,
  skyFrom,
  targetElongation,
  type EclipseState,
  type SkyTarget,
} from "../../src/features/games3d/eclipse-chaser/rules";
import { MOON_PERIGEE } from "../../src/physics/astronomy";
import { BASE, COURIER_LEVELS, clockLag, HOLE, THRUST, beaconAt, blackHoleCourier, createCourier, deepestBeacon, stepCourier, toStage as courierStage, type CourierState } from "../../src/features/games3d/black-hole-courier/rules";
import { calculateHolePull } from "../../src/physics/astronomy";
import { GARDEN_LEVELS, PHOTOS, TIMELINE, createGarden, formatYears, judgeGarden, plotSpot, seedSpot, starGarden, stepGarden, timelineX, type GardenState } from "../../src/features/games3d/star-garden/rules";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const DEG = Math.PI / 180;

const input = (pressed: readonly string[], held: readonly string[] = [], pointer: ArcadeInput["pointer"] = null): ArcadeInput => ({ pointer, held: new Set(held), pressed: new Set(pressed), guess: null });

/** Taps an action once, on every other step, so that each tap is one press of the key. */
function tapper<State>(choose: (state: State) => string | null) {
  let rest = false;
  return (_time: number, state: State): ArcadePlanStep => {
    rest = !rest;
    if (!rest) return {};
    const id = choose(state);
    return id ? { held: [id], press: [id] } : {};
  };
}

describe("arcade catalog for the astronomy games", () => {
  const rules = [satelliteJuggler, eclipseChaser, starGarden, blackHoleCourier, planetBakery, solarSystemBuilder];

  it("lists the six rebuilt astronomy games, all in 3D, with ten or more levels and a loader", () => {
    expect(ARCADE_GAMES.filter((game) => game.worldId === "astronomy").map((game) => game.id).sort()).toEqual(["black-hole-courier", "eclipse-chaser", "planet-bakery", "rocket-builder", "satellite-juggler", "solar-system-builder", "space-duel", "star-garden"]);
    expect(ARCADE_GAMES.filter((game) => game.worldId === "astronomy").every((game) => game.engine === "3d")).toBe(true);
    for (const game of rules) {
      expect(game.levels.length, game.id).toBeGreaterThanOrEqual(10);
      expect(new Set(game.levels.map((level) => level.id)).size, game.id).toBe(game.levels.length);
      expect(ARCADE_GAMES.find((entry) => entry.id === game.id)!.levelCount, game.id).toBe(game.levels.length);
      expect(GAME_3D_LOADERS[game.id], game.id).toBeDefined();
    }
  });

  it("keeps every topic of the games taken in, and leads old addresses on", () => {
    const topics = new Set(ARCADE_GAMES.filter((game) => game.worldId === "astronomy").flatMap((game) => game.topics));
    for (const topic of ["orbital-mechanics", "circular-motion", "stars", "black-holes", "relativity", "gravity", "density", "escape-velocity", "planetary-motion"]) expect(topics, topic).toContain(topic);
    const links = new Map(retiredWorldLinks());
    expect(links.get("worlds/astronomy/orbit-simulator")).toBe("/games/satellite-juggler");
    expect(links.get("worlds/astronomy/star-classifier")).toBe("/games/star-garden");
    expect(links.get("worlds/astronomy/black-hole-explorer")).toBe("/games/black-hole-courier");
    expect(links.get("worlds/astronomy/planet-designer")).toBe("/games/planet-bakery");
    expect(links.get("worlds/astronomy/solar-system-builder")).toBe("/games/solar-system-builder");
  });

  it("keeps the old challenge and achievement earned", () => {
    const done = (gameId: string, score = 270) => ({ gameId, score, difficulty: "Advanced" as const, completionStatus: "completed" as const, completedAt: "2026-11-01T10:00:00.000Z" });
    const pilot = CHALLENGES.find((challenge) => challenge.id === "orbit-pilot")!;
    expect(isChallengeComplete(pilot, { results: [done("orbit-simulator")], experiments: [], levelResults: [] })).toBe(true);
    expect(isChallengeComplete(pilot, { results: [], experiments: [], levelResults: [done("satellite-juggler@11")] })).toBe(true);
    const engineer = ACHIEVEMENTS.find((item) => item.id === "space-engineer")!;
    for (const orbit of ["orbit-simulator", "satellite-juggler"]) expect(engineer.isUnlocked({ results: [done(orbit), done("rocket-builder"), done("space-duel")], experiments: [], playableGameIds: [] })).toBe(true);
  });
});

describe("Satellite Juggler", () => {
  /** The ten levels round the small planet; the Earth missions are tested below. */
  const SPACE = JUGGLER_LEVELS.filter((entry) => !entry.mission);
  /** Drags from the station to the arrow tip and lets go, `count` times `gap` seconds apart; `choose` picks each aim for its launch time. */
  function launcher(count: number, choose: (launchTime: number) => Aim, gap = 0.6, startAt: Readonly<Record<string, number>> = {}) {
    let index = 0;
    let phase = 0;
    let wait = 0;
    return (time: number): ArcadePlanStep => {
      if (index >= count) return {};
      if (time < wait || time < (startAt[index === 0 ? "first" : "next"] ?? 0)) return {};
      const aim = choose(time + 1 / 60);
      if (phase === 0) {
        phase = 1;
        const station = stationAt(time + 1 / 60);
        return { pointer: { ...toStage(station.x, station.y), down: true }, press: [POINTER_DOWN] };
      }
      phase = 0;
      index += 1;
      wait = time + gap;
      return { pointer: { ...arrowTip(time + 1 / 60, aim), down: false }, press: [POINTER_UP] };
    };
  }

  /** The aim (searched on a grid, near straight ahead first) that fills the order when launched at `time`. */
  function findAim(level: number, time: number): Aim {
    for (let turn = 0; turn <= 60; turn += 1) {
      for (const sign of [1, -1]) {
        for (let speed = 30; speed <= 100; speed += 0.5) {
          const aim = { angle: sign * turn * DEG, speed };
          if (previewLaunch(level, time, aim).event === "counted") return aim;
        }
      }
    }
    throw new Error(`no aim for level ${level}`);
  }

  it("every level is won with no wasted satellites by aims found from the physics", () => {
    SPACE.forEach((entry, level) => {
      // For the comet, wait until the station is near the bottom of its lap (8 s), moving towards the comet.
      const result = runArcadeLevel(satelliteJuggler, level, launcher(entry.target, (time) => findAim(level, time), 0.6, entry.id === "comet-chase" ? { first: 8 } : {}), 60);
      won(result, entry.id);
      expect(result.state.launches).toBe(entry.target);
      expect(result.stars).toBe(2);
    });
  });

  /**
   * Keyboard only: steer the arrow with ← → ↑ ↓ towards an aim found from the physics for a moment a little
   * ahead, and press Space as soon as the arrow as it stands would fill the order.
   */
  function keyLauncher(level: number, count: number, startAt = 0) {
    let target: Aim | null = null;
    let targetFor = -1;
    let launched = 0;
    let wait = startAt;
    let tick = 0;
    return (time: number, state: { aim: Aim }): ArcadePlanStep => {
      tick += 1;
      if (launched >= count || time < wait) return {};
      if (previewLaunch(level, time + 1 / 60, state.aim).event === "counted") {
        launched += 1;
        wait = time + 0.6;
        target = null;
        return { press: ["launch"] };
      }
      if (!target || time > targetFor) {
        target = findAim(level, time + 1.5);
        targetFor = time + 1.5;
      }
      const dAngle = target.angle - state.aim.angle;
      const dSpeed = target.speed - state.aim.speed;
      const close = Math.abs(dAngle) < 2 * DEG && Math.abs(dSpeed) < 1;
      // Near the aim, tap the keys (every other step) so the hold never speeds up.
      if (close && tick % 2 === 0) return {};
      const held: string[] = [];
      if (Math.abs(dAngle) > 0.1 * DEG) held.push(dAngle > 0 ? "turn-left" : "turn-right");
      if (Math.abs(dSpeed) > 0.05) held.push(dSpeed > 0 ? "faster" : "slower");
      return { held };
    };
  }

  it("every level is also won with the keyboard alone", () => {
    SPACE.forEach((entry, level) => {
      const result = runArcadeLevel(satelliteJuggler, level, keyLauncher(level, entry.target, entry.id === "comet-chase" ? 8 : 0), 90);
      won(result, entry.id);
    });
  });

  it("the starting arrow never fills the order: it falls, flies off or misses the ring", () => {
    SPACE.forEach((entry, level) => {
      expect(previewLaunch(level, 0, entry.start).event, entry.id).not.toBe("counted");
      const result = runArcadeLevel(satelliteJuggler, level, launcher(entry.satellites, () => entry.start, 0.2), 90);
      expect(result.verdict.status, entry.id).toBe("lost");
    });
  });

  it("a circle-speed launch straight ahead circles at the station's height; √2 times faster escapes", () => {
    expect(ESCAPE_SPEED / CIRCLE_SPEED).toBeCloseTo(Math.SQRT2, 12);
    expect(previewLaunch(0, 0, { angle: 0, speed: CIRCLE_SPEED }).event).toBe("counted");
    expect(previewLaunch(0, 0, { angle: 0, speed: CIRCLE_SPEED * 0.55 }).event).toBe("crash");
    expect(previewLaunch(0, 0, { angle: 0, speed: ESCAPE_SPEED * 1.02 }).event).toBe("escaped");
    expect(previewLaunch(0, 0, { angle: 0, speed: ESCAPE_SPEED * 0.97 }).event).toBe("lost");
    const junk = JUGGLER_LEVELS.findIndex((entry) => entry.id === "junk-below");
    expect(previewLaunch(junk, 0, { angle: 0, speed: CIRCLE_SPEED * 0.85 }).event).toBe("belt");
    const circle = JUGGLER_LEVELS.findIndex((entry) => entry.id === "perfect-circle");
    expect(orbitProblem(circle, { rMin: 100, rMax: 160 })).toMatch(/oval/);
    expect(previewLaunch(circle, 0, { angle: 0, speed: CIRCLE_SPEED * 1.1 }).event).toBe("circling");
  });

  it("keys turn and speed up the arrow, and Launch sends a satellite; the guess is the circle speed", () => {
    let state = createJuggler(0);
    const held = (ids: string[]) => ({ pointer: null, held: new Set(ids), pressed: new Set<string>(), guess: null });
    for (let i = 0; i < 30; i += 1) state = stepJuggler(state, held(["faster"]), 1 / 60, 0);
    expect(state.aim.speed).toBeGreaterThan(JUGGLER_LEVELS[0]!.start.speed + 3);
    for (let i = 0; i < 30; i += 1) state = stepJuggler(state, held(["turn-left"]), 1 / 60, 0);
    expect(state.aim.angle).toBeGreaterThan(5 * DEG);
    state = stepJuggler(state, { pointer: null, held: new Set(), pressed: new Set(["launch"]), guess: null }, 1 / 60, 0);
    expect(state.launches).toBe(1);
    expect(satelliteJuggler.guess!.answer(createJuggler(0), 0)).toEqual(arrowTip(0, { angle: 0, speed: CIRCLE_SPEED }));
    const escape = JUGGLER_LEVELS.findIndex((entry) => entry.kind === "escape");
    expect(satelliteJuggler.guess!.answer(createJuggler(escape), escape)).toEqual(arrowTip(0, { angle: 0, speed: ESCAPE_SPEED }));
  });

  it("every Earth mission is won with the keys alone, and five launches left as they start lose", () => {
    const wanted = [
      { speedKmPerSecond: 7.62, altitudeKm: 500 },
      { speedKmPerSecond: 8.59, altitudeKm: 400 },
      { speedKmPerSecond: 6.14, altitudeKm: 4190 },
    ];
    JUGGLER_LEVELS.slice(10).forEach((entry, index) => {
      const level = 10 + index;
      const target = wanted[index]!;
      expect(judgeOrbit(entry.mission!, target).success, entry.id).toBe(true);
      let launched = false;
      const result = runArcadeLevel(satelliteJuggler, level, tapper<JugglerState>((state) => {
        const { setting } = state.earth!;
        if (Math.abs(setting.altitudeKm - target.altitudeKm) > 5) return setting.altitudeKm < target.altitudeKm ? "turn-right" : "turn-left";
        if (Math.abs(setting.speedKmPerSecond - target.speedKmPerSecond) > 0.005) return setting.speedKmPerSecond < target.speedKmPerSecond ? "faster" : "slower";
        if (launched) return null;
        launched = true;
        return "launch";
      }), 90);
      won(result, entry.id);
      expect(result.state.launches).toBe(1);
      const idle = runArcadeLevel(satelliteJuggler, level, tapper<JugglerState>((state) => (state.earth!.flight && !state.earth!.flight.done ? null : "launch")), 90);
      expect(idle.verdict.status, entry.id).toBe("lost");
      expect(idle.state.launches).toBe(entry.satellites);
    });
  });

  it("drags up for speed and across for height, one at a time; paths run slower far from the Earth", () => {
    let state = createJuggler(12);
    const drag = (x: number, y: number, pressed: string[] = []) => (state = stepJuggler(state, input(pressed, [], { x, y, down: true }), 1 / 60, 12));
    drag(300, 300, [POINTER_DOWN]);
    drag(302, 220);
    expect(state.earth!.setting.speedKmPerSecond).toBeCloseTo(7.35 + 80 / 150, 2);
    expect(state.earth!.setting.altitudeKm).toBe(1000);
    state = stepJuggler(state, input([POINTER_UP], [], { x: 302, y: 220, down: false }), 1 / 60, 12);
    drag(300, 300, [POINTER_DOWN]);
    drag(400, 302);
    expect(state.earth!.setting.altitudeKm).toBe(3000);
    const points = orbitPoints({ altitudeKm: 400, speedKmPerSecond: 9 });
    const step = (at: number) => Math.hypot(points[at + 1]!.x - points[at]!.x, points[at + 1]!.y - points[at]!.y);
    expect(step(0)).toBeGreaterThan(2 * step(Math.floor(points.length / 2)));
    expect(judgeOrbit(EARTH_MISSIONS["low-earth-orbit"], { altitudeKm: 500, speedKmPerSecond: 6.8 }).message).toMatch(/burns up/);
  });
});

describe("Eclipse Chaser", () => {
  const skyLevels = ECLIPSE_LEVELS.map((entry, level) => ({ entry, level })).filter((item) => item.entry.mode === "sky");
  const chaseLevels = ECLIPSE_LEVELS.map((entry, level) => ({ entry, level })).filter((item) => item.entry.mode === "chase");

  /** Presses Next month `months` times, then for each target drags the Moon there and presses Look. */
  function skyPlayer(targets: readonly SkyTarget[], months: number, start: number) {
    const steps: ArcadePlanStep[] = Array.from({ length: months }, () => ({ press: ["month"] }));
    let from = start;
    for (const target of targets) {
      const to = targetElongation(target);
      steps.push({ pointer: { ...moonSpot(from), down: true }, press: [POINTER_DOWN] }, { pointer: { ...moonSpot(to), down: true } }, { pointer: { ...moonSpot(to), down: false }, press: [POINTER_UP] }, { press: ["look"] });
      from = to;
    }
    return () => steps.shift() ?? {};
  }
  /** The first month (from 0) in which the level's eclipse happens. */
  const seasonMonth = (entry: (typeof ECLIPSE_LEVELS)[number]) => {
    if (entry.mode !== "sky" || entry.node === undefined) return 0;
    const target = entry.targets[0]!;
    for (let month = 0; month < 12; month += 1) if (judgeLook(target, targetElongation(target), nodeAfter(entry.node, month)).ok) return month;
    throw new Error(`no eclipse season for ${entry.id}`);
  };

  it("every sky level is won with no wrong Looks by dragging the Moon to the right place (and waiting for the season)", () => {
    expect(skyLevels.map(({ entry }) => seasonMonth(entry))).toEqual([0, 0, 0, 0, 3, 2]);
    for (const { entry, level } of skyLevels) {
      if (entry.mode !== "sky") continue;
      const result = runArcadeLevel(eclipseChaser, level, skyPlayer(entry.targets, seasonMonth(entry), entry.start * DEG), 10);
      won(result, entry.id);
      expect(result.state.wrong).toBe(0);
      expect(result.stars).toBe(2);
    }
  });

  it("every level is also won with the keyboard alone: N for the month, ← → to move the Moon or steer, Space to look", () => {
    for (const { entry, level } of skyLevels) {
      if (entry.mode !== "sky") continue;
      const targets = [...entry.targets];
      let months = seasonMonth(entry);
      const result = runArcadeLevel(
        eclipseChaser,
        level,
        (_t, state): ArcadePlanStep => {
          if (months > 0) {
            months -= 1;
            return { press: ["month"] };
          }
          const target = targets[0];
          if (target === undefined) return {};
          const off = Math.atan2(Math.sin(targetElongation(target) - state.elongation), Math.cos(targetElongation(target) - state.elongation));
          if (Math.abs(off) > 1 * DEG) return { held: [off > 0 ? "left" : "right"] };
          targets.shift();
          return { press: ["look"] };
        },
        60,
      );
      won(result, entry.id);
      expect(result.state.wrong).toBe(0);
    }
    const routes: Record<string, { x: number; y: number }[]> = { "storm-dodge": [{ x: 480, y: 400 }, { x: 470, y: 300 }], "ring-of-fire": [] };
    for (const { entry, level } of chaseLevels) {
      won(runArcadeLevel(eclipseChaser, level, pilot(level, routes[entry.id], entry.id === "shadow-race", true), 90), entry.id);
    }
  });

  it("three wrong Looks lose, and the wrong phase is named", () => {
    for (const { entry, level } of skyLevels) {
      if (entry.mode !== "sky") continue;
      // The opposite side of the orbit is always wrong: the opposite phase, or new instead of full moon.
      const opposite = targetElongation(entry.targets[0]!) + Math.PI;
      const steps: ArcadePlanStep[] = [{ pointer: { ...moonSpot(entry.start * DEG), down: true }, press: [POINTER_DOWN] }, { pointer: { ...moonSpot(opposite), down: true } }, { pointer: { ...moonSpot(opposite), down: false }, press: [POINTER_UP] }, { press: ["look"] }, { press: ["look"] }, { press: ["look"] }];
      const result = runArcadeLevel(eclipseChaser, level, () => steps.shift() ?? {}, 10);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.wrong).toBe(3);
    }
    expect(judgeLook("full", 90 * DEG, 0).message).toMatch(/first quarter/);
    expect(judgeLook("first-quarter", 90 * DEG, 0).ok).toBe(true);
    expect(judgeLook("first-quarter", 270 * DEG, 0).message).toMatch(/last quarter.*shrinking/);
  });

  it("out of season, a perfectly lined-up new or full moon makes no eclipse, and costs no try", () => {
    const red = skyLevels.find(({ entry }) => entry.id === "red-moon")!.entry;
    const sun = skyLevels.find(({ entry }) => entry.id === "eclipse-season")!.entry;
    if (red.mode !== "sky" || sun.mode !== "sky") throw new Error("levels changed");
    const missed = judgeLook("lunar-eclipse", Math.PI, nodeAfter(red.node!, 0));
    expect(missed.ok).toBe(false);
    expect(missed.costly).toBe(false);
    expect(missed.message).toMatch(/above|below/);
    expect(judgeLook("solar-eclipse", 0, nodeAfter(sun.node!, 0)).ok).toBe(false);
    // At the Moon's average distance a central solar eclipse is a ring of fire.
    expect(judgeLook("solar-eclipse", 0, 0).message).toMatch(/ring of fire/i);
    expect(judgeLook("lunar-eclipse", Math.PI, 0).message).toMatch(/red/);
    expect(judgeLook("solar-eclipse", Math.PI, 0).costly).toBe(true);
  });

  /** Steers the plane (finger held at a point): first through `via`, then to meet the shadow, then along with it. */
  function pilot(level: number, via: readonly { x: number; y: number }[] = [], along = false, keyboard = false) {
    const entry = ECLIPSE_LEVELS[level]!;
    if (entry.mode !== "chase") throw new Error("not a chase level");
    const waypoints = [...via];
    let started = false;
    return (time: number, state: EclipseState): ArcadePlanStep => {
      const { x, y } = state.plane;
      let target: { x: number; y: number };
      if (waypoints.length && Math.hypot(waypoints[0]!.x - x, waypoints[0]!.y - y) < 12) waypoints.shift();
      if (waypoints.length) target = waypoints[0]!;
      else {
        const centre = shadowCentre(entry, time);
        const direction = entry.shadow.direction * DEG;
        const ux = Math.cos(direction);
        const uy = -Math.sin(direction);
        const offPath = (x - entry.shadow.x) * uy - (y - entry.shadow.y) * ux;
        if (along) {
          // Get onto the path ahead of the shadow, then fly along it and let the shadow catch up.
          target = Math.abs(offPath) > 3 ? { x: x - offPath * uy + 60 * ux, y: y + offPath * ux + 60 * uy } : { x: x + 100 * ux, y: y + 100 * uy };
        } else if (Math.hypot(centre.x - x, centre.y - y) < 12) target = { x: x + 100 * ux, y: y + 100 * uy };
        else {
          // Fly to the earliest point on the path the plane can reach before the shadow's centre does.
          let meet = shadowCentre(entry, time + 60);
          for (let ahead = 0; ahead < 60; ahead += 0.1) {
            const c = shadowCentre(entry, time + ahead);
            if (Math.hypot(c.x - x, c.y - y) <= PLANE_PX_PER_S * ahead) {
              meet = c;
              break;
            }
          }
          target = meet;
        }
      }
      if (keyboard) {
        // ← and → turn the plane at its full turn rate, just as a finger ahead of it would.
        const want = Math.atan2(y - target.y, target.x - x);
        const change = Math.atan2(Math.sin(want - state.plane.heading), Math.cos(want - state.plane.heading));
        return Math.abs(change) < (100 * DEG) / 120 ? {} : { held: [change > 0 ? "left" : "right"] };
      }
      const press = started ? [] : [POINTER_DOWN];
      started = true;
      return { pointer: { x: target.x, y: target.y, down: true }, press };
    };
  }

  it("every chase level is won by meeting the shadow (round the storms) and, for the long one, flying along with it", () => {
    const routes: Record<string, { x: number; y: number }[]> = { "storm-dodge": [{ x: 480, y: 400 }, { x: 470, y: 300 }], "ring-of-fire": [] };
    for (const { entry, level } of chaseLevels) {
      const result = runArcadeLevel(eclipseChaser, level, pilot(level, routes[entry.id], entry.id === "shadow-race"), 90);
      won(result, entry.id);
      expect(result.stars).toBe(2);
    }
  });

  it("waiting where the plane starts, or parking under the path, is not enough; storms end the flight", () => {
    for (const { entry, level } of chaseLevels) {
      const parked = runArcadeLevel(eclipseChaser, level, () => ({ pointer: null }), 90);
      expect(parked.verdict.status, entry.id).toBe("lost");
    }
    const race = chaseLevels.find(({ entry }) => entry.id === "shadow-race")!;
    if (race.entry.mode !== "chase") throw new Error("levels changed");
    // Hovering on the path (circling tightly) gives only the 6–7 minutes a place on the ground gets.
    const spot = meetingPoint(race.entry);
    const sitting = runArcadeLevel(eclipseChaser, race.level, (time) => ({ pointer: { x: spot.x + 30 * Math.cos(time * 3), y: spot.y + 30 * Math.sin(time * 3), down: true } }), 90);
    expect(sitting.verdict.status).toBe("lost");
    expect(sitting.state.watched / 60).toBeLessThan(9);
    const storm = chaseLevels.find(({ entry }) => entry.id === "storm-dodge")!;
    const straight = runArcadeLevel(eclipseChaser, storm.level, pilot(storm.level), 90);
    expect(straight.verdict.status).toBe("lost");
    expect(straight.state.crashed).toBe(true);
  });

  it("the shadow moves at about half a kilometre a second, faster than the plane; the guess is the meeting point", () => {
    expect(shadowSpeed(MOON_PERIGEE)).toBeGreaterThan(2 * PLANE_SPEED);
    const first = chaseLevels[0]!;
    if (first.entry.mode !== "chase") throw new Error("levels changed");
    expect(eclipseChaser.guess!.answer(createEclipse(first.level), first.level)).toEqual(meetingPoint(first.entry));
    expect(eclipseChaser.guess!.answer(createEclipse(0), 0)).toEqual(moonSpot(Math.PI));
    expect(skyFrom(first.entry, shadowCentre(first.entry, 20).x, shadowCentre(first.entry, 20).y, 20).kind).toBe("total");
    expect(elongationAt(moonSpot(1).x, moonSpot(1).y)).toBeCloseTo(1, 9);
  });
});

describe("Star Garden", () => {
  /** Every way to fill the plots from the seed tray (order doesn't matter). */
  function gardens(seeds: readonly number[], plots: number): number[][] {
    if (plots === 0) return [[]];
    return seeds.flatMap((seed, index) => gardens(seeds.slice(index), plots - 1).map((rest) => [seed, ...rest]));
  }
  const solutions = (level: number) => gardens(GARDEN_LEVELS[level]!.seeds, GARDEN_LEVELS[level]!.plots).filter((garden) => judgeGarden(level, garden).ok);

  /** Plants a garden with the keys (← → to choose, ↓ to plant), then presses Grow and holds Faster. */
  function gardener(level: number, garden: readonly number[], growths = 1) {
    const seeds = GARDEN_LEVELS[level]!.seeds;
    const presses: string[] = [];
    let selected = 0;
    for (const mass of garden) {
      const index = seeds.indexOf(mass);
      while (selected !== index) {
        presses.push("next");
        selected = (selected + 1) % seeds.length;
      }
      presses.push("plant");
    }
    for (let i = 0; i < growths; i += 1) presses.push("grow");
    return (_time: number, state: GardenState): ArcadePlanStep => {
      if (state.phase === "growing") return { held: ["faster"] };
      if (state.phase === "photo") return {};
      return presses.length ? { press: [presses.shift()!] } : {};
    };
  }

  it("every order has exactly the intended solutions, and planting one wins with the first photo", () => {
    expect(GARDEN_LEVELS.map((_, level) => solutions(level).map((garden) => garden.join("+")))).toEqual([
      ["1+1+1"],
      ["0.3+5+5"],
      ["1+1+10"],
      ["5+15+25", "5+15+40", "10+15+25", "10+15+40"],
      ["1+2+2", "1+2+3", "1+3+3"],
      ["0.3+0.5+1+2+5"],
      ["5+7"],
      ["15+15"],
      ["1+1+2+3", "1+1+2+5"],
      ["0.3+1+5+15+15+25", "0.3+1+5+15+15+40", "0.3+1+10+15+15+25", "0.3+1+10+15+15+40"],
    ]);
    GARDEN_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(starGarden, level, gardener(level, solutions(level)[0]!), 60);
      won(result, entry.id);
      expect(result.state.photos).toBe(1);
      expect(result.stars).toBe(2);
    });
  });

  it("a garden of the smallest seeds fails every order, and three failed photos lose", () => {
    GARDEN_LEVELS.forEach((entry, level) => {
      const garden = Array(entry.plots).fill(entry.seeds[0]!);
      expect(judgeGarden(level, garden).ok, entry.id).toBe(false);
      const result = runArcadeLevel(starGarden, level, gardener(level, garden, PHOTOS), 120);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.photos).toBe(PHOTOS);
    });
  });

  it("explains what the photo shows and why: heavy stars burn out", () => {
    const blue = GARDEN_LEVELS.findIndex((entry) => entry.id === "blue-sparkle");
    const photo = judgeGarden(blue, [40, 5, 0.3]);
    expect(photo.got).toEqual({ "black-hole": 1, blue: 1, red: 1 });
    expect(photo.message).toMatch(/1 of 2 blue stars/);
    expect(photo.message).toMatch(/black hole that we didn't order/);
    expect(photo.message).toMatch(/40× Sun star burned out after 0.99 million years/);
    expect(judgeGarden(blue, [5, 5, null]).message).toMatch(/1 still empty/);
    const bright = GARDEN_LEVELS.findIndex((entry) => entry.id === "bright-night");
    expect(judgeGarden(bright, [10, 15]).message).toMatch(/16,234 Suns/);
    expect(formatYears(5e9)).toBe("5 billion years");
  });

  it("drags a seed onto a plot, taps a plot to empty it; the guess is the seed's lifetime on the clock", () => {
    const finger = (pointer: { x: number; y: number; down: boolean }, pressed: string[]) => input(pressed, [], pointer);
    let state = createGarden(0);
    const seed = seedSpot(0, 1);
    const plot = plotSpot(0, 2);
    state = stepGarden(state, finger({ ...seed, down: true }, [POINTER_DOWN]), 1 / 60, 0);
    state = stepGarden(state, finger({ ...plot, down: true }, []), 1 / 60, 0);
    state = stepGarden(state, finger({ ...plot, down: false }, [POINTER_UP]), 1 / 60, 0);
    expect(state.plots).toEqual([null, null, 1]);
    state = stepGarden(state, finger({ ...plot, down: true }, [POINTER_DOWN]), 1 / 60, 0);
    expect(state.plots).toEqual([null, null, null]);
    expect(starGarden.guess!.answer(createGarden(0), 0)).toEqual({ x: timelineX(1e10), y: TIMELINE.y });
  });

  it("every telescope level is solved with the keys alone, and four wrong looks lose", () => {
    TELESCOPE_LEVELS.forEach((entry, index) => {
      const level = GARDEN_LEVELS.length + index;
      expect(starGarden.levels[level]!.id).toBe(entry.id);
      let looked = false;
      const result = runArcadeLevel(starGarden, level, tapper<GardenState>((state) => {
        const ratio = entry.truth / state.scope!.value;
        if (ratio > 1.1) return "dig";
        if (ratio < 1 / 1.1) return "plant";
        if (Math.abs(ratio - 1) > entry.tolerance / 2) return ratio > 1 ? "next" : "previous";
        if (looked) return null;
        looked = true;
        return "grow";
      }), 90);
      won(result, entry.id);
      expect(result.stars).toBe(2);
      const idle = runArcadeLevel(starGarden, level, tapper<GardenState>(() => "grow"), 30);
      expect(idle.verdict.status, entry.id).toBe("lost");
      expect(idle.state.photos).toBe(TELESCOPE_TRIES);
    });
  });

  it("the telescope reads the physics: colour, size and brightness", () => {
    expect(TELESCOPE_LEVELS[0]!.truth).toBeCloseTo(9992, 0);
    expect(TELESCOPE_LEVELS[1]!.truth).toBeCloseTo(813, 0);
    expect(TELESCOPE_LEVELS[2]!.truth).toBeCloseTo(0.0248, 4);
    expect(judgeStar(TELESCOPE_LEVELS[0]!, 6000).message).toMatch(/483 nm, too red/);
    expect(judgeStar(TELESCOPE_LEVELS[1]!, 1500).message).toMatch(/too bright/);
    let state = createGarden(10);
    state = stepGarden(state, input([POINTER_DOWN], [], { x: 400, y: 200, down: true }), 1 / 60, 10);
    state = stepGarden(state, input([], [], { x: 485, y: 202, down: true }), 1 / 60, 10);
    expect(state.scope!.value).toBeCloseTo(6000 * Math.exp(85 * 0.006), -1);
  });
});

describe("Black Hole Courier", () => {
  /**
   * A test pilot: steers with the finger (full thrust, pulsed to follow a velocity-tracking controller that also
   * cancels the hole's pull), goes round the hole rather than through it, waits on an orbiting station's path,
   * and stays docked at a beacon until its clock has fallen far enough behind.
   */
  function autopilot(level: number, via: Record<number, { x: number; y: number }[]> = {}, homeVia: { x: number; y: number }[] = [], extraLag = 0.3, keyboard = false) {
    const entry = COURIER_LEVELS[level]!;
    const pending = Object.fromEntries(Object.entries(via).map(([k, v]) => [k, [...v]]));
    const home = [...homeVia];
    let acc = 0;
    return (time: number, state: CourierState): ArcadePlanStep => {
      const { x, y, vx, vy } = state.ship;
      let tx: number, ty: number, tvx = 0, tvy = 0;
      const waypoints = pending[state.delivered] ?? [];
      if (waypoints.length && Math.hypot(waypoints[0]!.x - x, waypoints[0]!.y - y) < 25) waypoints.shift();
      const beacon = entry.beacons[state.delivered];
      if (waypoints.length) ({ x: tx, y: ty } = waypoints[0]!);
      else if (beacon?.orbiting) {
        // Wait on its path where it will be when we can get there.
        let meet = beaconAt(beacon, time + 20);
        for (let ahead = 0.5; ahead < 20; ahead += 0.1) {
          const b = beaconAt(beacon, time + ahead);
          if (Math.hypot(b.x - x, b.y - y) <= 40 * ahead) { meet = b; break; }
        }
        tx = meet.x; ty = meet.y;
      } else if (beacon) {
        const b = beaconAt(beacon, time + 1 / 120);
        tx = b.x; ty = b.y; tvx = b.vx; tvy = b.vy;
      } else {
        const lag = clockLag(state);
        if (entry.younger !== undefined && lag < entry.younger + extraLag && state.dockedAt !== null) {
          // Stay docked at the beacon until the clock has fallen behind enough.
          return { pointer: { x: 0, y: 0, down: false } };
        } else {
          if (home.length && Math.hypot(home[0]!.x - x, home[0]!.y - y) < 25) home.shift();
          ({ x: tx, y: ty } = home[0] ?? BASE);
        }
      }
      // Go round the hole, not through it: if the straight line dips towards the hole, aim for a point
      // 5 r_s out and 60° further round instead.
      {
        const sx = tx - x, sy = ty - y;
        const len2 = sx * sx + sy * sy;
        const t = len2 > 0 ? Math.max(0, Math.min(1, -(x * sx + y * sy) / len2)) : 0;
        const closest = Math.hypot(x + t * sx, y + t * sy);
        if (t > 0 && t < 1 && closest < 0.8 * Math.min(Math.hypot(x, y), Math.hypot(tx, ty)) && closest < 3.5 * HOLE.rs) {
          const here = Math.atan2(y, x);
          const turn = Math.sign(Math.sin(Math.atan2(ty, tx) - here)) || 1;
          tx = 5 * HOLE.rs * Math.cos(here + turn * Math.PI / 3); ty = 5 * HOLE.rs * Math.sin(here + turn * Math.PI / 3); tvx = 0; tvy = 0;
        }
      }
      const dx = tx - x, dy = ty - y;
      const dist = Math.hypot(dx, dy);
      const approach = Math.min(70, 2.2 * dist);
      const vdx = tvx + (dist > 0 ? (approach * dx) / dist : 0), vdy = tvy + (dist > 0 ? (approach * dy) / dist : 0);
      const r = Math.hypot(x, y);
      const pull = calculateHolePull(HOLE, r);
      const ax = 5 * (vdx - vx) + (pull * x) / r, ay = 5 * (vdy - vy) + (pull * y) / r;
      const a = Math.hypot(ax, ay);
      const duty = Math.min(1, a / THRUST);
      const before = acc; acc += duty;
      if (Math.floor(acc) === Math.floor(before) || a < 1) return { pointer: { x: 0, y: 0, down: false } };
      if (keyboard) {
        // The arrow keys fire in eight directions: use the one nearest the wanted push.
        const sector = Math.round(Math.atan2(ay, ax) / (Math.PI / 4));
        const cx = Math.round(Math.cos((sector * Math.PI) / 4));
        const cy = Math.round(Math.sin((sector * Math.PI) / 4));
        return { held: [...(cx > 0 ? ["right"] : cx < 0 ? ["left"] : []), ...(cy > 0 ? ["up"] : cy < 0 ? ["down"] : [])] };
      }
      const s = courierStage(x + (40 * ax) / a, y + (40 * ay) / a);
      return { pointer: { x: s.x, y: s.y, down: true } };
    };
  }

  it("every level is also won with the arrow keys alone (eight thrust directions)", () => {
    COURIER_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(blackHoleCourier, level, autopilot(level, {}, [], 0.3, true), 90);
      won(result, entry.id);
      if (entry.younger) expect(clockLag(result.state)).toBeGreaterThanOrEqual(entry.younger);
    });
  });

  it("every level is won with fuel to spare and the clock lag each order needs", () => {
    COURIER_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(blackHoleCourier, level, autopilot(level), 90);
      won(result, entry.id);
      expect(result.state.fuelUsed / entry.fuel, entry.id).toBeLessThan(0.75);
      expect(result.stars).toBe(2);
      if (entry.younger) expect(clockLag(result.state)).toBeGreaterThanOrEqual(entry.younger);
    });
  });

  it("a ship that does nothing falls in (or is caught and runs out of time); flying off the map or running out of time loses", () => {
    COURIER_LEVELS.forEach((entry, level) => {
      const idle = runArcadeLevel(blackHoleCourier, level, () => ({}), 90);
      // It falls in, unless a beacon on the way catches it (then the deadline passes).
      expect(idle.verdict.status, entry.id).toBe("lost");
      expect(idle.state.fellIn || idle.verdict.message.startsWith("Too late"), entry.id).toBe(true);
    });
    expect(runArcadeLevel(blackHoleCourier, 1, () => ({}), 90).state.fellIn).toBe(true);
    const away = runArcadeLevel(blackHoleCourier, 0, () => ({ held: ["left"] }), 90);
    expect(away.state.lost).toBe(true);
    const younger = COURIER_LEVELS.findIndex((entry) => entry.id === "come-back-younger");
    // Leaving the deep beacon at once brings the ship home not young enough, and the deadline passes.
    const hasty = runArcadeLevel(blackHoleCourier, younger, autopilot(younger, {}, [], -2.5), 90);
    expect(hasty.verdict.status).toBe("lost");
    expect(hasty.verdict.message).toMatch(/Too late/);
    expect(hasty.state.delivered).toBe(1);
  });

  it("a docked ship's clock ticks at the beacon's rate, √(1 − r_s/r); firing the engines lets go", () => {
    const younger = COURIER_LEVELS.findIndex((entry) => entry.id === "come-back-younger");
    const beacon = COURIER_LEVELS[younger]!.beacons[0]!;
    const spot = beaconAt(beacon, 0);
    let state: CourierState = { ...createCourier(younger), ship: { x: spot.x + 5, y: spot.y, vx: 0, vy: 0, tau: 0 } };
    const none = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
    state = stepCourier(state, none, 1 / 120, younger);
    expect(state.dockedAt).toBe(0);
    expect(state.delivered).toBe(1);
    const tau = state.ship.tau;
    for (let i = 0; i < 1200; i += 1) state = stepCourier(state, none, 1 / 120, younger);
    expect((state.ship.tau - tau) / 10).toBeCloseTo(Math.sqrt(1 - 1 / beacon.r), 6);
    expect(state.fuelUsed).toBe(0);
    state = stepCourier(state, { ...none, held: new Set(["left"]) }, 1 / 120, younger);
    expect(state.dockedAt).toBeNull();
    expect(state.fuelUsed).toBeGreaterThan(0);
    // Coasting back into the beacon just left doesn't grab the ship again until it has flown clear.
    state = stepCourier(state, none, 1 / 120, younger);
    expect(state.dockedAt).toBeNull();
    expect(blackHoleCourier.guess!.answer(createCourier(younger), younger)).toEqual(courierStage(spot.x, spot.y));
    expect(deepestBeacon(COURIER_LEVELS.findIndex((entry) => entry.id === "grand-tour")).name).toBe("Beacon 2");
    expect(BASE.x).toBeLessThan(0);
    expect(THRUST).toBeGreaterThan(calculateHolePull(HOLE, 2.6 * HOLE.rs));
  });

  it("every observatory level is solved with the keys alone, and four wrong tests lose", () => {
    const wanted = [10.2, 39.5, 89.5];
    OBSERVATION_LEVELS.forEach((entry, index) => {
      const level = COURIER_LEVELS.length + index;
      expect(observe(entry, wanted[index]!).ok, entry.id).toBe(true);
      let tested = false;
      const result = runArcadeLevel(blackHoleCourier, level, tapper<CourierState>((state) => {
        const off = wanted[index]! - state.observatory!.value;
        if (Math.abs(off) >= 10 * entry.step) return off > 0 ? "up" : "down";
        if (Math.abs(off) >= entry.step / 2) return off > 0 ? "right" : "left";
        if (tested) return null;
        tested = true;
        return "test";
      }), 90);
      won(result, entry.id);
      expect(result.stars).toBe(2);
      const idle = runArcadeLevel(blackHoleCourier, level, tapper<CourierState>(() => "test"), 30);
      expect(idle.verdict.status, entry.id).toBe("lost");
      expect(idle.state.tests).toBe(OBSERVATIONS);
    });
    expect(horizonKm(1)).toBeCloseTo(2.95, 2);
    expect(observe(OBSERVATION_LEVELS[2]!, 60).message).toMatch(/unstable/);
  });
});

describe("Planet Bakery", () => {
  /** The first mass and radius on a fine grid that fills the order. */
  function solve(level: number) {
    const recipe = RECIPES[level]!;
    const mass = massRange(recipe);
    const radius = radiusRange(recipe);
    let best: { mass: number; radius: number; away: number } | null = null;
    for (let r = radius.minimum; r <= radius.maximum; r += 0.01) {
      for (let m = mass.minimum; m <= mass.maximum * 1.0001; m *= mass.minimum === mass.maximum ? 2 : 1.01) {
        // Take the answer in the middle of the band: away from every edge, so tapping near it still works.
        if ([0.985, 1, 1.015].every((k) => judgePlanet(level, mass.minimum === mass.maximum ? m : m * k, +r.toFixed(2)).problems.length === 0)) {
          const away = Math.abs(Math.log(m / mass.start)) + Math.abs(r - radius.start);
          if (!best || away < best.away) best = { mass: m, radius: +r.toFixed(2), away };
        }
      }
    }
    if (!best) throw new Error(`no planet for ${recipe.id}`);
    return best;
  }

  it("every order is baked with the keys alone on the first try, and six unchanged bakes lose", () => {
    RECIPES.forEach((recipe, level) => {
      const target = solve(level);
      let baked = false;
      const result = runArcadeLevel(planetBakery, level, tapper<BakeryState>((state) => {
        if (Math.abs(state.radius - target.radius) > 0.005) return state.radius < target.radius ? "bigger" : "smaller";
        if (massRange(recipe).minimum !== massRange(recipe).maximum && Math.abs(Math.log(state.mass / target.mass)) > 0.012) return state.mass < target.mass ? "heavier" : "lighter";
        if (baked) return null;
        baked = true;
        return "bake";
      }), 90);
      won(result, recipe.id);
      expect(result.stars).toBe(3);
      const idle = runArcadeLevel(planetBakery, level, tapper<BakeryState>(() => "bake"), 30);
      expect(idle.verdict.status, recipe.id).toBe("lost");
      expect(idle.state.bakes).toBe(BAKES);
    });
  });

  it("drags up for mass and across for size; gravity, density and the jump follow", () => {
    let state = createBakery(0);
    state = stepBakery(state, input([POINTER_DOWN], [], { x: 300, y: 300, down: true }), 1 / 60, 0);
    state = stepBakery(state, input([], [], { x: 301, y: 200, down: true }), 1 / 60, 0);
    expect(state.mass).toBeCloseTo(Math.exp(0.7), 1);
    expect(state.radius).toBe(1);
    const { planet } = judgePlanet(0, 1, 1);
    expect(planet.surfaceGravity).toBeCloseTo(9.82, 1);
    expect(jumpHeight(planet)).toBeCloseTo(0.2, 2);
  });
});

describe("Solar System Builder", () => {
  /** Settings that meet each level's targets, worked out from Kepler's third law and vis-viva. */
  const circle = (years: number, suns = 1) => Math.cbrt(suns * years ** 2);
  const EARTH_SPEED = 29.7847;
  const comet = (years: number) => EARTH_SPEED * Math.sqrt(2 - 1 / circle(years));
  const ANSWERS: readonly (readonly number[])[] = [[circle(1)], [circle(0.35)], [circle(2)], [4], [0.25], [comet(8)], [comet(3)], [circle(2), circle(3)], [circle(5.93)], [circle(0.5, 2), circle(1, 2), circle(4, 2)]];

  it("every system is built with the keys alone on the first run", { timeout: 60_000 }, () => {
    SYSTEM_LEVELS.forEach((entry, level) => {
      const answer = ANSWERS[level]!;
      expect(runSystem(level, answer.map((value, i) => tidy(entry.controls[i]!, value))).problems, entry.id).toEqual([]);
      let ran = false;
      const result = runArcadeLevel(solarSystemBuilder, level, tapper<SystemState>((state) => {
        const wrong = answer.findIndex((value, i) => (entry.controls[i]!.kind === "speed" ? Math.abs(state.values[i]! - value) > 0.011 : Math.abs(state.values[i]! / value - 1) > 0.004));
        if (wrong >= 0) {
          if (wrong !== state.selected) return "next";
          return state.values[wrong]! < answer[wrong]! ? "more" : "less";
        }
        if (ran) return null;
        ran = true;
        return "run";
      }), 120);
      won(result, entry.id);
      expect(result.stars).toBe(3);
    });
  });

  it("running a system untouched never meets its targets, and the runs run out", { timeout: 60_000 }, () => {
    SYSTEM_LEVELS.forEach((entry, level) => {
      expect(runSystem(level, createSystem(level).values).problems.length, entry.id).toBeGreaterThan(0);
    });
    SYSTEM_LEVELS.forEach((entry, level) => {
      const idle = runArcadeLevel(solarSystemBuilder, level, tapper<SystemState>((state) => (state.run && !state.run.done ? null : "run")), 90);
      expect(idle.verdict.status, entry.id).toBe("lost");
      expect(idle.state.runs).toBe(entry.runs);
    });
  });

  it("measures years that follow Kepler, and drags a planet or picks another", () => {
    expect(runSystem(0, [1]).years[0]).toBeCloseTo(1, 2);
    expect(runSystem(3, [4]).years[0]).toBeCloseTo(0.5, 2);
    expect(runSystem(5, [42]).years[0]).toBeNull();
    const spot = controlSpot(7, createSystem(7).values, 1);
    let state = createSystem(7);
    state = stepSystem(state, input([POINTER_DOWN], [], { ...spot, down: true }), 1 / 60, 7);
    expect(state.selected).toBe(1);
    state = stepSystem(state, input([], [], { x: spot.x - 50, y: spot.y, down: true }), 1 / 60, 7);
    expect(state.values[1]).toBeCloseTo(3 * Math.exp(-0.2), 2);
    expect(state.values[0]).toBe(1);
  });
});
