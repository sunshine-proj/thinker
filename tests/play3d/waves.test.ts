import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../src/game-engine/play3d/arcadeTypes";
import {
  BREATH_SECONDS,
  GLASS_LEVELS,
  SLIDER as GLASS_SLIDER,
  createGlasses,
  glassSpot,
  type GlassState,
  operaGlassSmash,
  sliderX as glassSliderX,
  stepGlasses,
} from "../../src/features/games3d/opera-glass-smash/rules";
import { HUSH_LEVELS, PANEL, QUIET, createHush, crestPoint, monsterHush, soundAtCradle, stepHush, totalRoar, upcomingRoar } from "../../src/features/games3d/monster-hush/rules";
import { DELIVERIES, MEDIUM_BUTTONS, SLIDER as WHALE_SLIDER, SONGS, goodPitches, sliderX as whaleSliderX, songProblem, spySpot, whalePost, GAP as WHALE_GAP } from "../../src/features/games3d/whale-post/rules";
import { BAR_Y, SHOW_LEVELS, SHOWS, ballX, bobY, createShow, hintsFor, lengthOf, pendulumWaveShow, stepShow, workingSwings } from "../../src/features/games3d/pendulum-wave-show/rules";
import { CHECKS, JAR, SONGS as JAR_SONGS, bottleBand, createBand, inTune, jarX, stepBand, waterForNote, waterY, type BandState } from "../../src/features/games3d/bottle-band/rules";
import { E4_HZ, LINEAR_DENSITY, STRING_LENGTH, STRING_ROUNDS, stringProblem } from "../../src/features/games3d/bottle-band/strings";
import { HUNTS, MISSES_ALLOWED, RULER, answerFor, batNightHunt, createBat, huntOf, rulerX, stepBat, type BatState } from "../../src/features/games3d/bat-night-hunt/rules";
import { AMPLITUDE, FREQUENCY, POOLS, RIDES, createSurf, judgeWaves, knobSpot, stepSurf, surfTheWave, type SurfState } from "../../src/features/games3d/surf-the-wave/rules";
import { ARROW, CASES, TRIES, answerSpeed, arrowX, createDoppler, dopplerChase, matches, stepDoppler, vanSpeed, type Chase, type DopplerState, type Match } from "../../src/features/games3d/doppler-chase/rules";
import { MAX_PUSHES, SWING_LEVELS, createSwing, fewestPushes } from "../../src/features/games3d/opera-glass-smash/swing";
import { operaGlassSmash3D } from "../../src/features/games3d/opera-glass-smash/game";
import { dopplerChase3D } from "../../src/features/games3d/doppler-chase/game";
import { swingSeat } from "../../src/features/games3d/opera-glass-smash/rules";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { addPhasors } from "../../src/physics/waves";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const NO_INPUT: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
const queue = (presses: readonly string[]) => {
  let index = 0;
  return (): ArcadePlanStep => (index < presses.length ? { press: [presses[index++] as string] } : {});
};

/** Taps an action once, on every other step, so that each tap counts as a new press. */
function tapper<State>(choose: (state: State, time: number) => string | null) {
  let rest = false;
  return (time: number, state: State): ArcadePlanStep => {
    rest = !rest;
    if (!rest) return {};
    const id = choose(state, time);
    // A hold action reaches the rules as held, a one-shot as pressed.
    return id ? { held: [id], press: [id] } : {};
  };
}

describe("arcade catalog for the waves games", () => {
  const rules = [operaGlassSmash, monsterHush, whalePost, pendulumWaveShow, bottleBand, batNightHunt, surfTheWave, dopplerChase];

  it("lists the eight waves games, all in 3D, with ten or more levels", () => {
    const listed = ARCADE_GAMES.filter((game) => game.worldId === "waves");
    expect(listed.map((game) => game.id).sort()).toEqual(rules.map((game) => game.id).sort());
    expect(ARCADE_GAMES.filter((game) => game.worldId === "waves").every((game) => game.engine === "3d")).toBe(true);
    for (const game of rules) {
      expect(game.levels.length, game.id).toBeGreaterThanOrEqual(10);
      expect(listed.find((entry) => entry.id === game.id)!.levelCount, game.id).toBe(game.levels.length);
      expect(GAME_3D_LOADERS[game.id], game.id).toBeDefined();
    }
  });
});

