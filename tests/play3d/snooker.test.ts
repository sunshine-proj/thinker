import { describe, expect, it } from "vitest";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/play3d/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import { POINTER_TAP, type Input3D, type MatchSetup } from "../../src/game-engine/play3d/types";
import {
  COARSE_AIM,
  FINE_AIM,
  FIXED_STEP,
  aimLineLength,
  aimPath,
  candidateShots,
  createSnooker,
  cueBall,
  restoreSnooker,
  snooker,
  snookerVerdict,
  stepSnooker,
  strike,
  type SnookerState,
} from "../../src/features/games3d/snooker/game";
import { SNOOKER_LEVELS, levelBalls, snookerLevelOf } from "../../src/features/games3d/snooker/levels";
import {
  BAULK_X,
  BLACK,
  BLUE,
  CUE,
  D_RADIUS,
  PINK,
  SPOTS,
  YELLOW,
  ballValue,
  frameBalls,
  isSnookered,
  judgeShot,
  makeOffenderPlay,
  newFrame,
  placeInD,
  respot,
  type Frame,
} from "../../src/features/games3d/snooker/rules";
import { BALL_RADIUS, isMoving, restingBall, type Ball } from "../../src/physics/mechanics/billiards";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const potted = (balls: readonly Ball[], ...ids: number[]) => balls.map((ball) => (ids.includes(ball.id) ? { ...ball, potted: true } : ball));
const frame = (changes: Partial<Frame> = {}): Frame => ({ ...newFrame(0), ballInHand: false, ...changes });
const table = () => frameBalls(15);

/** Shots per level: [5° swings, 0.25° nudges, speed, tip side, tip height]. */
const SHOTS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "straight-pot": [[0, 0, 1.5, 0, 0]],
  "angled-pot": [[0, -2, 1.5, 0, 0]],
  "middle-pocket": [[-1, 8, 1.5, 0, 0]],
  stun: [[0, 0, 0.8, 0, 0]],
  follow: [[0, 0, 1.5, 0, 0]],
  draw: [[0, 0, 2, 0, -0.5]],
  escape: [[-15, 8, 3.5, 0, 0]],
  double: [[0, -3, 1.5, 0, 0]],
  plant: [[0, 0, 1.5, 0, 0]],
  "two-at-once": [[-1, -7, 3.5, 0, 0]],
  "long-pot": [[-14, -8, 2.5, 0, 0]],
  "two-cushions": [[-6, 6, 5, 0, 0]],
  "black-off-its-spot": [[0, -10, 2, 0, 0]],
  "side-cushion": [[0, 6, 1.5, 0, 0]],
  clearance: [[0, -1, 1.5, 0, 0], [0, -8, 2, 0, 0], [-1, 7, 1.5, 0, 0]],
  "pass-it-on": [[0, 0, 1.2, 0, 0]],
  "swap-places": [[0, 0, 2.35, 0, -0.2]],
  "down-the-line": [[0, 0, 1.65, 0, 0]],
};

/** Presses the aim, power and tip keys as a player would, then strikes. */
function player(level: number) {
  let shot = -1;
  let swings = 0;
  let nudges = 0;
  return (_time: number, state: SnookerState): PlanStep3D => {
    if (state.phase !== "aim") return {};
    const plan = SHOTS[SNOOKER_LEVELS[level]!.id]![state.shots];
    if (!plan) return {};
    const [coarse, fine, speed, side, height] = plan as [number, number, number, number, number];
    if (shot !== state.shots) {
      shot = state.shots;
      swings = coarse;
      nudges = fine;
    }
    if (swings) {
      const way = Math.sign(swings);
      swings -= way;
      return { press: [way > 0 ? "swing-right" : "swing-left"] };
    }
    if (nudges) {
      const way = Math.sign(nudges);
      nudges -= way;
      return { press: [way > 0 ? "right" : "left"] };
    }
    if (Math.abs(state.speed - speed) > 0.02) return { press: [state.speed < speed ? "harder" : "softer"] };
    if (Math.abs(state.tipY - height) > 0.05) return { press: [state.tipY < height ? "tip-up" : "tip-down"] };
    if (Math.abs(state.tipX - side) > 0.05) return { press: [state.tipX < side ? "tip-right" : "tip-left"] };
    return { press: ["strike"] };
  };
}

