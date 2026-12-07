import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { ARCADE_TITLES } from "../../src/data/games/arcadeTitles";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import type { ArcadeGameDefinition, ArcadeInput } from "../../src/game-engine/arcade/arcadeTypes";
import { ARCADE_GAME_LOADERS } from "../../src/features/arcade-games/loaders";
import { FIELDS, PIN_MAX, PIN_MIN, TREBUCHET_BASE, pumpkinLauncher, throwOutcome, toStage as fieldToStage } from "../../src/features/games3d/pumpkin-launcher/rules";
import { BOUTS, CORD_LENGTH, RIMS, SIZES, bestStandingTime, fullPullStandingTime, myStandingTime, rivalStandingTime, spinningTopArena } from "../../src/features/games3d/spinning-top-arena/rules";
import { BASE_X, SITES, netMoment, predictDrop, skyCraneStacker } from "../../src/features/games3d/sky-crane-stacker/rules";
import { STALLS, createStall, slingToss, stepStall, toStage as stallToStage, topReleaseLanding } from "../../src/features/games3d/sling-toss/rules";
import { JOBS, PULLEY_EFFICIENCY, batteryFor, fewestSegments, pulleyPals } from "../../src/features/games3d/pulley-pals/rules";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const NO_INPUT: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };

describe("arcade catalog for the mechanics games", () => {
  it("matches every loaded game's id, title, world, host, theme and level count, and the title index", async () => {
    // The 3D games are checked the same way in tests/quality/games3d.test.ts.
    for (const entry of ARCADE_GAMES.filter((game) => !game.engine)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const definition: ArcadeGameDefinition<any> = await ARCADE_GAME_LOADERS[entry.id]!();
      expect(definition.id).toBe(entry.id);
      expect(definition.title).toBe(entry.title);
      expect(definition.worldId).toBe(entry.worldId);
      expect(definition.host).toBe(entry.host);
      expect(definition.theme).toBe(entry.theme);
      expect(definition.levels).toHaveLength(entry.levelCount);
      expect(definition.science.assumptions.length).toBeGreaterThan(80);
      // Games moved from the playground keep their world catalog entry (now pointing at the arcade); every other
      // arcade title comes from the small first-visit title index, or from its lab for a flagship's arcade version.
      expect(findCatalogEntry(entry.id)).toMatchObject({ title: entry.title, path: entry.path });
      expect(ARCADE_TITLES[entry.id]).toBe(entry.title);
    }
    // Tank Duel and the three Phase 13 flagships have world catalog entries, so their titles live there.
    const inWorldCatalog = ["egg-crash-buddies", "sensor-spy-robot", "skate-park", "water-balloon-fight", "basketball-challenge", "tennis-physics", "isotope-puzzle", "fossil-detective", "star-furnace", "reactor-operator", "pirate-cargo-ship", "pipe-puzzle", "flight-simulator", "submarine-explorer", "paper-plane-contest", "opera-glass-smash", "bottle-band", "bat-night-hunt", "surf-the-wave", "doppler-chase", "star-spotter", "kaleidoscope-studio", "laser-heist", "rainbow-painter", "shadow-puppets", "ice-cream-rescue", "hot-air-balloon-race", "penguin-igloo", "material-detective", "ice-palace-keeper", "molecule-mosh-pit", "dynamo-disco", "circuit-builder", "electric-detective", "balloon-static-party", "light-up-the-city", "bike-downhill", "rolling-race", "roller-coaster", "domino-rally", "space-hockey", "treehouse-bridges", "sky-crane-stacker", "snooker", "tank-duel", "rocket-builder", "magnetic-pull", "space-duel"];
    expect(Object.keys(ARCADE_TITLES).sort()).toEqual(ARCADE_GAMES.filter((game) => !inWorldCatalog.includes(game.id)).map((game) => game.id).sort());
    expect(ARCADE_GAMES.filter((game) => game.worldId === "mechanics" && !game.engine).map((game) => game.id)).toEqual([]);
  });
});