describe("Opera Glass Smash", () => {
  /** Drags the note slider to `pitch`, lets go, then holds Sing. */
  function singer(pitch: number) {
    let step = 0;
    return (): ArcadePlanStep => {
      step += 1;
      if (step === 1) return { pointer: { x: glassSliderX(pitch), y: GLASS_SLIDER.y, down: true }, press: [POINTER_DOWN] };
      if (step === 2) return { pointer: { x: glassSliderX(pitch), y: GLASS_SLIDER.y, down: false }, press: [POINTER_UP] };
      return { held: ["sing"] };
    };
  }

  it("every glass breaks by singing its own note, using less than half the breath", () => {
    GLASS_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(operaGlassSmash, level, singer(entry.target.naturalHz), 20);
      won(result, entry.id);
      expect(result.state.breathUsed).toBeLessThan(BREATH_SECONDS / 2);
      expect(result.stars).toBe(2);
    });
  });

  it("every glass also breaks with the keyboard alone: ← → to the note (held, then tapped), then hold Space", () => {
    GLASS_LEVELS.forEach((entry, level) => {
      let tick = 0;
      const result = runArcadeLevel(
        operaGlassSmash,
        level,
        (_t, state): ArcadePlanStep => {
          tick += 1;
          const off = entry.target.naturalHz - state.pitch;
          if (Math.abs(off) < 0.5) return { held: ["sing"] };
          // Hold while far away; near the note, tap (one hertz a tap) so it lands exactly.
          if (Math.abs(off) < 25 && tick % 2 === 0) return {};
          return { held: [off > 0 ? "higher" : "lower"] };
        },
        60,
      );
      won(result, entry.id);
    });
  });

  it("a note 15 Hz off never breaks the glass, and the breath runs out", () => {
    GLASS_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(operaGlassSmash, level, singer(entry.target.naturalHz + 15), 20);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.broken.some(Boolean)).toBe(false);
      expect(result.state.peaks[0]).toBeLessThan(0.9);
    });
  });

  it("singing Grandma's glass's note breaks it, and you lose", () => {
    GLASS_LEVELS.forEach((entry, level) => {
      for (const keep of entry.keep) {
        const result = runArcadeLevel(operaGlassSmash, level, singer(keep.naturalHz), 20);
        expect(result.verdict.status, `${entry.id} / ${keep.name}`).toBe("lost");
        expect(result.state.broken[0]).toBe(false);
      }
    });
  });

  it("a tapped glass rings at its own note and then dies away; the guess answer is the glass's note", () => {
    const spot = glassSpot(2, 0);
    let state = stepGlasses(createGlasses(2), { ...NO_INPUT, pointer: { x: spot.x, y: spot.y - 80, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 2);
    const rung = state.wobbles[0]!;
    expect(Math.hypot(rung.re, rung.im)).toBeGreaterThan(0);
    for (let i = 0; i < 300; i += 1) state = stepGlasses(state, NO_INPUT, 1 / 60, 2);
    expect(Math.hypot(state.wobbles[0]!.re, state.wobbles[0]!.im)).toBeLessThan(Math.hypot(rung.re, rung.im) * 0.05);
    expect(operaGlassSmash.guess!.answer(state, 2)).toEqual({ x: glassSliderX(660), y: GLASS_SLIDER.y });
    const guessed = runArcadeLevel(operaGlassSmash, 2, singer(660), 20, { x: glassSliderX(650), y: GLASS_SLIDER.y });
    expect(guessed.stars).toBe(3);
  });

  it("Lower and Higher move the note one hertz per tap", () => {
    let state = createGlasses(0);
    state = stepGlasses(state, { ...NO_INPUT, held: new Set(["higher"]) }, 1 / 60, 0);
    state = stepGlasses(state, NO_INPUT, 1 / 60, 0);
    expect(state.pitch).toBe(GLASS_LEVELS[0]!.startPitch + 1);
  });
});