describe("snooker levels", () => {
  it("has 5 drills and 10 trick shots, with no balls overlapping", () => {
    expect(SNOOKER_LEVELS).toHaveLength(18);
    expect(SNOOKER_LEVELS.filter((level) => level.title.startsWith("Trick")).length).toBeGreaterThanOrEqual(9);
    SNOOKER_LEVELS.forEach((spec, level) => {
      const balls = levelBalls(level);
      expect(balls[0]!.id).toBe(CUE);
      for (const a of balls) for (const b of balls) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), spec.id).toBeGreaterThanOrEqual(2 * BALL_RADIUS - 1e-3);
      expect(spec.hint.length).toBeGreaterThan(20);
      expect(snooker.describe(createSnooker(level), level)).toContain(spec.goal);
    });
  });

  it.each(SNOOKER_LEVELS.map((spec, level) => [level + 1, spec.id, level] as const))("level %i (%s) can be won with the keys", (_n, _id, level) => {
    const result = runGame3DLevel(snooker, level, player(level), 200);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.stars).toBeGreaterThanOrEqual(2);
  });

  it("every level is lost when the shots run out", () => {
    // Strike gently away from everything until no shots are left.
    SNOOKER_LEVELS.forEach((spec, level) => {
      let state = createSnooker(level);
      for (let shot = 0; shot < spec.shots; shot += 1) {
        const cue = cueBall(state.balls);
        state = { ...state, angle: Math.atan2(-cue.y, -cue.x) + Math.PI, speed: 0.05 };
        state = stepSnooker(state, press("strike"), FIXED_STEP, level);
        for (let i = 0; i < 3000 && state.phase === "rolling"; i += 1) state = stepSnooker(state, idle, FIXED_STEP, level);
      }
      expect(snookerVerdict(state).status, spec.id).toBe("lost");
    });
  });

  it("a level is lost with the keyboard by wasting every shot", () => {
    // Turn well away from the red and tap the cue ball softly, again and again.
    let swings = 36;
    const result = runGame3DLevel(snooker, 0, (_t, s) => (s.phase !== "aim" ? {} : swings-- > 0 ? { press: ["swing-right"] } : s.speed > 0.1 ? { press: ["softer"] } : { press: ["strike"] }), 300);
    expect(result.verdict.status, result.verdict.message).toBe("lost");
  });

  it("the cue-control drills need the right spin", () => {
    const draw = SNOOKER_LEVELS.findIndex((spec) => spec.id === "draw");
    let state = strike(createSnooker(draw), createSnooker(draw).angle, 2);
    for (let i = 0; i < 3000 && state.phase === "rolling"; i += 1) state = stepSnooker(state, idle, FIXED_STEP, draw);
    expect(state.won).toBe(false);
    expect(state.message).toMatch(/ring|cushion|pot|in/i);
    // A failed trick puts the balls back.
    expect(cueBall(state.balls).x).toBeCloseTo(snookerLevelOf(draw).balls[0]![1], 9);
  });
});

describe("snooker camera", () => {
  it("starts the momentum drills, whose ring is far up the table, with the whole table in view", () => {
    const wide = SNOOKER_LEVELS.filter((_, level) => snooker.startsWide!(level)).map((level) => level.id);
    expect(wide).toEqual(["pass-it-on", "swap-places", "down-the-line"]);
  });
});