describe("Pumpkin Launcher", () => {
  const dt = pumpkinLauncher.timing.fixedTimeStepSeconds;
  /** A counterweight and pin that knock over this fort, found with the game's own throw. */
  function aimFor(level: number, fort: number): { weight: number; pin: number; x: number } {
    for (let weight = 0; weight < FIELDS[level]!.weights.length; weight += 1) {
      for (let pin = PIN_MIN; pin <= PIN_MAX; pin += Math.PI / 720) {
        const outcome = throwOutcome(level, weight, pin, dt);
        if (outcome.hitFort === fort) return { weight, pin, x: outcome.x };
      }
    }
    throw new Error(`No throw hits fort ${fort} on level ${level}`);
  }
  const pinPointer = (pin: number) => fieldToStage(5 * Math.cos(pin), TREBUCHET_BASE.pivotHeight + 5 * Math.sin(pin));

  it("every field can be won with no wasted pumpkins, by choosing weight and pin for each fort", () => {
    FIELDS.forEach((field, level) => {
      const aims = field.forts.map((_, fort) => aimFor(level, fort));
      let armed = false;
      const result = runArcadeLevel(pumpkinLauncher, level, (_t, state) => {
        if (state.phase !== "ready") return {};
        const aim = aims[state.knocked.findIndex((done) => !done)]!;
        if (state.weightIndex !== aim.weight) return { press: [state.weightIndex < aim.weight ? "heavier" : "lighter"] };
        if (!armed || Math.abs(state.pin - aim.pin) > 1e-9) {
          armed = true;
          return { pointer: { ...pinPointer(aim.pin), down: true } };
        }
        armed = false;
        return { pointer: { ...pinPointer(aim.pin), down: false }, press: ["fire"] };
      }, 200);
      won(result, field.id);
      expect(result.stars).toBe(2);
    });
  });

  it("every field is also won with the keyboard alone: ↑ ↓ weight, hold ← → to move the pin, Space fires", () => {
    FIELDS.forEach((field, level) => {
      const aims = field.forts.map((_, fort) => aimFor(level, fort));
      const result = runArcadeLevel(pumpkinLauncher, level, (_t, state) => {
        if (state.phase !== "ready") return {};
        const fort = state.knocked.findIndex((done) => !done);
        const aim = aims[fort]!;
        if (state.weightIndex !== aim.weight) return { press: [state.weightIndex < aim.weight ? "heavier" : "lighter"] };
        // Fire as soon as the pin, moved a key-step at a time towards the found aim, would knock this fort over.
        if (throwOutcome(level, state.weightIndex, state.pin, dt).hitFort === fort) return { press: ["fire"] };
        return { held: [state.pin < aim.pin ? "pin-up" : "pin-down"] };
      }, 300);
      won(result, field.id);
    });
  });

  it("aiming the same way every time with the lightest weight and a steep pin runs out of pumpkins", () => {
    FIELDS.forEach((field, level) => {
      const result = runArcadeLevel(pumpkinLauncher, level, (_t, state) => {
        if (state.phase !== "ready") return {};
        if (state.weightIndex > 0) return { press: ["lighter"] };
        return state.pin < PIN_MAX - 1e-9 ? { held: ["pin-up"] } : { press: ["fire"] };
      }, 200);
      expect(result.verdict.status, field.id).toBe("lost");
    });
  });

  it("gives a bonus star for guessing where the first pumpkin lands", () => {
    const aim = aimFor(0, 0);
    const guess = fieldToStage(aim.x, 0);
    let armed = false;
    const result = runArcadeLevel(pumpkinLauncher, 0, (_t, state) => {
      if (state.phase !== "ready") return {};
      if (!armed) { armed = true; return { pointer: { ...pinPointer(aim.pin), down: true } }; }
      return { pointer: { ...pinPointer(aim.pin), down: false }, press: ["fire"] };
    }, 60, guess);
    expect(result.stars).toBe(3);
  });
});