describe("Opera Glass Smash on the swing", () => {
  const first = GLASS_LEVELS.length;
  /** Presses Push (or Brake) each time the swing passes the bottom: Space and B alone. */
  const timed = (brake: boolean) => {
    let before: number | null = null;
    return (_time: number, state: GlassState): ArcadePlanStep => {
      const angle = state.swing!.angle;
      const crossed = before !== null && Math.sign(angle) !== Math.sign(before);
      before = angle;
      const id = brake ? "brake" : "sing";
      return crossed ? { held: [id], press: [id] } : {};
    };
  };

  it("every swing level is won by keyboard with pushes timed at the bottom, for three stars", () => {
    SWING_LEVELS.forEach((spec, index) => {
      const result = runArcadeLevel(operaGlassSmash, first + index, timed(spec.brake), 300);
      won(result, spec.id);
      expect(result.stars, spec.id).toBe(3);
      expect(result.state.swing!.pushes).toBeLessThanOrEqual(fewestPushes(spec) + 2);
    });
  });

  it("badly timed pushes, made where the swing hardly moves, run out", () => {
    let before = 0;
    const result = runArcadeLevel(
      operaGlassSmash,
      first + 8,
      (_time, state) => {
        const speed = state.swing!.angularVelocity;
        const turned = Math.sign(speed) !== Math.sign(before);
        before = speed;
        return turned ? { held: ["sing"] } : {};
      },
      300,
    );
    expect(result.verdict.status).toBe("lost");
    expect(result.state.swing!.pushes).toBe(MAX_PUSHES);
  });

  it("a tap on the rider pushes, or brakes on a stopping level, and the buttons fit the level", () => {
    for (const [index, spec] of SWING_LEVELS.slice(0, 3).entries()) {
      let state = createGlasses(first + index);
      for (let i = 0; i < 30; i += 1) state = stepGlasses(state, NO_INPUT, 1 / 60, first + index);
      const before = Math.abs(state.swing!.angularVelocity);
      const seat = swingSeat(state.swing!.angle);
      state = stepGlasses(state, { ...NO_INPUT, pointer: { ...seat, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, first + index);
      expect(state.swing!.pushes).toBe(1);
      if (spec.brake) expect(Math.abs(state.swing!.angularVelocity)).toBeLessThan(before);
    }
    const offered = (level: number) => ["lower", "higher", "sing", "brake"].filter((id) => operaGlassSmash3D.available!(createGlasses(level), id));
    expect(offered(0)).toEqual(["lower", "higher", "sing"]);
    expect(offered(first)).toEqual(["sing"]);
    expect(offered(first + 2)).toEqual(["sing", "brake"]);
    expect(operaGlassSmash3D.actionLabel!({ ...createGlasses(first), swing: createSwing(SWING_LEVELS[0]!) }, "sing")).toBe("Push");
    expect(operaGlassSmash.guess!.applies!(first)).toBe(false);
  });
});

describe("Monster Hush", () => {
  /** Keeps the hush wave's crest on the trough of the roar arriving now (an ideal, instant player). */
  function husher() {
    let started = false;
    return (time: number, _state: unknown, level: number): ArcadePlanStep => {
      const roar = totalRoar(level, time);
      const target = crestPoint({ amplitude: roar.amplitude, phase: roar.phase + Math.PI });
      if (!started) {
        started = true;
        return { pointer: { ...target, down: true }, press: [POINTER_DOWN] };
      }
      return { pointer: { ...target, down: true } };
    };
  }

  it("every level is won with the baby fast asleep by keeping the hush wave opposite the roar", () => {
    HUSH_LEVELS.forEach((entry, level) => {
      const plan = husher();
      const result = runArcadeLevel(monsterHush, level, (time, state) => plan(time, state, level), entry.duration + 1);
      won(result, entry.id);
      expect(result.state.sleep, entry.id).toBeGreaterThan(0.75);
      expect(result.stars).toBe(2);
    });
  });

  it("every level is also won with the keyboard alone, holding ← → for timing and ↑ ↓ for size", () => {
    HUSH_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(
        monsterHush,
        level,
        (time, state): ArcadePlanStep => {
          const roar = totalRoar(level, time);
          const phase = Math.atan2(Math.sin(roar.phase + Math.PI - state.horn.phase), Math.cos(roar.phase + Math.PI - state.horn.phase));
          const size = roar.amplitude - state.horn.amplitude;
          const held: string[] = [];
          // "Later" moves the wave's phase backwards.
          if (Math.abs(phase) > 0.05) held.push(phase > 0 ? "earlier" : "later");
          if (Math.abs(size) > 0.03) held.push(size > 0 ? "bigger" : "smaller");
          return { held };
        },
        entry.duration + 1,
      );
      won(result, entry.id);
    });
  });

  it("leaving the horn as it starts wakes the baby on every level", () => {
    HUSH_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(monsterHush, level, () => ({}), entry.duration + 1);
      expect(result.verdict.status, entry.id).toBe("lost");
    });
  });

  it("a hush wave in step with the roar makes it louder (constructive interference)", () => {
    const state = { ...createHush(0), horn: totalRoar(0, 10) };
    expect(soundAtCradle(state, 0, 10)).toBeCloseTo(2 * totalRoar(0, 10).amplitude, 9);
    const cancel = { ...createHush(0), horn: { amplitude: totalRoar(0, 10).amplitude, phase: totalRoar(0, 10).phase + Math.PI } };
    expect(soundAtCradle(cancel, 0, 10)).toBeLessThan(1e-9);
  });

  it("two monsters half a wavelength apart already cancel each other", () => {
    const level = HUSH_LEVELS.findIndex((entry) => entry.id === "hushing-each-other");
    expect(totalRoar(level, 7).amplitude).toBeLessThan(QUIET);
    expect(totalRoar(level, 17).amplitude).toBeGreaterThan(0.8);
  });

  it("the guess answer is the dip of the coming roar, and the keys change timing and size", () => {
    const roar = upcomingRoar(0, 0);
    const answer = monsterHush.guess!.answer(createHush(0), 0);
    expect(answer).toEqual(crestPoint({ amplitude: roar.amplitude, phase: roar.phase + Math.PI }));
    expect(answer.y).toBeCloseTo(PANEL.mid - 0.8 * PANEL.scale, 9);
    let state = createHush(0);
    for (let i = 0; i < 60; i += 1) state = stepHush(state, { ...NO_INPUT, held: new Set(["bigger"]) }, 1 / 60, 0);
    expect(state.horn.amplitude).toBeCloseTo(0.8 + 0.6, 6);
    const two = HUSH_LEVELS.findIndex((entry) => entry.id === "two-monsters");
    expect(upcomingRoar(two, 0).amplitude).toBeCloseTo(addPhasors(HUSH_LEVELS[two]!.monsters.map(() => ({ amplitude: 0.7, phase: 0 }))).amplitude * Math.abs(Math.cos(Math.PI * 0.8 / (343 / 110))), 6);
  });
});

