import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../src/game-engine/arcade/arcadeTypes";
import {
  CONTROL_XS,
  CONTROL_Y,
  DIAL_STEPS,
  GEL_IDS,
  SHOWS,
  SHOW_TRIES,
  SWATCHES,
  colourDifference,
  createShow,
  missHint,
  notchX,
  stageLightShow,
  startSwatch,
  stepShow,
  swatchSpot,
  type Dials,
  type GelId,
  type LightShowState,
} from "../../src/features/games3d/stage-light-show/rules";
import { PHOTOS, TARGETS, VIEW, VIEW_DRAG_FOCUS, createSpotter, photoProblem, starSpotter, stepSpotter, tubeX, TUBE_Y, viewOf, type SpotterState } from "../../src/features/games3d/star-spotter/rules";
import { HINGE, PATTERNS, TRIES, copiesOf, createStudio, kaleidoscopeStudio, neededAngle, patternProblem, protractorSpot, seamlessOf, stepStudio, toStage, type KaleidoscopeState } from "../../src/features/games3d/kaleidoscope-studio/rules";
import { BENCHES, TUBE, benchCards, benchProblem, eyepieceY, viewBench, BENCH_TUBE, type BenchSetting } from "../../src/features/games3d/star-spotter/microscope";
import { MOST_MIRROR, ROOMS, WALL, createRoom, curvedImage, roomProblem, wallY, objectX, AXIS_Y, DIAL, dialY, type MirrorSetting } from "../../src/features/games3d/kaleidoscope-studio/mirrors";
import { CURTAINS, LAMP_TO_SCREEN, SHOWS as PUPPET_SHOWS, SLIDER, THEATRE, createPuppets, puppetX, shadowFor, shadowPuppets, sliderY, stepPuppets } from "../../src/features/games3d/shadow-puppets/rules";
import { DROPS, SPECTRUM, dropPath, dropProblem, spectrumX, traceBow } from "../../src/features/games3d/rainbow-painter/raindrop";
import { PICTURES, PRISM, TRIES as DROP_TRIES, colourOf, createPainter, deviationFor, rainbowPainter, stepPainter, wavelengthAt, type PainterState } from "../../src/features/games3d/rainbow-painter/rules";
import { MAZES, VAULTS, createHeist, fireLaser, laserHeist, stepHeist, toStage as heistStage, traceMaze, type HeistState } from "../../src/features/games3d/laser-heist/rules";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { calculateDeviation, calculateMinimumDeviationIncidence, calculateRainbowAngle, calculateWaterRefractiveIndex, calculatePrismDeviation } from "../../src/physics/optics";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const NO_INPUT: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
const press = (...ids: string[]): ArcadeInput => ({ ...NO_INPUT, pressed: new Set(ids) });

/** Plays a queue of one-shot presses, one per step, then does nothing. */
function queue(presses: readonly string[]) {
  let index = 0;
  return (): ArcadePlanStep => (index < presses.length ? { press: [presses[index++] as string] } : {});
}

describe("arcade catalog for the optics games", () => {
  it("lists all seven optics games, all in 3D, with ten or more levels", () => {
    expect(ARCADE_GAMES.filter((game) => game.worldId === "optics" && !isLiveArcadeGame(game.id)).map((game) => game.id).sort()).toEqual(["kaleidoscope-studio", "kingfisher-dive", "laser-heist", "rainbow-painter", "shadow-puppets", "stage-light-show", "star-spotter"]);
    expect(ARCADE_GAMES.filter((game) => game.worldId === "optics").every((game) => game.engine === "3d")).toBe(true);
    for (const game of [stageLightShow, starSpotter, kaleidoscopeStudio]) {
      expect(game.levels.length).toBeGreaterThanOrEqual(10);
    }
  });
});