describe("Spinning Top Arena", () => {
  const best = (level: number) => {
    const bout = BOUTS[level]!;
    let choice = { rim: 0, size: 0, time: -1 };
    RIMS.forEach((_, rim) => SIZES.forEach((__, size) => {
      const time = fullPullStandingTime(bout, rim, size);
      if (time > choice.time) choice = { rim, size, time };
    }));
    return choice;
  };
  const playDesign = (level: number, rim: number, size: number, pullUntil = CORD_LENGTH) =>
    runArcadeLevel(spinningTopArena, level, (_t, state) => {
      if (state.phase === "design") {
        if (state.rim !== rim) return { press: ["rim"] };
        if (state.size !== size) return { press: ["size"] };
        return { held: ["pull"] };
      }
      if (state.phase === "pulling") return state.pulled < pullUntil ? { held: ["pull"] } : {};
      return {};
    }, 400);

  it("every bout is won with three stars by the best design, which beats the rival", () => {
    BOUTS.forEach((bout, level) => {
      const choice = best(level);
      expect(choice.time).toBeCloseTo(bestStandingTime(bout), 9);
      const result = playDesign(level, choice.rim, choice.size);
      won(result, bout.id);
      expect(result.stars).toBe(3);
      expect(myStandingTime(result.state, level)).toBeCloseTo(choice.time, 0);
    });
  });

  it("from bout 2 on, some designs lose: the design matters", () => {
    BOUTS.slice(1).forEach((bout) => {
      const rival = rivalStandingTime(bout);
      const losers = RIMS.flatMap((_, rim) => SIZES.map((__, size) => fullPullStandingTime(bout, rim, size))).filter((time) => time < rival);
      expect(losers.length, bout.id).toBeGreaterThan(0);
    });
    // The worst design really loses in the game, not only on paper.
    const worst = { rim: 2, size: 0 };
    expect(playDesign(1, worst.rim, worst.size).verdict.status).toBe("lost");
  });

  it("a half pull gives less spin and loses the first bout's tougher rematch", () => {
    const half = playDesign(1, best(1).rim, best(1).size, CORD_LENGTH / 2);
    expect(half.verdict.status).toBe("lost");
    expect(half.verdict.message).toMatch(/Pull the cord all the way/);
  });
});

describe("Sky Crane Stacker", () => {
  it("every site is built without losing a block by letting go when the landing lines up", () => {
    SITES.forEach((site, level) => {
      if (site.seesaw) return;
      const result = runArcadeLevel(skyCraneStacker, level, (_t, state) => {
        if (state.hooked === null) return {};
        const target = state.tower.length === 0 ? BASE_X : state.tower[state.tower.length - 1]!.x;
        return Math.abs(predictDrop(state, level).x - target) < 0.05 ? { press: ["drop"] } : {};
      }, 600);
      won(result, site.id);
      expect(result.stars).toBe(3);
    });
  });

  it("the two classic mistakes (letting go at the end of the swing, or right overhead) lose from level 2 on", () => {
    SITES.forEach((site, level) => {
      if (site.seesaw) return;
      const atEnd = runArcadeLevel(skyCraneStacker, level, (_t, state) => (state.hooked !== null && Math.abs(state.swing.angularVelocity) < 0.05 ? { press: ["drop"] } : {}), 600);
      let side = 0;
      const overhead = runArcadeLevel(skyCraneStacker, level, (_t, state) => {
        const now = Math.sign(state.swing.angle);
        const crossing = state.hooked !== null && side !== 0 && now !== side;
        side = now;
        return crossing ? { press: ["drop"] } : {};
      }, 600);
      if (level === 0) {
        // The first site forgives them, but they still cost blocks.
        expect(atEnd.state.livesLost + overhead.state.livesLost).toBeGreaterThan(0);
      } else {
        expect(atEnd.verdict.status, `${site.id} at the end`).toBe("lost");
        expect(overhead.verdict.status, `${site.id} overhead`).toBe("lost");
      }
    });
  });

  /** Drops each block where it should come to rest, in metres from the pivot. */
  const placeAt = (level: number, spots: readonly number[]) =>
    runArcadeLevel(skyCraneStacker, level, (_t, state) => (state.hooked !== null && Math.abs(predictDrop(state, level).x - BASE_X - spots[state.hooked]!) < 0.05 ? { press: ["drop"] } : {}), 600);

  it("balances each see-saw when mass × distance cancels, and tips it when it does not", () => {
    for (const [id, good, bad] of [["see-saw", [2], [4]], ["two-to-balance", [2.8, 3.4], [1, -1]]] as const) {
      const level = SITES.findIndex((site) => site.id === id);
      const level11 = placeAt(level, good);
      won(level11, id);
      expect(Math.abs(netMoment(SITES[level]!, level11.state.tower))).toBeLessThanOrEqual(SITES[level]!.seesaw!.tolerance);
      const tipped = placeAt(level, bad);
      expect(tipped.verdict.status).toBe("lost");
      expect(tipped.verdict.message).toMatch(/end went down/);
    }
  });

  it("topples a tower whose heavy top hangs past the edge", () => {
    const level = SITES.findIndex((site) => site.id === "heavy-top");
    const result = runArcadeLevel(skyCraneStacker, level, (_t, state) => {
      if (state.hooked === null) return {};
      // Shift each storey 0.7 m further right: the light blocks stand, the heavy ones tip.
      const target = BASE_X + 0.7 * state.tower.length;
      return Math.abs(predictDrop(state, level).x - target) < 0.05 ? { press: ["drop"] } : {};
    }, 300);
    expect(result.state.livesLost).toBeGreaterThan(0);
    expect(result.state.message).toMatch(/centre of mass|Missed/);
  });
});

