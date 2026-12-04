import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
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
} from "../../src/features/arcade-games/satelliteJuggler";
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
} from "../../src/features/arcade-games/eclipseChaser";
import { MOON_PERIGEE } from "../../src/physics/astronomy";
import { BASE, COURIER_LEVELS, clockLag, HOLE, THRUST, beaconAt, blackHoleCourier, createCourier, deepestBeacon, stepCourier, toStage as courierStage, type CourierState } from "../../src/features/arcade-games/blackHoleCourier";
import { calculateHolePull } from "../../src/physics/astronomy";
import { GARDEN_LEVELS, PHOTOS, TIMELINE, createGarden, formatYears, judgeGarden, plotSpot, seedSpot, starGarden, stepGarden, timelineX, type GardenState } from "../../src/features/arcade-games/starGarden";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const DEG = Math.PI / 180;

describe("arcade catalog for the astronomy games", () => {
  it("lists the astronomy games made for the arcade", () => {
    expect(ARCADE_GAMES.filter((game) => game.worldId === "astronomy" && !isLiveArcadeGame(game.id)).map((game) => game.id).sort()).toEqual(["black-hole-courier", "eclipse-chaser", "rocket-builder", "satellite-juggler", "space-duel", "star-garden"]);
    expect(satelliteJuggler.levels).toHaveLength(10);
  });
});

describe("Satellite Juggler", () => {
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
    JUGGLER_LEVELS.forEach((entry, level) => {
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
    JUGGLER_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(satelliteJuggler, level, keyLauncher(level, entry.target, entry.id === "comet-chase" ? 8 : 0), 90);
      won(result, entry.id);
    });
  });

  it("the starting arrow never fills the order: it falls, flies off or misses the ring", () => {
    JUGGLER_LEVELS.forEach((entry, level) => {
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
    const input = (pointer: { x: number; y: number; down: boolean }, pressed: string[]) => ({ pointer, held: new Set<string>(), pressed: new Set(pressed), guess: null });
    let state = createGarden(0);
    const seed = seedSpot(0, 1);
    const plot = plotSpot(0, 2);
    state = stepGarden(state, input({ ...seed, down: true }, [POINTER_DOWN]), 1 / 60, 0);
    state = stepGarden(state, input({ ...plot, down: true }, []), 1 / 60, 0);
    state = stepGarden(state, input({ ...plot, down: false }, [POINTER_UP]), 1 / 60, 0);
    expect(state.plots).toEqual([null, null, 1]);
    state = stepGarden(state, input({ ...plot, down: true }, [POINTER_DOWN]), 1 / 60, 0);
    expect(state.plots).toEqual([null, null, null]);
    expect(starGarden.guess!.answer(createGarden(0), 0)).toEqual({ x: timelineX(1e10), y: TIMELINE.y });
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
});
