import { otherSide, type Side } from "../../../game-engine/play3d/duel/turns";
import { BALL_RADIUS, HALF_LENGTH, restingBall, type Ball, type TableEvent } from "../../../physics/mechanics/billiards";

/**
 * The rules of a snooker frame (ROADMAP task 246), as pure functions of what a shot did.
 *
 * Covered: reds and colours in turn, then the colours in order; scoring; fouls and their values (at least 4); in-off
 * and ball in hand in the D; free ball after a foul that leaves the next player snookered; making the offender play
 * again; re-spotting; the end of the frame and the re-spotted black on a tie.
 * Not covered: the "foul and a miss" rule (it needs a referee's judgement), touching-ball and push-shot fouls, and
 * jump shots (the cue is level). The colour or free ball you hit first counts as the one you nominated.
 */
export const CUE = 0;
export const YELLOW = 16;
export const GREEN = 17;
export const BROWN = 18;
export const BLUE = 19;
export const PINK = 20;
export const BLACK = 21;
export const COLOURS = [YELLOW, GREEN, BROWN, BLUE, PINK, BLACK] as const;
export const isRed = (id: number) => id >= 1 && id <= 15;
export const isColour = (id: number) => id >= YELLOW && id <= BLACK;
export const ballValue = (id: number): number => (isRed(id) ? 1 : isColour(id) ? id - 14 : 0);
export const ballName = (id: number): string => (id === CUE ? "cue ball" : isRed(id) ? "red" : (["yellow", "green", "brown", "blue", "pink", "black"][id - YELLOW] as string));

export const BAULK_X = -HALF_LENGTH + 0.737;
export const D_RADIUS = 0.292;
export const SPOTS: Readonly<Record<number, { readonly x: number; readonly y: number }>> = Object.freeze({
  [YELLOW]: { x: BAULK_X, y: -D_RADIUS },
  [GREEN]: { x: BAULK_X, y: D_RADIUS },
  [BROWN]: { x: BAULK_X, y: 0 },
  [BLUE]: { x: 0, y: 0 },
  [PINK]: { x: HALF_LENGTH / 2, y: 0 },
  [BLACK]: { x: HALF_LENGTH - 0.324, y: 0 },
});

/** The balls at the start of a frame with this many reds (a triangle behind the pink). */
export function frameBalls(reds: number): readonly Ball[] {
  const balls: Ball[] = [restingBall(CUE, BAULK_X - 0.1, -0.14)];
  const apex = SPOTS[PINK]!.x + 2 * BALL_RADIUS + 0.002;
  let id = 1;
  for (let row = 0; id <= reds; row += 1) {
    for (let i = 0; i <= row && id <= reds; i += 1) balls.push(restingBall(id++, apex + row * (BALL_RADIUS * Math.sqrt(3) + 0.0006), (i - row / 2) * (2 * BALL_RADIUS + 0.0008)));
  }
  for (const colour of COLOURS) balls.push(restingBall(colour, SPOTS[colour]!.x, SPOTS[colour]!.y));
  return balls;
}

/** What the player at the table must hit: a red, a colour of their choice, or one particular colour. */
export type BallOn = "red" | "colour" | number;

export interface Frame {
  readonly scores: readonly [number, number];
  readonly turn: Side;
  readonly on: BallOn;
  readonly visit: number;
  readonly ballInHand: boolean;
  readonly freeBall: boolean;
  /** After a foul the incoming player may make the offender play again. */
  readonly mayReplay: boolean;
  readonly winner: Side | null;
  readonly message: string;
}

export const newFrame = (breaker: Side = 0): Frame => ({ scores: [0, 0], turn: breaker, on: "red", visit: 0, ballInHand: true, freeBall: false, mayReplay: false, winner: null, message: "Break off: place the cue ball in the D." });

const onTable = (balls: readonly Ball[]) => balls.filter((ball) => !ball.potted);
const redsLeft = (balls: readonly Ball[]) => onTable(balls).filter((ball) => isRed(ball.id)).length;
const lowestColour = (balls: readonly Ball[]): number => COLOURS.find((id) => balls.some((ball) => ball.id === id && !ball.potted)) ?? BLACK;
const nextOn = (balls: readonly Ball[]): BallOn => (redsLeft(balls) > 0 ? "red" : lowestColour(balls));