describe("Sling Toss Festival", () => {
  /** Releasing now would land in a basket: look ahead with the game's own steps. */
  function releaseScores(state: ReturnType<typeof createStall>, level: number): boolean {
    let probe = stepStall(state, NO_INPUT, slingToss.timing.fixedTimeStepSeconds, level);
    const before = probe.filled.filter(Boolean).length;
    for (let i = 0; i < 2000 && probe.phase === "flying"; i += 1) probe = stepStall(probe, NO_INPUT, slingToss.timing.fixedTimeStepSeconds, level);
    return probe.filled.filter(Boolean).length > before;
  }

  it("every stall is won with no missed bags by letting go when the throw would land", () => {
    STALLS.forEach((stall, level) => {
      const result = runArcadeLevel(slingToss, level, (_t, state) => {
        if (state.phase === "settling") return {};
        if (state.phase === "idle") return { held: ["whirl"] };
        if (state.phase === "whirling") return state.spin > 2 && releaseScores(state, level) ? {} : { held: ["whirl"] };
        return {};
      }, 300);
      won(result, stall.id);
      expect(result.stars).toBe(2);
    });
  });

  it("letting go after a quarter turn misses every time", () => {
    STALLS.forEach((stall, level) => {
      const result = runArcadeLevel(slingToss, level, (_t, state) => {
        if (state.phase === "idle") return { held: ["whirl"] };
        if (state.phase === "whirling") return state.angle > -Math.PI ? { held: ["whirl"] } : {};
        return {};
      }, 300);
      expect(result.verdict.status, stall.id).toBe("lost");
    });
  });

  it("the guess answer is a top-of-circle throw at full speed, which flies straight forward", () => {
    const stall = STALLS[0]!;
    const landing = topReleaseLanding(stall);
    const start = createStall(0);
    expect(slingToss.guess!.answer(start, 0)).toEqual(stallToStage(landing.x, 0));
    // Released at the top, it moves horizontally at ω r: x = x₀ + ω r √(2 y₀ / g).
    expect(landing.x).toBeCloseTo(2 + stall.maxSpin * 0.9 * Math.sqrt((2 * 2.5) / 9.80665), 9);
  });
});

describe("Pulley Pals", () => {
  const play = (level: number, choose: (fewest: number) => number) =>
    runArcadeLevel(pulleyPals, level, (_t, state) => {
      const crate = JOBS[level]!.crates[state.crate];
      if (!crate || state.slide > 0) return {};
      const want = choose(fewestSegments(crate.mass));
      if (state.lift === 0 && state.segments !== want) return { press: [state.segments < want ? "more" : "fewer"] };
      return { held: ["pull"] };
    }, 600);

  it("every job is done with three stars by using the fewest pulleys that work", () => {
    JOBS.forEach((job, level) => {
      const result = play(level, (fewest) => fewest);
      won(result, job.id);
      expect(result.stars).toBe(3);
      expect(result.state.battery).toBeGreaterThan(0);
    });
  });

  it("an extra pulley on every crate flattens the battery whenever the budget is tighter than one pulley's waste", () => {
    JOBS.forEach((job, level) => {
      const canAdd = job.crates.every((crate) => fewestSegments(crate.mass) < 4);
      if (!canAdd || job.slack >= 1 / PULLEY_EFFICIENCY) return;
      const result = play(level, (fewest) => fewest + 1);
      expect(result.verdict.status, job.id).toBe("lost");
    });
  });

  it("too few pulleys: Pip strains and the crate does not move", () => {
    const level = JOBS.findIndex((job) => job.id === "heavy-box");
    const result = runArcadeLevel(pulleyPals, level, () => ({ held: ["pull"] }), 20);
    expect(result.verdict.status).toBe("playing");
    expect(result.state.straining).toBe(true);
    expect(result.state.lift).toBe(0);
    expect(result.state.battery).toBeCloseTo(batteryFor(JOBS[level]!), 9);
  });
});
