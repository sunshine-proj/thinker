import { restingBall, type Ball } from "../../../physics/mechanics/billiards";
import { BLACK, BLUE, BROWN, CUE, PINK, YELLOW } from "./rules";

/** Practice drills and trick shots (ROADMAP task 247). Positions in metres from the centre of the table. */
export interface SnookerLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly balls: readonly (readonly [id: number, x: number, y: number])[];
  /** Balls that must all be potted. */
  readonly pot: readonly number[];
  readonly shots: number;
  /** The cue ball must touch this many cushions before it touches a ball. */
  readonly cushionsFirst?: number;
  /** Where the cue ball must come to rest on the shot that finishes the level. */
  readonly leave?: { readonly x: number; readonly y: number; readonly radius: number };
  /** The cue ball may not touch a cushion, so the ring can only be reached with the right spin. */
  readonly cueOffCushions?: boolean;
  /** All the balls must go down in a single shot. */
  readonly together?: boolean;
  /** A ball that must come to rest in this ring: the momentum drills. */
  readonly park?: { readonly ball: number; readonly x: number; readonly y: number; readonly radius: number };
}

export const SNOOKER_LEVELS: readonly SnookerLevel[] = Object.freeze([
  { id: "straight-pot", title: "Drill: straight pot", goal: "Pot the red into the corner pocket.", hint: "Cue ball, red and pocket are in one line. Medium pace.", balls: [[CUE, 1.0, 0.3], [1, 1.4, 0.6]], pot: [1], shots: 3 },
  { id: "angled-pot", title: "Drill: the angle", goal: "Pot the red. It goes along the line joining the two ball centres at contact.", hint: "Aim at where the cue ball must be to touch the red on the side away from the pocket.", balls: [[CUE, 0.7, 0.2], [1, 1.35, 0.55]], pot: [1], shots: 3 },
  { id: "middle-pocket", title: "Drill: middle pocket", goal: "Pot the blue into a middle pocket.", hint: "A thin enough contact sends the blue straight across.", balls: [[CUE, -0.45, -0.1], [BLUE, 0, 0.45]], pot: [BLUE], shots: 3 },
  { id: "stun", title: "Drill: stop shot", goal: "Pot the red and leave the cue ball in the ring, where the red was, without touching a cushion.", hint: "Strike the centre of the cue ball firmly: on a full hit it stops dead.", balls: [[CUE, 1.072, 0.355], [1, 1.45, 0.64]], pot: [1], shots: 4, leave: { x: 1.41, y: 0.61, radius: 0.16 }, cueOffCushions: true },
  { id: "follow", title: "Drill: follow through", goal: "Pot the red and make the cue ball roll on after it into the ring, without touching a cushion.", hint: "Strike above centre. Top spin drives the cue ball forward after the hit.", balls: [[CUE, 0.55, -0.04], [1, 0.95, 0.27]], pot: [1], shots: 4, leave: { x: 1.3, y: 0.54, radius: 0.22 }, cueOffCushions: true },
  { id: "draw", title: "Drill: screw back", goal: "Pot the red and draw the cue ball back into the ring, without touching a cushion.", hint: "Strike well below centre and firmly. Back spin pulls the cue ball back.", balls: [[CUE, 0.9, 0.23], [1, 1.35, 0.57]], pot: [1], shots: 4, leave: { x: 0.95, y: 0.27, radius: 0.22 }, cueOffCushions: true },
  { id: "escape", title: "Trick: round the blocker", goal: "A black is in the way. Hit a cushion first, then pot the red.", hint: "Aim at the mirror image of the red behind the top cushion.", balls: [[CUE, -0.2, 0.2], [BLACK, 0.15, 0.2], [1, 0.55, 0.2]], pot: [1], shots: 4, cushionsFirst: 1 },
  { id: "double", title: "Trick: the double", goal: "Bounce the red off a cushion into a pocket.", hint: "The red leaves the cushion at nearly the angle it arrived.", balls: [[CUE, -0.1, -0.45], [1, 0.05, 0.4], [PINK, 0.25, 0.55]], pot: [1], shots: 4 },
  { id: "plant", title: "Trick: the plant", goal: "Two reds are touching in line with the pocket. Pot the far one.", hint: "The momentum passes through the first red to the second, along their line of centres.", balls: [[CUE, 0.75, 0.05], [1, 1.35, 0.555], [2, 1.394, 0.5882]], pot: [2], shots: 3 },
  { id: "two-at-once", title: "Trick: two in one", goal: "Pot both reds with a single shot.", hint: "Hit between them so that each is pushed towards its own corner.", balls: [[CUE, 1.0, 0], [1, 1.62, 0.062], [2, 1.62, -0.062]], pot: [1, 2], shots: 5, together: true },
  { id: "long-pot", title: "Trick: the long pot", goal: "Pot the yellow into the far corner, the length of the table.", hint: "A small error grows with distance. Use the fine aim arrows.", balls: [[CUE, -1.2, -0.5], [YELLOW, 0.5, 0.25]], pot: [YELLOW], shots: 5 },
  { id: "two-cushions", title: "Trick: two cushions", goal: "Send the cue ball off two cushions before it pots the red.", hint: "Go into the corner area: off one cushion, then the next, then the red.", balls: [[CUE, -0.5, 0], [BROWN, -0.2, 0], [1, 0.6, 0.05]], pot: [1], shots: 6, cushionsFirst: 2 },
  { id: "black-off-its-spot", title: "Trick: black from its spot", goal: "The pink is nearly in the way. Pot the black.", hint: "There is a gap past the pink on one side.", balls: [[CUE, 0.55, -0.28], [PINK, 0.95, -0.1], [BLACK, 1.46, 0]], pot: [BLACK], shots: 4 },
  { id: "side-cushion", title: "Trick: along the rail", goal: "The red is tight on the cushion. Run it into the corner.", hint: "Hit the red and the cushion almost together, at an easy pace.", balls: [[CUE, 0.3, 0.45], [1, 1.1, 0.862]], pot: [1], shots: 4 },
  { id: "clearance", title: "Trick: the clearance", goal: "Pot all three colours in five shots.", hint: "Plan where the cue ball stops, not only the pot.", balls: [[CUE, 0.2, 0], [YELLOW, 0.1, 0.62], [BLUE, 0.9, -0.55], [PINK, 1.4, 0.5]], pot: [YELLOW, BLUE, PINK], shots: 5 },
  // The momentum drills that took in Cart Collider (PRD §5.8).
  { id: "pass-it-on", title: "Momentum: pass it on", goal: "Hit the red full on so that it stops in the ring. It leaves with almost all of the cue ball's momentum.", hint: "A harder strike gives more momentum, so the red runs further. Try, watch, adjust the pace.", balls: [[CUE, -1.1, 0], [1, -0.6, 0]], pot: [], shots: 5, park: { ball: 1, x: 0.9, y: 0, radius: 0.12 } },
  { id: "swap-places", title: "Momentum: swap over", goal: "Stop the cue ball in the ring where the red stands, and send the red on into the far ring.", hint: "Equal masses meeting full on nearly swap velocities. Strike the centre, firmly.", balls: [[CUE, -1.0, 0], [1, -0.65, 0]], pot: [], shots: 6, leave: { x: -0.68, y: 0, radius: 0.16 }, park: { ball: 1, x: 0.8, y: 0, radius: 0.3 } },
  { id: "down-the-line", title: "Momentum: down the line", goal: "Pass momentum through the red to the yellow, and stop the yellow in the ring.", hint: "Each collision hands on most of the momentum, so strike harder than for one ball.", balls: [[CUE, -1.2, 0], [1, -0.75, 0], [YELLOW, -0.3, 0]], pot: [], shots: 6, park: { ball: YELLOW, x: 1.0, y: 0, radius: 0.15 } },
]);

export const snookerLevelOf = (level: number): SnookerLevel => SNOOKER_LEVELS[Math.min(SNOOKER_LEVELS.length - 1, Math.max(0, level))] as SnookerLevel;
/** The balls a level is about: those to pot, or the one to park. */
export const targetBalls = (level: SnookerLevel): readonly number[] => (level.park ? [level.park.ball] : level.pot);
export const levelBalls = (level: number): readonly Ball[] => snookerLevelOf(level).balls.map(([id, x, y]) => restingBall(id, x, y));