/** The balls on the table that count as "on". */
export function ballsOn(on: BallOn, balls: readonly Ball[]): readonly number[] {
  return onTable(balls)
    .map((ball) => ball.id)
    .filter((id) => (on === "red" ? isRed(id) : on === "colour" ? isColour(id) : id === on));
}

export const describeOn = (frame: Pick<Frame, "on" | "freeBall">): string =>
  (frame.freeBall ? "free ball, or " : "") + (frame.on === "red" ? "a red" : frame.on === "colour" ? "any colour" : `the ${ballName(frame.on)}`);

function pathBlocked(from: Ball, angle: number, length: number, blockers: readonly Ball[]): boolean {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  return blockers.some((ball) => {
    const t = Math.max(0, Math.min(length, (ball.x - from.x) * dx + (ball.y - from.y) * dy));
    return Math.hypot(ball.x - from.x - dx * t, ball.y - from.y - dy * t) < 2 * BALL_RADIUS - 1e-6;
  });
}

/** True when no ball on can be hit on both of its edges in a straight line. */
export function isSnookered(balls: readonly Ball[], on: BallOn): boolean {
  const cue = balls.find((ball) => ball.id === CUE)!;
  const targets = ballsOn(on, balls);
  if (targets.length === 0) return false;
  return targets.every((id) => {
    const target = balls.find((ball) => ball.id === id)!;
    const distance = Math.hypot(target.x - cue.x, target.y - cue.y);
    const middle = Math.atan2(target.y - cue.y, target.x - cue.x);
    const edge = Math.asin(Math.min(1, (2 * BALL_RADIUS) / distance));
    const reach = Math.sqrt(Math.max(0, distance ** 2 - (2 * BALL_RADIUS) ** 2));
    const blockers = onTable(balls).filter((ball) => ball.id !== CUE && !targets.includes(ball.id));
    return [-edge, edge].some((side) => pathBlocked(cue, middle + side * 0.999, reach, blockers));
  });
}

const free = (balls: readonly Ball[], x: number, y: number, self: number) => balls.every((ball) => ball.potted || ball.id === self || Math.hypot(ball.x - x, ball.y - y) >= 2 * BALL_RADIUS);

/** Puts a colour back: on its spot, else the highest free spot, else as near its own as it fits, towards the top cushion first. */
export function respot(balls: readonly Ball[], id: number): readonly Ball[] {
  const own = SPOTS[id]!;
  let place = [own, ...[...COLOURS].reverse().map((colour) => SPOTS[colour]!)].find((spot) => free(balls, spot.x, spot.y, id));
  for (const direction of [1, -1]) {
    for (let step = 1; !place && Math.abs(own.x + direction * step * 0.002) < HALF_LENGTH - BALL_RADIUS; step += 1) {
      const x = own.x + direction * step * 0.002;
      if (free(balls, x, own.y, id)) place = { x, y: own.y };
    }
  }
  const spot = place ?? own;
  return balls.map((ball) => (ball.id === id ? restingBall(id, spot.x, spot.y) : ball));
}

/** The nearest legal place for a ball in hand: inside the D and clear of other balls. */
export function placeInD(balls: readonly Ball[], x: number, y: number): { readonly x: number; readonly y: number } | null {
  const dx = Math.min(0, x - BAULK_X);
  const length = Math.hypot(dx, y);
  const scale = length > D_RADIUS ? D_RADIUS / length : 1;
  const spot = { x: BAULK_X + dx * scale, y: y * scale };
  return free(balls, spot.x, spot.y, CUE) ? spot : null;
}

export interface ShotFacts {
  readonly firstHit: number | null;
  readonly potted: readonly number[];
}

export function shotFacts(events: readonly TableEvent[]): ShotFacts {
  let firstHit: number | null = null;
  const potted: number[] = [];
  for (const event of events) {
    if (event.kind === "ball" && firstHit === null && (event.a === CUE || event.b === CUE)) firstHit = event.a === CUE ? event.b : event.a;
    if (event.kind === "pot") potted.push(event.a);
  }
  return { firstHit, potted };
}