describe("snooker controls", () => {
  it("pull back from the cue ball to aim and strike; tap to aim; the tip stays on the ball", () => {
    const start = createSnooker(0);
    const cue = cueBall(start.balls);
    expect(snooker.claimsPointer(start, { x: cue.x + 0.1, y: cue.y })).toBe(true);
    expect(snooker.claimsPointer(start, { x: cue.x + 0.5, y: cue.y })).toBe(false);
    const tapped = stepSnooker(start, { ...press(POINTER_TAP), pointer: { ground: { x: cue.x, y: cue.y + 1 }, down: false, claimed: false } }, FIXED_STEP, 0);
    expect(tapped.angle).toBeCloseTo(Math.PI / 2, 9);
    const down = stepSnooker(start, { ...press(POINTER_DOWN), pointer: { ground: cue, down: true, claimed: true } }, FIXED_STEP, 0);
    const pulled = stepSnooker(down, { ...idle, pointer: { ground: { x: cue.x - 0.2, y: cue.y }, down: true, claimed: true } }, FIXED_STEP, 0);
    expect(pulled.speed).toBeCloseTo(2, 9);
    expect(pulled.angle).toBeCloseTo(0, 9);
    const gone = stepSnooker(pulled, { ...press(POINTER_UP), pointer: { ground: { x: cue.x - 0.2, y: cue.y }, down: false, claimed: true } }, FIXED_STEP, 0);
    expect(gone.phase).toBe("rolling");
    expect(isMoving(cueBall(gone.balls))).toBe(true);
    let spun = start;
    for (let i = 0; i < 12; i += 1) spun = stepSnooker(spun, press("tip-up"), FIXED_STEP, 0);
    expect(spun.tipY).toBe(0.5);
    expect(snooker.pad!(spun)?.text).toBe("follow");
    expect(stepSnooker(spun, press("tip-center"), FIXED_STEP, 0).tipY).toBe(0);
    const swung = stepSnooker(start, press("swing-right"), FIXED_STEP, 0);
    expect(swung.angle - start.angle).toBeCloseTo(COARSE_AIM, 12);
    expect(stepSnooker(start, press("left"), FIXED_STEP, 0).angle - start.angle).toBeCloseTo(-FINE_AIM, 12);
  });

  it("shows a shorter aim line on later levels", () => {
    expect(aimLineLength(0, false)).toBeGreaterThan(aimLineLength(10, false));
    expect(aimPath(createSnooker(0), 0).length).toBeGreaterThanOrEqual(2);
    expect(aimPath({ ...createSnooker(0), phase: "rolling" }, 0)).toEqual([]);
  });
});