describe("Whale Post", () => {
  /** Picks the medium, drags the slider to `pitch`, lets go and sings once. */
  function whale(pitch: number, medium?: "water" | "air") {
    const steps: ArcadePlanStep[] = [];
    if (medium) steps.push({ pointer: { ...MEDIUM_BUTTONS[medium], down: true }, press: [POINTER_DOWN] }, { pointer: { ...MEDIUM_BUTTONS[medium], down: false }, press: [POINTER_UP] });
    steps.push({ pointer: { x: whaleSliderX(pitch), y: WHALE_SLIDER.y, down: true }, press: [POINTER_DOWN] }, { pointer: { x: whaleSliderX(pitch), y: WHALE_SLIDER.y, down: false }, press: [POINTER_UP] }, { press: ["sing"] });
    return () => steps.shift() ?? {};
  }
  const middle = (level: number) => {
    const good = goodPitches(level);
    return good[Math.floor(good.length / 2)]!;
  };

  it("every delivery arrives with the first song at a pitch in the working band", () => {
    expect(DELIVERIES.map((_, level) => [goodPitches(level)[0], goodPitches(level).at(-1)])).toEqual([
      [20, 465], [20, 233], [376, 2000], [327, 730], [20, 247], [20, 299], [542, 2000], [20, 2000], [80, 150], [311, 354],
    ]);
    DELIVERIES.forEach((delivery, level) => {
      const result = runArcadeLevel(whalePost, level, whale(middle(level), delivery.media.length > 1 ? "water" : undefined), 10);
      won(result, delivery.id);
      expect(result.state.songs).toBe(1);
      expect(result.stars).toBe(2);
    });
  });

  it("every delivery also arrives with the keyboard alone: M for water, ← → for the note, Space to sing", () => {
    DELIVERIES.forEach((delivery, level) => {
      let sung = false;
      const result = runArcadeLevel(
        whalePost,
        level,
        (_t, state): ArcadePlanStep => {
          if (sung) return {};
          if (delivery.media.length > 1 && state.medium !== "water") return { press: ["medium"] };
          if (songProblem(level, state.pitch, state.medium) === null) {
            sung = true;
            return { press: ["sing"] };
          }
          return { press: [state.pitch < middle(level) ? "higher" : "lower"] };
        },
        30,
      );
      won(result, delivery.id);
      expect(result.state.songs).toBe(1);
    });
  });

  it("explains each way a song can fail, and three failures lose", () => {
    expect(songProblem(0, 1500, "water")).toMatch(/Too faint/);
    expect(songProblem(1, 600, "water")).toMatch(/Missed/);
    expect(songProblem(2, 200, "water")).toMatch(/shark heard/);
    expect(songProblem(7, 300, "air")).toMatch(/Too slow/);
    const starting = DELIVERIES.map((delivery, level) => songProblem(level, delivery.startPitch, delivery.media[0]!));
    expect(starting.every((problem) => problem !== null)).toBe(true);
    DELIVERIES.forEach((delivery, level) => {
      const lost = runArcadeLevel(whalePost, level, queue(["sing", ...Array(120).fill("x"), "sing", ...Array(120).fill("x"), "sing"]), 10);
      expect(lost.verdict.status, delivery.id).toBe("lost");
      expect(lost.state.songs).toBe(SONGS);
    });
  });

  it("the same note has a shorter wave in air: a pitch that spreads through the gap in water may not in air", () => {
    const seagull = DELIVERIES.findIndex((delivery) => delivery.id === "seagull-cliff");
    expect(songProblem(seagull, 400, "air")).toMatch(/Missed/);
    expect(songProblem(seagull, 250, "air")).toBeNull();
    expect(whalePost.guess!.answer(whalePost.create(1), 1).x).toBeCloseTo(whaleSliderX(Math.sqrt(20 * 233)), 9);
  });
});

