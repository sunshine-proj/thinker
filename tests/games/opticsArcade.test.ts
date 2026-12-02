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
} from "../../src/features/arcade-games/stageLightShow";
import { PHOTOS, TARGETS, VIEW, VIEW_DRAG_FOCUS, createSpotter, photoProblem, starSpotter, stepSpotter, tubeX, TUBE_Y, viewOf, type SpotterState } from "../../src/features/arcade-games/starSpotter";
import { HINGE, PATTERNS, TRIES, copiesOf, createStudio, kaleidoscopeStudio, neededAngle, patternProblem, protractorSpot, seamlessOf, stepStudio, toStage, type KaleidoscopeState } from "../../src/features/arcade-games/kaleidoscopeStudio";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const NO_INPUT: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
const press = (...ids: string[]): ArcadeInput => ({ ...NO_INPUT, pressed: new Set(ids) });

/** Plays a queue of one-shot presses, one per step, then does nothing. */
function queue(presses: readonly string[]) {
  let index = 0;
  return (): ArcadePlanStep => (index < presses.length ? { press: [presses[index++] as string] } : {});
}

describe("arcade catalog for the optics games", () => {
  it("lists all four optics games with ten or more levels", () => {
    expect(ARCADE_GAMES.filter((game) => game.worldId === "optics" && !isLiveArcadeGame(game.id)).map((game) => game.id).sort()).toEqual(["kaleidoscope-studio", "kingfisher-dive", "stage-light-show", "star-spotter"]);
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