describe("snooker rules", () => {
  it("sets up a frame with the colours on their spots", () => {
    expect(table()).toHaveLength(22);
    expect(frameBalls(6)).toHaveLength(13);
    expect(table().find((ball) => ball.id === BLUE)).toMatchObject({ x: 0, y: 0 });
    expect(ballValue(BLACK)).toBe(7);
  });

  it("scores a red then a colour, which goes back on its spot", () => {
    const red = judgeShot(frame(), potted(table(), 1), { firstHit: 1, potted: [1] });
    expect(red.points).toBe(1);
    expect(red.frame).toMatchObject({ scores: [1, 0], turn: 0, on: "colour" });
    const black = judgeShot(red.frame, potted(red.balls, BLACK), { firstHit: BLACK, potted: [BLACK] });
    expect(black.frame).toMatchObject({ scores: [8, 0], turn: 0, on: "red" });
    expect(black.balls.find((ball) => ball.id === BLACK)!.potted).toBe(false);
    const miss = judgeShot(black.frame, black.balls, { firstHit: 2, potted: [] });
    expect(miss.frame).toMatchObject({ scores: [8, 0], turn: 1, on: "red" });
    expect(miss.foul).toBe(false);
  });

  it("penalises fouls with at least four points, or the value of the ball concerned", () => {
    const cases: [string, Frame, number[], number | null, number][] = [
      ["hit nothing", frame(), [], null, 4],
      ["hit the black first", frame(), [], BLACK, 7],
      ["in-off", frame(), [CUE], 1, 4],
      ["potted the pink when on reds", frame(), [PINK], 1, 6],
      ["hit a red when on a colour", frame({ on: "colour" }), [], 1, 4],
      ["wrong colour in the sequence", frame({ on: YELLOW }), [], BLUE, 5],
    ];
    for (const [name, before, down, firstHit, points] of cases) {
      const balls = typeof before.on === "number" ? potted(table(), ...Array.from({ length: 15 }, (_, i) => i + 1), ...down) : potted(table(), ...down);
      const result = judgeShot(before, balls, { firstHit, potted: down });
      expect(result.foul, name).toBe(true);
      expect(result.frame.scores[1], name).toBe(points);
      expect(result.frame.turn, name).toBe(1);
      expect(result.frame.mayReplay, name).toBe(true);
      expect(result.frame.ballInHand, name).toBe(down.includes(CUE));
    }
  });

  it("awards a free ball after a foul that leaves a snooker, and lets the offender be sent back", () => {
    const cue = restingBall(CUE, -1, 0);
    const blocker = restingBall(BLACK, -0.5, 0);
    const red = restingBall(1, 0.5, 0);
    expect(isSnookered([cue, blocker, red], "red")).toBe(true);
    expect(isSnookered([cue, { ...blocker, y: 0.5 }, red], "red")).toBe(false);
    const result = judgeShot(frame(), [cue, blocker, red], { firstHit: null, potted: [] });
    expect(result.frame.freeBall).toBe(true);
    // The first ball hit counts as nominated: potting it scores the value of the ball on.
    const free = judgeShot(result.frame, potted([cue, blocker, red], BLACK), { firstHit: BLACK, potted: [BLACK] });
    expect(free.points).toBe(1);
    expect(free.balls.find((ball) => ball.id === BLACK)!.potted).toBe(false);
    expect(free.frame.on).toBe("colour");
    const sentBack = makeOffenderPlay(result.frame);
    expect(sentBack).toMatchObject({ turn: 0, freeBall: false, mayReplay: false });
    expect(makeOffenderPlay(sentBack)).toBe(sentBack);
  });

  it("clears the colours in order and ends the frame, re-spotting the black on a tie", () => {
    const only = (...ids: number[]) => table().map((ball) => ({ ...ball, potted: ball.id !== CUE && !ids.includes(ball.id) }));
    const yellow = judgeShot(frame({ on: YELLOW }), potted(only(YELLOW, BLACK), YELLOW), { firstHit: YELLOW, potted: [YELLOW] });
    expect(yellow.balls.find((ball) => ball.id === YELLOW)!.potted).toBe(true);
    expect(yellow.frame.on).toBe(BLACK);
    const win = judgeShot(yellow.frame, potted(yellow.balls, BLACK), { firstHit: BLACK, potted: [BLACK] });
    expect(win.frame.winner).toBe(0);
    const tie = judgeShot(frame({ on: BLACK, scores: [10, 17] }), potted(only(BLACK), BLACK), { firstHit: BLACK, potted: [BLACK] });
    expect(tie.frame).toMatchObject({ winner: null, on: BLACK, ballInHand: true, turn: 1 });
    expect(tie.balls.find((ball) => ball.id === BLACK)!.potted).toBe(false);
    // After the last red, one colour of choice goes back, then the sequence starts at yellow.
    const lastRed = judgeShot(frame(), only(YELLOW, GREENISH, BLACK), { firstHit: 1, potted: [1] });
    expect(lastRed.frame.on).toBe("colour");
    const after = judgeShot(lastRed.frame, potted(lastRed.balls, BLACK), { firstHit: BLACK, potted: [BLACK] });
    expect(after.balls.find((ball) => ball.id === BLACK)!.potted).toBe(false);
    expect(after.frame.on).toBe(YELLOW);
  });

  it("re-spots on the next free spot and keeps a ball in hand inside the D", () => {
    const occupied = [restingBall(1, SPOTS[BLUE]!.x, 0), { ...restingBall(BLUE, 0, 0), potted: true }];
    expect(respot(occupied, BLUE).find((ball) => ball.id === BLUE)).toMatchObject(SPOTS[BLACK]!);
    const spot = placeInD([], 5, 5)!;
    expect(spot.x).toBeLessThanOrEqual(BAULK_X);
    expect(Math.hypot(spot.x - BAULK_X, spot.y)).toBeLessThanOrEqual(D_RADIUS + 1e-9);
    expect(placeInD([restingBall(1, BAULK_X - 0.1, 0)], BAULK_X - 0.1, 0)).toBeNull();
  });
});