describe("Stage Light Show", () => {
  /** Key presses that set the dials or gels from the level's start to the given setting, then Show. */
  function keysFor(level: number, target: Dials | readonly GelId[]): string[] {
    const show = SHOWS[level]!;
    const state = createShow(level);
    const presses: string[] = [];
    for (let control = 0; control < 3; control += 1) {
      if (control > 0) presses.push("right");
      if (show.kind === "mix") {
        const change = (target as Dials)[control]! - state.dials[control]!;
        presses.push(...Array.from({ length: Math.abs(change) }, () => (change > 0 ? "up" : "down")));
      } else {
        presses.push((target as readonly GelId[]).includes(GEL_IDS[control]!) ? "up" : "down");
      }
    }
    return [...presses, "show"];
  }

  it("every show is won on the first try by setting the sketch's lights", () => {
    SHOWS.forEach((show, level) => {
      const result = runArcadeLevel(stageLightShow, level, queue(keysFor(level, show.target)), 10);
      won(result, show.id);
      expect(result.stars).toBe(2);
      expect(result.state.misses).toBe(0);
    });
  });

  it("only the exact mix matches: every other dial setting and gel set is a visibly different colour", () => {
    SHOWS.forEach((show, level) => {
      const matches: string[] = [];
      if (show.kind === "mix") {
        for (let r = 0; r <= DIAL_STEPS; r += 1) for (let g = 0; g <= DIAL_STEPS; g += 1) for (let b = 0; b <= DIAL_STEPS; b += 1) {
          if (colourDifference({ dials: [r, g, b], gels: { yellow: false, cyan: false, magenta: false } }, level) < 0.04) matches.push(`${r}${g}${b}`);
        }
        expect(matches, show.id).toEqual([show.target.join("")]);
      } else {
        for (let mask = 0; mask < 8; mask += 1) {
          const gels = { yellow: (mask & 1) > 0, cyan: (mask & 2) > 0, magenta: (mask & 4) > 0 };
          if (colourDifference({ dials: [0, 0, 0], gels }, level) < 0.04) matches.push(GEL_IDS.filter((id) => gels[id]).join("+"));
        }
        expect(matches, show.id).toEqual([GEL_IDS.filter((id) => show.target.includes(id)).join("+")]);
      }
    });
  });

  it("showing the rehearsal lights three times loses, with a hint about which light is wrong", () => {
    SHOWS.forEach((show, level) => {
      const result = runArcadeLevel(stageLightShow, level, queue(["show", "show", "show"]), 5);
      expect(result.verdict.status, show.id).toBe("lost");
      expect(result.state.misses).toBe(SHOW_TRIES);
    });
    const tiger = SHOWS.findIndex((show) => show.id === "tiger");
    expect(missHint(createShow(tiger), tiger)).toBe("Not quite: it needs more green light.");
    const red = SHOWS.findIndex((show) => show.id === "encore-red");
    // Starting with only the yellow gel, the dress is yellow: too much green.
    expect(missHint(createShow(red), red)).toMatch(/too much green light/);
  });

  it("the guess answer is the colour the rehearsal lights make: red + green is yellow", () => {
    expect(SHOWS.map((_, level) => SWATCHES[startSwatch(level)]!.name)).toEqual(["Magenta", "Yellow", "Cyan", "Red", "Blue", "White", "Green", "White", "Yellow", "Cyan"]);
    const level = SHOWS.findIndex((show) => show.id === "ocean");
    const good = runArcadeLevel(stageLightShow, level, queue(keysFor(level, SHOWS[level]!.target)), 10, swatchSpot(1));
    expect(good.stars).toBe(3);
    const poor = runArcadeLevel(stageLightShow, level, queue(keysFor(level, SHOWS[level]!.target)), 10, swatchSpot(5));
    expect(poor.stars).toBe(2);
  });

  it("dials are dragged with a finger and gels are tapped in and out", () => {
    let state: LightShowState = createShow(0);
    state = stepShow(state, { ...NO_INPUT, pointer: { x: notchX(1, 0), y: CONTROL_Y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepShow(state, { ...NO_INPUT, pointer: { x: notchX(1, 3), y: CONTROL_Y, down: true } }, 1 / 60, 0);
    state = stepShow(state, { ...NO_INPUT, pointer: { x: notchX(1, 3), y: CONTROL_Y, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(state.dials).toEqual([4, 3, 4]);
    const gelLevel = SHOWS.findIndex((show) => show.kind === "gels");
    let gels = createShow(gelLevel);
    gels = stepShow(gels, { ...NO_INPUT, pointer: { x: CONTROL_XS[2], y: CONTROL_Y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, gelLevel);
    expect(gels.gels).toEqual({ yellow: false, cyan: false, magenta: true });
    expect(stageLightShow.describe(gels, NO_INPUT, gelLevel)).toMatch(/magenta gel/);
  });
});

describe("Star Spotter Telescope", () => {
  /** The lens choices that make a good photo when the eyepiece is at the sharp spot. */
  function workingLenses(level: number): string[] {
    const target = TARGETS[level]!;
    const working: string[] = [];
    target.objectives.forEach((_, objective) =>
      target.eyepieces.forEach((__, eyepiece) => {
        const focus = viewOf({ objective, eyepiece, separation: 0.5 }, level).focus;
        if (photoProblem({ objective, eyepiece, separation: focus }, level) === null) working.push(`${target.objectives[objective]}/${target.eyepieces[eyepiece]}`);
      }),
    );
    return working;
  }

  /** Chooses the given lenses with O and E, focuses with In and Out, then takes one photo. */
  function observer(objective: number, eyepiece: number, aimAt?: number) {
    const setup = [...Array.from({ length: objective }, () => "objective"), ...Array.from({ length: eyepiece }, () => "eyepiece")];
    let photographed = false;
    return (_time: number, state: SpotterState, level: number): ArcadePlanStep => {
      if (setup.length > 0) return { press: [setup.shift() as string] };
      const goal = aimAt ?? viewOf(state, level).focus;
      if (Math.abs(state.separation - goal) > 0.0004) return { held: [state.separation > goal ? "in" : "out"] };
      if (photographed) return {};
      photographed = true;
      return { press: ["photo"] };
    };
  }

  it("only the intended lens pairs work on each target", () => {
    expect(TARGETS.map((_, level) => workingLenses(level))).toEqual([
      ["0.5/0.05"],
      ["0.8/0.05"],
      ["1/0.025"],
      ["1/0.05"],
      ["1/0.05"],
      ["0.5/0.025", "1/0.05"],
      ["0.5/0.05", "1/0.1"],
      ["1.2/0.025"],
      ["0.5/0.025", "1/0.05"],
      ["1/0.025", "1.2/0.025"],
    ]);
  });

  it("every target is spotted with the first photo by choosing working lenses and focusing", () => {
    TARGETS.forEach((target, level) => {
      const [objective, eyepiece] = workingLenses(level)[0]!.split("/").map(Number) as [number, number];
      const plan = observer(target.objectives.indexOf(objective), target.eyepieces.indexOf(eyepiece));
      const result = runArcadeLevel(starSpotter, level, (time, state) => plan(time, state, level), 120);
      won(result, target.id);
      expect(result.state.photos).toBe(1);
      expect(result.stars).toBe(2);
    });
  });

  it("near things are blurry with the eyepiece where far things are sharp (f_o + f_e)", () => {
    for (const id of ["hill-owl", "comet-camp"]) {
      const level = TARGETS.findIndex((target) => target.id === id);
      const target = TARGETS[level]!;
      const eyepiece = id === "comet-camp" ? 1 : 0;
      const farFocus = target.objectives[0]! + target.eyepieces[eyepiece]!;
      expect(photoProblem({ objective: 0, eyepiece, separation: farFocus }, level)).toMatch(/OUT/);
      expect(viewOf({ objective: 0, eyepiece, separation: farFocus }, level).focus).toBeGreaterThan(farFocus + 0.015);
    }
  });

  it("explains each kind of bad photo, and three bad photos lose", () => {
    const pick = TARGETS.findIndex((target) => target.id === "pick-eyepiece");
    expect(photoProblem({ objective: 0, eyepiece: 0, separation: 1.1 }, pick)).toMatch(/too small/);
    expect(photoProblem({ objective: 0, eyepiece: 2, separation: 1.06 }, pick)).toMatch(/IN/);
    const ringed = TARGETS.findIndex((target) => target.id === "ringed-giant");
    expect(photoProblem({ objective: 0, eyepiece: 2, separation: 1.025 }, ringed)).toMatch(/doesn't fit/);
    const nebula = TARGETS.findIndex((target) => target.id === "ghost-nebula");
    expect(photoProblem({ objective: 1, eyepiece: 1, separation: 0.825 }, nebula)).toMatch(/dim/);
    TARGETS.forEach((target, level) => {
      const result = runArcadeLevel(starSpotter, level, queue(["photo", "photo", "photo"]), 5);
      expect(result.verdict.status, target.id).toBe("lost");
      expect(result.state.photos).toBe(PHOTOS);
    });
  });

  it("the guess answer is the sharp spot on the tube, and the eyepiece can be dragged there", () => {
    const owl = viewOf(createSpotter(0), 0);
    expect(owl.focus).toBeCloseTo(1 / (1 / 0.5 - 1 / 15) + 0.05, 9);
    expect(starSpotter.guess!.answer(createSpotter(0), 0)).toEqual({ x: tubeX(owl.focus), y: TUBE_Y });
    let state = stepSpotter(createSpotter(0), { ...NO_INPUT, pointer: { x: tubeX(0.4), y: TUBE_Y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepSpotter(state, { ...NO_INPUT, pointer: { x: tubeX(owl.focus), y: TUBE_Y, down: true } }, 1 / 60, 0);
    expect(state.separation).toBeCloseTo(owl.focus, 9);
    state = stepSpotter(state, press("photo"), 1 / 60, 0);
    expect(state.spotted).toBe(true);
    // Fine focus: dragging the round view sideways turns the focus like a knob, 0.2 mm per stage pixel.
    let fine = stepSpotter(createSpotter(0), { ...NO_INPUT, pointer: { x: VIEW.x, y: VIEW.y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    fine = stepSpotter(fine, { ...NO_INPUT, pointer: { x: VIEW.x + 50, y: VIEW.y, down: true } }, 1 / 60, 0);
    expect(fine.separation).toBeCloseTo(TARGETS[0]!.start + 50 * VIEW_DRAG_FOCUS, 12);
    fine = stepSpotter(fine, { ...NO_INPUT, pointer: { x: VIEW.x + 50, y: VIEW.y, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(fine.dragging).toBeNull();
    const plan = observer(0, 0);
    const guessed = runArcadeLevel(starSpotter, 0, (time, s) => plan(time, s, 0), 60, { x: tubeX(owl.focus) + 5, y: TUBE_Y });
    expect(guessed.stars).toBe(3);
  });
});

describe("Kaleidoscope Studio", () => {
  /** Holds Wider or Narrower until the mirror is at the angle, then presses Ta-da once. */
  function turner(angle: (level: number) => number) {
    let done = false;
    return (_time: number, state: KaleidoscopeState, level: number): ArcadePlanStep => {
      const current = Math.round(state.angle);
      const goal = angle(level);
      if (current !== goal) return { held: [current < goal ? "wider" : "narrower"] };
      if (done) return {};
      done = true;
      return { press: ["tada"] };
    };
  }

  it("every pattern is made on the first try with the mirrors at 360° ÷ copies", () => {
    PATTERNS.forEach((pattern, level) => {
      const plan = turner(neededAngle);
      const result = runArcadeLevel(kaleidoscopeStudio, level, (time, state) => plan(time, state, level), 30);
      won(result, pattern.id);
      expect(copiesOf(result.state)).toBe(pattern.copies);
      expect(result.stars).toBe(2);
    });
  });

  it("one degree off gives the wrong number of copies or a seam, and three wrong tries lose", () => {
    PATTERNS.forEach((pattern, level) => {
      for (const off of [-1, 1]) {
        const angle = neededAngle(level) + off;
        if (angle > 180 || angle < 20) continue;
        expect(patternProblem({ angle }, level), `${pattern.id} at ${angle}°`).not.toBeNull();
      }
      const result = runArcadeLevel(kaleidoscopeStudio, level, queue(["tada", "tada", "tada"]), 5);
      expect(result.verdict.status, pattern.id).toBe("lost");
      expect(result.state.misses).toBe(TRIES);
    });
    expect(patternProblem({ angle: 120 }, 0)).toMatch(/close the mirrors/);
    expect(patternProblem({ angle: 60 }, 0)).toMatch(/open the mirrors/);
    // Near 90° the last two images of the drop no longer coincide: 5 drops, two of them almost on top of each other.
    expect(copiesOf({ angle: 92 })).toBe(5);
    expect(seamlessOf({ angle: 92 })).toBe(false);
    expect(patternProblem({ angle: 92 }, 0)).toMatch(/seam/);
    expect(patternProblem({ angle: 89 }, 0)).toMatch(/seam/);
  });

  it("turns with the handle, draws only between the mirrors, and clears the drawing", () => {
    let state = createStudio(0);
    const handle = protractorSpot(120);
    state = stepStudio(state, { ...NO_INPUT, pointer: { ...handle, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepStudio(state, { ...NO_INPUT, pointer: { ...protractorSpot(90), down: true } }, 1 / 60, 0);
    state = stepStudio(state, { ...NO_INPUT, pointer: { ...protractorSpot(90), down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(Math.round(state.angle)).toBe(90);
    const inside = toStage({ x: 80, y: 60 });
    state = stepStudio(state, { ...NO_INPUT, pointer: { ...inside, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepStudio(state, { ...NO_INPUT, pointer: { x: inside.x + 20, y: inside.y - 10, down: true } }, 1 / 60, 0);
    state = stepStudio(state, { ...NO_INPUT, pointer: { x: inside.x + 20, y: inside.y - 10, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(state.strokes).toHaveLength(1);
    expect(state.strokes[0]).toHaveLength(2);
    const outside = { x: HINGE.x - 80, y: HINGE.y + 80 };
    state = stepStudio(state, { ...NO_INPUT, pointer: { ...outside, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.strokes).toHaveLength(1);
    expect(kaleidoscopeStudio.describe(state, NO_INPUT, 0)).toMatch(/90 degrees apart\. You can see 4 drops in a perfect pattern/);
    state = stepStudio(state, press("clear"), 1 / 60, 0);
    expect(state.strokes).toHaveLength(0);
  });

  it("the guess answer is 360° ÷ copies on the protractor", () => {
    expect(kaleidoscopeStudio.guess!.answer(createStudio(2), 2)).toEqual(protractorSpot(60));
    const plan = turner(neededAngle);
    const guessed = runArcadeLevel(kaleidoscopeStudio, 0, (time, state) => plan(time, state, 0), 30, protractorSpot(88));
    expect(guessed.stars).toBe(3);
  });
});

const lost = (result: { verdict: { status: string; message: string } }, label = "") => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("lost");
const drag = (from: { x: number; y: number }, to: { x: number; y: number }) => [
  { ...NO_INPUT, pointer: { ...from, down: true }, pressed: new Set([POINTER_DOWN]) },
  { ...NO_INPUT, pointer: { ...to, down: true } },
  { ...NO_INPUT, pointer: { ...to, down: false }, pressed: new Set([POINTER_UP]) },
];
const dragged = <State>(state: State, step: (state: State, input: ArcadeInput, dt: number, level: number) => State, level: number, from: { x: number; y: number }, to: { x: number; y: number }) =>
  drag(from, to).reduce((current, input) => step(current, input, 1 / 60, level), state);

/**
 * Taps keys one step at a time until nothing is left to set (a tap is a held key for one step, then a free step),
 * then presses the finishing key once.
 */
function keys<State>(next: (state: State) => string | null, finish?: string) {
  let free = false;
  let finished = false;
  return (_time: number, state: State): ArcadePlanStep => {
    free = !free;
    if (!free) return {};
    const key = next(state);
    if (key) return { held: [key], press: [key] };
    if (!finish || finished) return {};
    finished = true;
    return { press: [finish] };
  };
}
/** The key that moves `current` one step towards `goal`: a coarse one while far away. */
function nudge(current: number, goal: number, fine: { step: number; down: string; up: string }, coarse?: { step: number; down: string; up: string }): string | null {
  const gap = goal - current;
  if (Math.abs(gap) < fine.step / 2) return null;
  const by = coarse && Math.abs(gap) >= coarse.step - 1e-9 ? coarse : fine;
  return gap > 0 ? by.up : by.down;
}

describe("the optics 3D modules", () => {
  it("each of the seven opens with the rules the tests play", async () => {
    for (const id of ["kingfisher-dive", "stage-light-show", "star-spotter", "kaleidoscope-studio", "laser-heist", "rainbow-painter", "shadow-puppets"]) {
      const { definition } = await GAME_3D_LOADERS[id]!();
      expect(definition.id).toBe(id);
      expect(definition.levels.length).toBe(ARCADE_GAMES.find((game) => game.id === id)!.levelCount);
    }
  });
});

describe("Star Spotter's workbench (taken in from Microscope Builder)", () => {
  const FIRST = TARGETS.length;
  /** Every setting of a bench that meets its specification. */
  function answers(index: number): BenchSetting[] {
    const bench = BENCHES[index]!;
    const tubes = bench.kind === "fit" ? Array.from({ length: (TUBE.maximum - TUBE.minimum) / TUBE.step + 1 }, (_, i) => TUBE.minimum + i * TUBE.step) : [bench.tubeMm];
    return bench.objectives.flatMap((_, objective) =>
      bench.eyepieces.flatMap((__, eyepiece) => bench.apertures.flatMap((___, aperture) => tubes.map((tubeMm) => ({ objective, eyepiece, aperture, tubeMm })))),
    ).filter((setting) => benchProblem(bench, setting) === null);
  }

  it("every microscope is built with the keyboard: cards by key, the tube by arrows, one look", () => {
    expect(starSpotter.levels).toHaveLength(13);
    BENCHES.forEach((bench, index) => {
      const goal = answers(index)[0]!;
      const plan = keys<SpotterState>((state) => {
        if (state.objective !== goal.objective) return "objective";
        if (state.eyepiece !== goal.eyepiece) return "eyepiece";
        if (state.aperture !== goal.aperture) return "aperture";
        return nudge(state.tubeMm, goal.tubeMm, { step: TUBE.step, down: "in", up: "out" });
      }, "photo");
      const result = runArcadeLevel(starSpotter, FIRST + index, plan, 30);
      won(result, bench.id);
      expect(result.stars).toBe(3);
      lost(runArcadeLevel(starSpotter, FIRST + index, queue(["photo", "photo", "photo"]), 5), bench.id);
    });
    expect(starSpotter.guess!.applies!(FIRST)).toBe(false);
  });

  it("keeps the old tasks' numbers: 400×, a resolvable 0.5 µm gap, and a tube that fits the stand", () => {
    const magnify = viewBench(BENCHES[0]!, { objective: 2, eyepiece: 1, aperture: 0, tubeMm: 160 });
    expect(magnify.magnification).toBeCloseTo((160 / 4) * (250 / 25), 9);
    expect(benchProblem(BENCHES[1]!, { objective: 1, eyepiece: 1, aperture: 0, tubeMm: 160 })).toMatch(/blur/);
    expect(benchProblem(BENCHES[1]!, { objective: 1, eyepiece: 1, aperture: 2, tubeMm: 160 })).toBeNull();
    for (const setting of answers(2)) expect(setting.tubeMm).toBeLessThanOrEqual(200);
    expect(benchProblem(BENCHES[2]!, { objective: 0, eyepiece: 0, aperture: 0, tubeMm: 245 })).not.toBeNull();
  });

  it("cards are tapped and the tube is dragged to length", () => {
    const level = FIRST + 2;
    const card = benchCards(BENCHES[2]!).find((spot) => spot.index === 2)!;
    let state = stepSpotter(createSpotter(level), { ...NO_INPUT, pointer: { x: card.x, y: card.y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, level);
    expect(state.objective).toBe(2);
    state = dragged(state, stepSpotter, level, { x: BENCH_TUBE.x, y: eyepieceY(state.tubeMm) }, { x: BENCH_TUBE.x, y: eyepieceY(145) });
    expect(state.tubeMm).toBe(145);
    expect(starSpotter.describe(state, NO_INPUT, level)).toMatch(/145 millimetre tube/);
  });
});

describe("Kaleidoscope's mirror room (taken in from Mirror Illusions)", () => {
  const FIRST = PATTERNS.length;
  const GOALS: readonly Partial<MirrorSetting>[] = [{ bottom: 0.8, height: 1 }, { radius: 0.6, distance: 0.15 }, { radius: 2.2, distance: 10 }];

  function setter(index: number) {
    const goal = GOALS[index]!;
    return keys<KaleidoscopeState>((state) => {
      const set = state.room!;
      if (index === 0) return nudge(set.bottom, goal.bottom!, { step: 0.01, down: "less", up: "more" }) ?? nudge(set.height, goal.height!, { step: 0.01, down: "narrower", up: "wider" });
      const step = index === 1 ? 0.01 : 0.5;
      // "Wider" moves the thing towards the mirror.
      return nudge(set.radius, goal.radius!, { step: 0.05, down: "less", up: "more" }) ?? nudge(set.distance, goal.distance!, { step, down: "wider", up: "narrower" });
    }, "tada");
  }

  it("every illusion is set up with the arrow keys and Space", () => {
    expect(kaleidoscopeStudio.levels).toHaveLength(13);
    ROOMS.forEach((room, index) => {
      const result = runArcadeLevel(kaleidoscopeStudio, FIRST + index, setter(index), 60);
      won(result, room.id);
      expect(result.stars).toBe(3);
      lost(runArcadeLevel(kaleidoscopeStudio, FIRST + index, queue(["tada", "tada", "tada"]), 5), room.id);
    });
    expect(kaleidoscopeStudio.guess!.applies!(FIRST)).toBe(false);
  });

  it("keeps the old tasks' optics: half your height, f = R/2, and a small upright car", () => {
    const [wall, shaving, car] = ROOMS as [(typeof ROOMS)[number], (typeof ROOMS)[number], (typeof ROOMS)[number]];
    const base = { bottom: 0, height: 0, radius: 0, distance: 0 };
    expect(roomProblem(wall, { ...base, bottom: 0.85, height: 0.9 })).toBeNull();
    expect(roomProblem(wall, { ...base, bottom: 1, height: 0.9 })).toMatch(/feet/);
    expect(roomProblem(wall, { ...base, bottom: 0.5, height: 0.9 })).toMatch(/head/);
    expect(roomProblem(wall, { ...base, bottom: 0.5, height: 1.8 })).toMatch(`${MOST_MIRROR.toFixed(1)} m`);
    expect(curvedImage("concave", { ...base, radius: 0.6, distance: 0.15 }).magnification).toBeCloseTo(2, 8);
    expect(roomProblem(shaving, { ...base, radius: 0.6, distance: 0.5 })).toMatch(/upside down/);
    expect(roomProblem(shaving, { ...base, radius: 0.6, distance: 0.3 })).toMatch(/focal point/);
    expect(curvedImage("convex", { ...base, radius: 2.2, distance: 10 }).magnification).toBeCloseTo(0.0991, 3);
    expect(roomProblem(car, { ...base, radius: 4, distance: 10 })).toMatch(/not 0.10×/);
  });

  it("the mirror's edges, the face and the curve slider are dragged", () => {
    let wall = createStudio(FIRST);
    wall = dragged(wall, stepStudio, FIRST, { x: WALL.mirrorX, y: wallY(0.5) }, { x: WALL.mirrorX, y: wallY(0.8) });
    expect(wall.room!.bottom).toBeCloseTo(0.8, 2);
    expect(createRoom(ROOMS[0]!).height).toBe(1);
    let curved = createStudio(FIRST + 1);
    curved = dragged(curved, stepStudio, FIRST + 1, { x: objectX("concave", 0.3), y: AXIS_Y }, { x: objectX("concave", 0.15), y: AXIS_Y });
    curved = dragged(curved, stepStudio, FIRST + 1, { x: DIAL.x, y: dialY("concave", 0.8) }, { x: DIAL.x, y: dialY("concave", 0.6) });
    expect(curved.room!.distance).toBeCloseTo(0.15, 2);
    expect(curved.room!.radius).toBeCloseTo(0.6, 2);
  });
});

/** The middle of the widest run of prism angles that put each wanted colour on its spot. */
function paintAngles(level: number): number[] {
  return PICTURES[level]!.spots.map((spot) => {
    let best: [number, number] = [0, 0];
    let start: number | null = null;
    for (let i = 0; i <= 1000; i += 1) {
      const wavelength = wavelengthAt(30 + i * 0.05, spot.deviation);
      const good = wavelength !== null && colourOf(wavelength) === spot.colour;
      if (good && start === null) start = i;
      if ((!good || i === 1000) && start !== null) {
        if (i - start > best[1] - best[0]) best = [start, i];
        start = null;
      }
    }
    expect(best[1] - best[0], `${spot.label} must be reachable`).toBeGreaterThan(0);
    return +(30 + Math.floor((best[0] + best[1]) / 2) * 0.05).toFixed(2);
  });
}

describe("Rainbow Painter", () => {
  const FINE = { step: 0.05, down: "less", up: "more" };
  const COARSE = { step: 1, down: "down", up: "up" };

  it("prism: violet bends more, there is a smallest bend, and steep rays are trapped", () => {
    expect(deviationFor(50, 400)!).toBeGreaterThan(deviationFor(50, 700)!);
    expect(calculatePrismDeviation(20, 60, 1.52)).toBeNull();
    const lowest = Math.min(...Array.from({ length: 1001 }, (_, i) => deviationFor(30 + i * 0.05, 400) ?? Infinity));
    expect(lowest).toBeGreaterThan(PICTURES[2]!.spots[0]!.deviation);
  });

  it("every picture is painted with the arrow keys and Space, wasting nothing", () => {
    PICTURES.forEach((picture, level) => {
      const angles = paintAngles(level);
      const result = runArcadeLevel(rainbowPainter, level, keys<PainterState>((state) => (state.painted >= angles.length ? null : (nudge(state.incidence, angles[state.painted]!, FINE, COARSE) ?? "paint"))), 240);
      won(result, picture.title);
      expect(result.stars).toBe(3);
    });
  });

  it("painting blind runs out of paint, and the prism turns by dragging", () => {
    lost(runArcadeLevel(rainbowPainter, 0, queue(Array.from({ length: 6 }, () => "paint")), 10));
    const state = dragged(createPainter(0), stepPainter, 0, { x: PRISM.x, y: 300 }, { x: PRISM.x, y: 200 });
    expect(state.incidence).toBeCloseTo(65, 9);
  });

  const dropGoal = (index: number) => {
    if (index === 0) return { incidence: +calculateMinimumDeviationIncidence(calculateWaterRefractiveIndex(589), 1).toFixed(1), wavelength: 589, reflections: 1 };
    const reflections = index === 2 ? 2 : 1;
    const wavelength = Array.from({ length: 371 }, (_, i) => 380 + i).filter((nm) => Math.abs(calculateRainbowAngle(calculateWaterRefractiveIndex(nm), reflections) - DROPS[index]!.target) <= DROPS[index]!.tolerance / 2)[0]!;
    return { incidence: 0, wavelength, reflections };
  };

  it("every raindrop task is solved with the keyboard, and three wrong tries lose", () => {
    DROPS.forEach((task, index) => {
      const level = PICTURES.length + index;
      const goal = dropGoal(index);
      const plan = keys<PainterState>((state) => {
        const set = state.drop!;
        if (set.reflections !== goal.reflections) return "reflect";
        if (index === 0) return nudge(set.incidence, goal.incidence, { step: 0.1, down: "less", up: "more" }, COARSE);
        return nudge(set.wavelength, goal.wavelength, { step: 1, down: "less", up: "more" }, { step: 10, down: "down", up: "up" });
      }, "paint");
      const result = runArcadeLevel(rainbowPainter, level, plan, 120);
      won(result, task.id);
      expect(result.stars).toBe(3);
      const failed = runArcadeLevel(rainbowPainter, level, queue(Array.from({ length: DROP_TRIES }, () => "paint")), 5);
      lost(failed, task.id);
    });
  });

  it("keeps the old tasks' raindrop: minimum near 59.4°, one bounce never reaching the double bow", () => {
    expect(dropGoal(0).incidence).toBeCloseTo(59.4, 1);
    expect(traceBow(DROPS[0]!, DROPS[0]!.start).deviation).toBeGreaterThan(137.9);
    expect(dropProblem(DROPS[1]!, { incidence: 0, wavelength: 440, reflections: 1 })).toBeNull();
    expect(dropProblem(DROPS[2]!, { incidence: 0, wavelength: 525, reflections: 2 })).toBeNull();
    expect(dropProblem(DROPS[2]!, { incidence: 0, wavelength: 525, reflections: 1 })).toMatch(/need a second/);
  });

  it("draws the ray the physics gives: it leaves the drop turned by the total deviation", () => {
    for (const reflections of [1, 2]) {
      for (const incidence of [20, 45, 59.4, 80]) {
        const index = calculateWaterRefractiveIndex(589);
        const path = dropPath(incidence, index, reflections);
        for (const point of path.points) expect(Math.hypot(point.x, point.y)).toBeCloseTo(1, 9);
        const turned = (Math.acos(path.out.x) * 180) / Math.PI;
        const deviation = calculateDeviation(incidence, index, reflections);
        expect(turned).toBeCloseTo(Math.min(deviation, 360 - deviation), 6);
      }
    }
  });

  it("the colour strip is dragged and the bounce button tapped", () => {
    const level = PICTURES.length + 2;
    let state = dragged(createPainter(level), stepPainter, level, { x: spectrumX(550), y: SPECTRUM.y }, { x: spectrumX(525), y: SPECTRUM.y });
    expect(state.drop!.wavelength).toBe(525);
    state = stepPainter(state, press("reflect"), 1 / 60, level);
    expect(state.drop!.reflections).toBe(2);
  });
});

describe("Shadow Puppet Theatre", () => {
  function setting(level: number): { distance: number; lamp: number } {
    const show = PUPPET_SHOWS[level]!;
    for (let d = 20; d <= 290; d += 1) {
      for (let l = 5; l <= 100; l += 1) {
        const [distance, lamp] = [d / 100, show.lampCm ?? l / 10];
        const shadow = shadowFor(level, distance, lamp);
        if (shadow.sizeCm >= show.shadowCm[0] + 0.1 && shadow.sizeCm <= show.shadowCm[1] - 0.1 && (show.maxBlurCm === null || shadow.blurCm <= show.maxBlurCm - 0.05)) return { distance, lamp };
        if (show.lampCm !== null) break;
      }
    }
    throw new Error(`no setting for ${show.title}`);
  }

  it("every show is won with the arrow keys and one switch of the lights", () => {
    PUPPET_SHOWS.forEach((show, level) => {
      const goal = setting(level);
      const plan = keys<ReturnType<typeof createPuppets>>((state) => nudge(state.distance, goal.distance, { step: 0.01, down: "closer", up: "farther" }) ?? (show.lampCm === null ? nudge(state.lamp, goal.lamp, { step: 0.1, down: "smaller", up: "bigger" }) : null), "lights");
      const result = runArcadeLevel(shadowPuppets, level, plan, 60);
      won(result, show.title);
      expect(result.stars).toBe(3);
    });
    expect(PUPPET_SHOWS).toHaveLength(10);
  });

  it("the audience goes home after six wrong shadows", () => {
    let step = 0;
    // Lights, then a nudge of the puppet to turn them off again.
    const result = runArcadeLevel(shadowPuppets, 0, () => ([{ press: ["lights"] }, { held: ["farther"] }, {}][step++ % 3]!), 10);
    lost(result);
    expect(result.state.shows).toBe(CURTAINS);
  });

  it("the puppet and the lamp slider are dragged, and a big lamp blurs", () => {
    let state = dragged(createPuppets(1), stepPuppets, 1, { x: puppetX(1.5), y: THEATRE.y }, { x: puppetX(0.8), y: THEATRE.y });
    expect(state.distance).toBeCloseTo(0.8, 2);
    state = dragged(state, stepPuppets, 1, { x: SLIDER.x, y: sliderY(5) }, { x: SLIDER.x, y: sliderY(1) });
    expect(state.lamp).toBeCloseTo(1, 1);
    expect(shadowFor(1, 1.5, 5).blurCm).toBeGreaterThan(shadowFor(1, 1.5, 1).blurCm);
    expect(shadowFor(0, LAMP_TO_SCREEN / 2, 2).sizeCm).toBeCloseTo(20, 9);
  });
});

describe("Laser Heist", () => {
  /** Mirror angles that win a level: right angles in the vaults, a half-degree search in the mazes. */
  function solution(level: number): number[] {
    if (level < VAULTS.length) {
      const count = VAULTS[level]!.mirrors.length;
      const sets = Array.from({ length: 2 ** count }, (_, code) => Array.from({ length: count }, (_m, i) => ((code >> i) & 1 ? 135 : 45)));
      return sets.find((angles) => { const shot = fireLaser(level, angles); return shot.trace.hitTarget && shot.spotted === null; })!;
    }
    const count = MAZES[level - VAULTS.length]!.mirrors.length;
    for (let a = 0; a < 180; a += 0.5) {
      for (let b = 0; b < (count === 2 ? 180 : 0.5); b += 0.5) {
        const angles = count === 2 ? [a, b] : [a];
        if (traceMaze(level, angles).hitTarget) return angles;
      }
    }
    throw new Error(`no setting for level ${level + 1}`);
  }

  function aimer(goal: readonly number[], finish?: string) {
    return keys<HeistState>((state) => {
      const wrong = goal.findIndex((angle, index) => state.angles[index] !== angle);
      if (wrong < 0 || state.solved) return null;
      if (wrong !== state.selected) return "next";
      // Turn the short way round: a mirror at 180° is a mirror at 0°.
      const gap = ((((goal[wrong]! - state.angles[wrong]!) % 180) + 270) % 180) - 90;
      return gap > 0 ? "left" : "right";
    }, finish);
  }

  it("every vault and maze is won with the keyboard", () => {
    expect(laserHeist.levels).toHaveLength(VAULTS.length + MAZES.length);
    laserHeist.levels.forEach((level, index) => {
      const result = runArcadeLevel(laserHeist, index, aimer(solution(index), index < VAULTS.length ? "fire" : undefined), 120);
      won(result, level.title);
      expect(result.stars).toBeGreaterThanOrEqual(1);
    });
  }, 60_000);

  it("a beam past a guard sets off the alarm, and turning a mirror by 1° turns the beam by 2°", () => {
    lost(runArcadeLevel(laserHeist, 0, aimer([70], "fire"), 30));
    const beam = (angle: number) => {
      const [a, b] = fireLaser(0, [angle]).trace.points.slice(1, 3) as unknown as [{ x: number; y: number }, { x: number; y: number }];
      return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    };
    expect(beam(40) - beam(39)).toBeCloseTo(2, 6);
  });

  it("a mirror turns when dragged around", () => {
    const centre = heistStage(VAULTS[0]!.mirrors[0]!);
    const state = dragged(createHeist(0), stepHeist, 0, { x: centre.x + 50, y: centre.y }, { x: centre.x + 40, y: centre.y - 40 });
    expect(state.angles[0]).toBe(45);
  });
});