/** Applies the rules to a finished shot. `balls` are the positions after it. */
export function judgeShot(frame: Frame, balls: readonly Ball[], facts: ShotFacts): { readonly frame: Frame; readonly balls: readonly Ball[]; readonly foul: boolean; readonly points: number } {
  const { firstHit, potted } = facts;
  const { on, turn } = frame;
  // Which balls were on before the shot, counting the ones it potted.
  const before = balls.map((ball) => (potted.includes(ball.id) ? { ...ball, potted: false } : ball));
  const real = ballsOn(on, before);
  const lastBlack = on === BLACK && redsLeft(before) === 0;
  const nominated = frame.freeBall && firstHit !== null && !real.includes(firstHit) ? firstHit : null;
  const colourChoice = on === "colour" && firstHit !== null && isColour(firstHit) ? firstHit : null;
  const valueOn = on === "red" ? 1 : on === "colour" ? ballValue(colourChoice ?? YELLOW) : ballValue(on);

  const wrongFirst = firstHit !== null && nominated === null && !real.includes(firstHit);
  const legal = (id: number) => id === nominated || (on === "colour" ? id === colourChoice : real.includes(id));
  const illegalPots = potted.filter((id) => id !== CUE && !legal(id));
  const reasons: string[] = [];
  if (firstHit === null) reasons.push("the cue ball hit nothing");
  if (wrongFirst) reasons.push(`the ${ballName(firstHit!)} was hit first`);
  if (potted.includes(CUE)) reasons.push("the cue ball went in");
  if (illegalPots.length > 0) reasons.push(`the wrong ball was potted`);
  const foul = reasons.length > 0;

  let points = 0;
  if (!foul) {
    const scored = potted.filter(legal);
    if (on === "red") points = scored.length;
    else if (scored.length > 0) points = valueOn;
  }
  const penalty = foul ? Math.max(4, valueOn, wrongFirst ? ballValue(firstHit!) : 0, ...illegalPots.map(ballValue)) : 0;

  const scores: [number, number] = [...frame.scores];
  if (foul) scores[otherSide(turn)] += penalty;
  else scores[turn] += points;

  // Colours go back unless they were potted legally in the closing sequence.
  let table = balls;
  const sequence = typeof on === "number";
  for (const id of potted.filter(isColour)) if (foul || !sequence || id === nominated) table = respot(table, id);

  const continues = !foul && points > 0;
  const next: Side = continues ? turn : otherSide(turn);
  let upNext: BallOn = nextOn(table);
  if (continues && (on === "red" || (sequence && nominated !== null && potted.includes(nominated) && !potted.includes(on)))) upNext = on === "red" ? "colour" : on;
  const ballInHand = potted.includes(CUE);

  let winner: Side | null = null;
  let message = foul ? `Foul, ${reasons[0]}: ${penalty} points to the other player.` : points > 0 ? `${points} point${points === 1 ? "" : "s"}. Carry on.` : "No pot. Turn passes.";
  const cleared = table.every((ball) => ball.id === CUE || ball.potted);
  if (cleared || (lastBlack && (foul || points > 0))) {
    if (scores[0] === scores[1]) {
      table = respot(table, BLACK);
      return { frame: { scores, turn: otherSide(turn), on: BLACK, visit: frame.visit + 1, ballInHand: true, freeBall: false, mayReplay: false, winner: null, message: "Scores level: the black is re-spotted." }, balls: table, foul, points };
    }
    winner = scores[0] > scores[1] ? 0 : 1;
    message = `Frame over, ${scores[0]} to ${scores[1]}.`;
  }
  const freeBall = foul && !ballInHand && winner === null && isSnookered(table, upNext);
  if (freeBall) message += " Free ball!";
  return {
    frame: { scores, turn: next, on: upNext, visit: continues ? frame.visit : frame.visit + 1, ballInHand, freeBall, mayReplay: foul && winner === null, winner, message },
    balls: table,
    foul,
    points,
  };
}

/** The incoming player sends the offender back to the table. */
export function makeOffenderPlay(frame: Frame): Frame {
  if (!frame.mayReplay) return frame;
  return { ...frame, turn: otherSide(frame.turn), freeBall: false, mayReplay: false, message: "Play again from where the balls lie." };
}