const GREENISH = 17;

describe("a snooker match", () => {
  const match = (skill: MatchSetup["skill"], opponent: MatchSetup["opponent"] = "computer"): MatchSetup => ({ opponent, skill, arena: 0 });
  function until(state: SnookerState, done: (s: SnookerState) => boolean, limit = 6000) {
    let current = state;
    for (let i = 0; i < limit && !done(current); i += 1) current = stepSnooker(current, idle, FIXED_STEP, 0);
    return current;
  }

  it("starts with the ball in hand; the player places it, breaks, and the computer takes its turn", () => {
    let state = createSnooker(0, match("medium"));
    expect(state.phase).toBe("place");
    const moved = stepSnooker(state, press("right"), FIXED_STEP, 0);
    expect(cueBall(moved.balls).y).toBeGreaterThan(cueBall(state.balls).y);
    state = stepSnooker(moved, press("strike"), FIXED_STEP, 0);
    expect(state.phase).toBe("aim");
    // Strike away from everything: a foul, so the computer comes to the table.
    state = stepSnooker({ ...state, angle: Math.PI, speed: 0.3 }, press("strike"), FIXED_STEP, 0);
    state = until(state, (s) => s.phase !== "rolling");
    expect(state.frame!.turn).toBe(1);
    expect(state.frame!.scores[1]).toBeGreaterThanOrEqual(4);
    expect(snooker.available!(state, "play-again")).toBe(false);
    const computerShot = until(state, (s) => s.phase === "rolling");
    expect(computerShot.shots).toBe(state.shots + 1);
    expect(snooker.pills!(state, 0)[0]).toMatch(/You 0 · Computer \d+/);
  });

  it("the computer finds a pot when one is on", () => {
    const base = createSnooker(0, match("hard"));
    const balls = [restingBall(CUE, 1.0, 0.3), restingBall(1, 1.4, 0.6), restingBall(BLACK, -1, -0.5)];
    let state: SnookerState = { ...base, balls, phase: "aim", frame: { ...base.frame!, turn: 1, ballInHand: false } };
    expect(candidateShots(balls, state.frame!).length).toBeGreaterThan(5);
    state = until(state, (s) => s.phase === "rolling");
    state = until(state, (s) => s.phase !== "rolling");
    expect(state.frame!.scores[1]).toBe(1);
  });

  it("two players take turns, and a saved match can be restored", () => {
    let state = createSnooker(0, match("easy", "player"));
    state = stepSnooker(state, press("strike"), FIXED_STEP, 0);
    state = stepSnooker({ ...state, angle: Math.PI, speed: 0.3 }, press("strike"), FIXED_STEP, 0);
    state = until(state, (s) => s.phase !== "rolling");
    expect(snooker.pills!(state, 0)[1]).toMatch(/Player 2's turn/);
    expect(snooker.available!(state, "play-again")).toBe(true);
    expect(restoreSnooker(JSON.parse(JSON.stringify(state)))).toMatchObject({ phase: state.phase, shots: 1 });
    expect(restoreSnooker({ ...state, balls: "no" })).toBeNull();
    expect(restoreSnooker(createSnooker(0))).toBeNull();
    const back = stepSnooker({ ...state, phase: "aim" }, press("play-again"), FIXED_STEP, 0);
    expect(back.frame!.turn).toBe(0);
  });

  it("ends with a winner", () => {
    const base = createSnooker(0, match("easy"));
    const done: SnookerState = { ...base, phase: "done", frame: { ...base.frame!, winner: 1, scores: [3, 40] } };
    expect(snookerVerdict(done)).toMatchObject({ status: "lost", message: expect.stringContaining("Computer wins") });
    expect(snookerVerdict({ ...done, match: match("easy", "player") }).status).toBe("won");
  });
});