describe("Pendulum Wave Show", () => {
  /** Key presses that set every string from the level's start to the design, then Show. */
  function tuner(level: number, swings: readonly number[]) {
    const start = SHOW_LEVELS[level]!.start;
    const presses: string[] = [];
    swings.forEach((n, ball) => {
      if (ball > 0) presses.push("right");
      const change = n - start[ball]!;
      presses.push(...Array.from({ length: Math.abs(change) }, () => (change > 0 ? "shorter" : "longer")));
    });
    return queue([...presses, "show"]);
  }

  it("every show is won on the first try with the pictured design, running the full pendulum equation", () => {
    SHOW_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(pendulumWaveShow, level, tuner(level, entry.design), 30);
      won(result, entry.id);
      expect(result.state.shows).toBe(1);
      expect(result.stars).toBe(2);
    });
  });

  it("the starting strings never make the picture, and four failed shows lose", () => {
    SHOW_LEVELS.forEach((entry, level) => {
      expect(hintsFor(entry.start, level).some((hint) => hint !== "ok"), entry.id).toBe(true);
      const result = runArcadeLevel(pendulumWaveShow, level, queue(Array.from({ length: SHOWS }, () => ["show", ...Array(700).fill("x")]).flat()), 120);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.shows).toBe(SHOWS);
    });
  });

  it("hints point to a working string: more swings need a shorter string", () => {
    const hints = hintsFor([16, 16, 16, 16], 0);
    expect(hints[0]).toBe("ok");
    expect(hints[1]).not.toBe("ok");
    expect(workingSwings(0, 1)).toEqual([13, 15, 17, 19, 21, 23]);
    expect(workingSwings(SHOW_LEVELS.length - 1, 0)).toEqual([12, 24]);
    expect(lengthOf(12)).toBeCloseTo(4 * lengthOf(24), 9);
  });

  it("drags a ball to change its string, and the guess is the shortest string", () => {
    let state = createShow(0);
    const x = ballX(0, 2);
    state = stepShow(state, { ...NO_INPUT, pointer: { x, y: bobY(16), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepShow(state, { ...NO_INPUT, pointer: { x, y: bobY(20), down: true } }, 1 / 60, 0);
    expect(state.swings[2]).toBe(20);
    expect(bobY(20)).toBeLessThan(bobY(16));
    expect(bobY(16)).toBeGreaterThan(BAR_Y);
    const level = SHOW_LEVELS.findIndex((entry) => entry.id === "big-zigzag");
    expect(pendulumWaveShow.guess!.answer(createShow(level), level)).toEqual({ x: ballX(level, 4), y: bobY(22) });
  });
});

describe("Bottle Band", () => {
  const jarKeys = (level: number) => {
    const wanted = JAR_SONGS[level]!.notes.map((note) => Math.round(waterForNote(note.hz) * 10) / 10);
    return tapper<BandState>((state) => {
      const off = wanted[state.selected]! - state.water[state.selected]!;
      if (Math.abs(off) > 0.05) return off > 0 ? "more" : "less";
      return state.water.every((cm, index) => Math.abs(cm - wanted[index]!) < 0.05) ? "check" : "next";
    });
  };
  const stringKeys = (level: number) => {
    const round = level - JAR_SONGS.length;
    return tapper<BandState>((state) => {
      if (stringProblem(round, state.string!) === null) return "check";
      const goal = [LINEAR_DENSITY * (2 * STRING_LENGTH * E4_HZ) ** 2, STRING_LENGTH * (1 - 3 / 4), 1 / 3][round]!;
      return state.string!.value < goal ? "more" : "less";
    });
  };

  it("every song and string is tuned with the keyboard alone, first check, three stars", () => {
    bottleBand.levels.forEach((entry, level) => {
      const result = runArcadeLevel(bottleBand, level, level < JAR_SONGS.length ? jarKeys(level) : stringKeys(level), 200);
      won(result, entry.id);
      expect(result.stars, entry.id).toBe(3);
    });
  });

  it("six wrong checks end every level", () => {
    bottleBand.levels.forEach((entry, level) => {
      const result = runArcadeLevel(bottleBand, level, tapper(() => "check"), 5);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.checks).toBe(CHECKS);
    });
  });

  it("dragging pours a jar to the water's height, and listening plays yours then the wanted note", () => {
    let state = createBand(1);
    const x = jarX(1, 2);
    state = stepBand(state, { ...NO_INPUT, pointer: { x, y: waterY(2), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 1);
    state = stepBand(state, { ...NO_INPUT, pointer: { x, y: JAR.bottom - 12 * JAR.perCm, down: true } }, 1 / 60, 1);
    expect(state.selected).toBe(2);
    expect(state.water).toEqual([2, 2, 12]);
    for (let i = 0; i < 2; i += 1) state = stepBand(state, { ...NO_INPUT, pressed: new Set(["listen"]) }, 1 / 60, 1);
    expect(state.tones.at(-1)!.frequency).toBeCloseTo(JAR_SONGS[1]!.notes[2]!.hz, 6);
    expect(inTune(waterForNote(440), 440)).toBe(true);
    expect(STRING_ROUNDS).toHaveLength(3);
  });

  it("dragging the peg tightens the string", () => {
    const level = JAR_SONGS.length;
    let state = createBand(level);
    state = stepBand(state, { ...NO_INPUT, pointer: { x: 120, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, level);
    state = stepBand(state, { ...NO_INPUT, pointer: { x: 120, y: 200, down: true } }, 1 / 60, level);
    expect(state.string!.value).toBeCloseTo(80, 6);
  });
});

describe("Bat Night Hunt", () => {
  const hunter = (level: number) => {
    let clicked = -1;
    return tapper<BatState>((state) => {
      if (state.caught >= huntOf(level).moths.length) return null;
      if (clicked !== state.caught) {
        clicked = state.caught;
        return "click";
      }
      const off = answerFor(level, state.caught) - state.marker;
      if (Math.abs(off) <= huntOf(level).scale.within * 0.6) return "pounce";
      return off > 0 ? "farther" : "nearer";
    });
  };

  it("every hunt and echo puzzle is won with the keyboard alone without a miss", () => {
    HUNTS.forEach((entry, level) => {
      const result = runArcadeLevel(batNightHunt, level, hunter(level), 120);
      won(result, entry.id);
      expect(result.stars, entry.id).toBe(3);
    });
  });

  it("three misses end every hunt", () => {
    HUNTS.forEach((entry, level) => {
      const result = runArcadeLevel(batNightHunt, level, tapper(() => "pounce"), 5);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.misses).toBe(MISSES_ALLOWED);
    });
  });

  it("the echo puzzles use the speed of sound in that air, and the marker follows a drag", () => {
    expect(answerFor(10, 0)).toBeCloseTo(308.9, 0);
    expect(answerFor(11, 0)).toBeCloseTo(390.4, 0);
    expect(answerFor(12, 0)).toBeCloseTo(30, 0);
    let state = createBat(0);
    state = stepBat(state, { ...NO_INPUT, pointer: { x: rulerX(0, 12), y: RULER.y - 100, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.marker).toBeCloseTo(12, 1);
  });
});

describe("Surf the Wave", () => {
  const solution = (level: number): readonly [number, number] => {
    // The working setting nearest the start, so the fewest key presses reach it.
    let best: readonly [number, number] | null = null;
    let cost = Number.POSITIVE_INFINITY;
    for (let a = 10; a <= AMPLITUDE.maximum * 100; a += 1) {
      for (let f = 12; f <= FREQUENCY.maximum * 100; f += 1) {
        const here = Math.abs(a - 20) + Math.abs(f - 50);
        if (here < cost && judgeWaves(level, a / 100, f / 100) === "surfed") {
          best = [a / 100, f / 100];
          cost = here;
        }
      }
    }
    return best!;
  };

  it("every pool is surfed with the keyboard alone, first try", () => {
    POOLS.forEach((entry, level) => {
      const [amplitude, frequency] = solution(level);
      const result = runArcadeLevel(
        surfTheWave,
        level,
        tapper<SurfState>((state) => {
          if (Math.abs(state.amplitude - amplitude) > 0.004) return state.amplitude < amplitude ? "taller" : "lower";
          if (Math.abs(state.frequency - frequency) > 0.004) return state.frequency < frequency ? "faster" : "slower";
          return "surf";
        }),
        60,
      );
      won(result, entry.id);
      expect(result.stars).toBe(3);
    });
  });

  it("eight poor rides close the beach, and a monster wave wipes the surfer out", () => {
    POOLS.forEach((entry, level) => {
      const result = runArcadeLevel(surfTheWave, level, tapper(() => "surf"), 5);
      expect(result.verdict.status, entry.id).toBe("lost");
      expect(result.state.rides).toBe(RIDES);
    });
    const knob = knobSpot(0.2, 0.5);
    let state = stepSurf(createSurf(), { ...NO_INPUT, pointer: { ...knob, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepSurf(state, { ...NO_INPUT, pointer: { x: knob.x, y: knob.y - 200, down: true } }, 1 / 60, 0);
    expect(state.amplitude).toBe(AMPLITUDE.maximum);
    state = stepSurf(state, { ...NO_INPUT, pressed: new Set(["surf"]) }, 1 / 60, 0);
    expect(surfTheWave.verdict(state, 0).message).toMatch(/Wipeout/);
  });
});

describe("Doppler Chase", () => {
  const puzzle = (level: number) => {
    const goal = answerSpeed(CASES[level] as Match);
    return tapper<DopplerState>((state) => {
      if (state.drivingSince !== null || state.solved) return null;
      if (Math.abs(state.speed - goal) < 0.05) return "go";
      return state.speed < goal ? "faster" : "slower";
    });
  };
  /** Closes the gap, then matches the van: the two pedal keys alone. */
  const driver = (level: number) => (time: number, state: DopplerState): ArcadePlanStep => {
    const van = vanSpeed(CASES[level] as Chase, time);
    const want = van + (state.gap > 40 ? Math.min(12, (state.gap - 30) * 0.4) : state.gap < 15 ? -2 : 0);
    if (Math.abs(want - state.speed) < 0.1) return {};
    return { held: [want > state.speed ? "faster" : "slower"] };
  };

  it("every pitch puzzle and chase is won with the keyboard alone", () => {
    CASES.forEach((entry, level) => {
      const result = runArcadeLevel(dopplerChase, level, entry.kind === "match" ? puzzle(level) : driver(level), 90);
      won(result, entry.id);
      expect(result.stars, entry.id).toBeGreaterThanOrEqual(2);
    });
  });

  it("every case can be lost", () => {
    CASES.forEach((entry, level) => {
      const result = runArcadeLevel(dopplerChase, level, entry.kind === "match" ? tapper<DopplerState>((state) => (state.drivingSince === null ? "go" : null)) : () => ({}), 90);
      expect(result.verdict.status, entry.id).toBe("lost");
      if (entry.kind === "match") expect(result.state.misses).toBe(TRIES);
    });
    const rear = runArcadeLevel(dopplerChase, 1, () => ({ held: ["faster"] }), 60);
    expect(rear.verdict.message).toMatch(/Bump/);
  });

  it("the puzzles have an answer, the arrow follows a drag and the chase buttons are pedals", () => {
    for (const entry of CASES) if (entry.kind === "match") expect(matches(entry, answerSpeed(entry)), entry.id).toBe(true);
    let state = createDoppler(0);
    state = stepDoppler(state, { ...NO_INPUT, pointer: { x: arrowX(CASES[0] as Match, 27), y: ARROW.y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.speed).toBeCloseTo(27, 1);
    state = stepDoppler(createDoppler(1), { ...NO_INPUT, pointer: { x: 800, y: 250, down: true } }, 0.5, 1);
    expect(state.speed).toBeCloseTo(3, 6);
    expect(dopplerChase3D.actionLabel!(state, "faster")).toBe("Gas");
    expect(dopplerChase3D.available!(state, "go")).toBe(false);
    expect(dopplerChase3D.available!(createDoppler(0), "go")).toBe(true);
    expect(dopplerChase.guess!.applies!(1)).toBe(false);
  });
});

describe("Whale Post's eavesdropper", () => {
  it("is drawn on its true bearing and below the top bar", () => {
    for (const delivery of DELIVERIES.filter((entry) => entry.gap?.eavesdropper)) {
      const spot = spySpot(delivery);
      expect(spot.y, delivery.id).toBeGreaterThanOrEqual(105 - 1e-9);
      expect(Math.atan2(WHALE_GAP.y - spot.y, spot.x - WHALE_GAP.x) * (180 / Math.PI), delivery.id).toBeCloseTo(delivery.gap!.eavesdropper!.angle, 9);
    }
  });
});
