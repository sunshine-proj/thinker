import { LUNAR_GRAVITY, STANDARD_GRAVITY } from "../../../physics/core";
import type { GolfCourse, GolfObstacle, GolfWall, GolfZone, TerrainFeature, Vector } from "../../../physics/mechanics/miniGolf";

/**
 * The eighteen holes of Mini Golf. Plan coordinates in metres. Holes 1–10 keep the order and names of Mini Golf
 * Planet, so saved results carry over level for level (PRD §5.8).
 */
export type GolfThemeId = "meadow" | "moon" | "frost" | "desert";

export interface GolfHole {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly par: number;
  readonly theme: GolfThemeId;
  readonly tee: Vector;
  readonly course: GolfCourse;
}

export const COURSE_BOUNDS = Object.freeze({ x0: 0.4, y0: 0.9, x1: 9.2, y1: 4.9 });
export const WOOD = 0.6;
export const BUMPER = 0.92;

const wall = (x0: number, y0: number, x1: number, y1: number, restitution = WOOD): GolfWall => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, restitution });
const { x0, y0, x1, y1 } = COURSE_BOUNDS;
const BORDER: readonly GolfWall[] = [wall(x0, y0, x1, y0), wall(x1, y0, x1, y1), wall(x1, y1, x0, y1), wall(x0, y1, x0, y0)];
const zone = (surface: GolfZone["surface"], ax: number, ay: number, bx: number, by: number): GolfZone => ({ surface, x0: ax, y0: ay, x1: bx, y1: by });
const ramp = (axis: "x" | "y", from: number, to: number, rise: number): TerrainFeature => ({ kind: "ramp", axis, from, to, rise });
const mound = (x: number, y: number, height: number, radius: number): TerrainFeature => ({ kind: "mound", x, y, height, radius });
const windmill = (x: number, y: number, length: number, angularSpeed: number, blades = 4): GolfObstacle => ({ kind: "spinner", x, y, length, blades, angularSpeed, phase: 0.4, restitution: WOOD });
const gate = (x: number, ya: number, yb: number, travel: number, period: number): GolfObstacle => ({ kind: "slider", a: { x, y: ya }, b: { x, y: yb }, travel: { x: 0, y: travel }, period, phase: 0, restitution: WOOD });

const course = (hole: Vector, extra: Partial<GolfCourse> = {}): GolfCourse => ({ zones: [], terrain: [], obstacles: [], hole, gravity: STANDARD_GRAVITY, ...extra, walls: [...BORDER, ...(extra.walls ?? [])] });

export const GOLF_HOLES: readonly GolfHole[] = Object.freeze([
  { id: "straight-shot", title: "Straight shot", goal: "Pull back from the ball and let go to putt. Too hard, and it skips over the cup!", hint: "Aim straight at the flag. A medium putt is enough.", par: 2, theme: "meadow", tee: { x: 1.4, y: 2.9 }, course: course({ x: 5.6, y: 2.9 }) },
  { id: "bank-shot", title: "Bank shot", goal: "A wall is in the way. Bounce the ball off the side wall!", hint: "Aim at a point on the top wall, halfway to the flag.", par: 3, theme: "meadow", tee: { x: 1.4, y: 3.8 }, course: course({ x: 7.6, y: 3.8 }, { walls: [wall(4.5, 2.2, 4.5, 4.9)] }) },
  { id: "ice-rink", title: "Ice rink", goal: "The middle is ice: the ball hardly slows down on it. Putt gently!", hint: "Use much less power than on grass.", par: 2, theme: "frost", tee: { x: 1.4, y: 2.9 }, course: course({ x: 7.6, y: 2.9 }, { zones: [zone("ice", 2.5, 0.9, 6.5, 4.9)] }) },
  { id: "sand-trap", title: "Sand trap", goal: "Sand swallows the ball's speed. Go around it, or hit it hard.", hint: "There is grass above and below the sand.", par: 3, theme: "desert", tee: { x: 1.4, y: 2.9 }, course: course({ x: 8.0, y: 2.9 }, { zones: [zone("sand", 4.0, 1.9, 6.0, 3.9)] }) },
  { id: "hillside", title: "Hillside", goal: "The green tilts. Watch the ball curve downhill and aim above the flag!", hint: "Aim a little up the hill from the flag.", par: 2, theme: "meadow", tee: { x: 1.4, y: 3.2 }, course: course({ x: 7.2, y: 2.2 }, { terrain: [ramp("y", 1.0, 4.8, -0.2)] }) },
  { id: "the-bowl", title: "The bowl", goal: "Down into the hollow and up the other side. How hard do you need to putt?", hint: "Go straight through the middle with enough speed to climb out.", par: 3, theme: "meadow", tee: { x: 1.3, y: 2.9 }, course: course({ x: 8.1, y: 2.9 }, { terrain: [mound(4.7, 2.9, -0.2, 0.85)] }) },
  { id: "moon-hole", title: "Moon hole", goal: "Welcome to the Moon! Gravity is six times weaker. How far will a gentle putt roll?", hint: "Less than half the power you would use on Earth.", par: 2, theme: "moon", tee: { x: 1.4, y: 2.9 }, course: course({ x: 7.6, y: 2.9 }, { gravity: LUNAR_GRAVITY }) },
  { id: "water-hazard", title: "Water hazard", goal: "Ponds! Fall in and you lose a stroke. Find the way between them.", hint: "The dry strip is exactly in front of the flag.", par: 3, theme: "meadow", tee: { x: 1.4, y: 2.9 }, course: course({ x: 8.1, y: 2.9 }, { zones: [zone("water", 3.6, 0.9, 5.6, 2.55), zone("water", 3.6, 3.25, 5.6, 4.9)] }) },
  { id: "pinball-alley", title: "Pinball alley", goal: "Red bumpers keep almost all the speed. Bank your way in!", hint: "Take it in short hops, one bumper at a time.", par: 4, theme: "desert", tee: { x: 1.3, y: 1.7 }, course: course({ x: 7.6, y: 4.0 }, { walls: [wall(3.0, 0.9, 3.0, 3.4, BUMPER), wall(6.0, 2.4, 6.0, 4.9, BUMPER), wall(4.2, 2.7, 4.9, 2.7, BUMPER)] }) },
  { id: "grand-tour", title: "Grand tour", goal: "Ice, a slope, sand and a wall. Show what you've learned!", hint: "Get past the bottom of the wall first, then turn for the flag.", par: 4, theme: "frost", tee: { x: 1.3, y: 4.2 }, course: course({ x: 8.2, y: 1.7 }, { walls: [wall(5.4, 0.9, 5.4, 3.2)], zones: [zone("ice", 2.0, 3.4, 4.8, 4.9), zone("sand", 6.6, 2.7, 7.6, 3.5)], terrain: [ramp("x", 5.6, 7.4, 0.07)] }) },
  { id: "the-volcano", title: "The volcano", goal: "A hill stands right in front of the flag. Over it or round it?", hint: "Just to one side of the hill, the slope bends the ball back.", par: 3, theme: "desert", tee: { x: 1.4, y: 2.9 }, course: course({ x: 7.9, y: 2.9 }, { terrain: [mound(5.0, 2.9, 0.2, 0.5)] }) },
  { id: "terraces", title: "Terraces", goal: "Two steps up to the flag. Climbing costs speed: give it enough!", hint: "A firm putt: each step uses up some of the ball's energy.", par: 3, theme: "meadow", tee: { x: 1.3, y: 2.9 }, course: course({ x: 8.0, y: 2.9 }, { terrain: [ramp("x", 2.8, 3.8, 0.08), ramp("x", 5.4, 6.4, 0.08)] }) },
  { id: "windmill", title: "Windmill", goal: "The windmill guards the only gap. Wait for the right moment.", hint: "Watch the blades turn, then putt as one leaves the gap.", par: 3, theme: "meadow", tee: { x: 1.4, y: 2.9 }, course: course({ x: 7.8, y: 2.9 }, { walls: [wall(4.8, 0.9, 4.8, 2.2), wall(4.8, 3.6, 4.8, 4.9)], obstacles: [windmill(4.8, 2.9, 0.62, 1.1)] }) },
  { id: "sliding-gate", title: "Sliding gate", goal: "The gate slides to and fro. Time your putt!", hint: "Putt while the gate is moving away from the middle.", par: 3, theme: "desert", tee: { x: 1.4, y: 2.9 }, course: course({ x: 7.8, y: 2.9 }, { walls: [wall(4.8, 0.9, 4.8, 1.9), wall(4.8, 3.9, 4.8, 4.9)], obstacles: [gate(4.8, 2.4, 3.4, 0.85, 4)] }) },
  { id: "banked-turn", title: "Banked turn", goal: "Go round the end of the long wall. The raised bank turns the ball for you.", hint: "Putt up into the banked end, towards the middle of the course.", par: 4, theme: "meadow", tee: { x: 1.4, y: 1.9 }, course: course({ x: 1.6, y: 3.9 }, { walls: [wall(0.4, 2.9, 7.0, 2.9)], terrain: [ramp("x", 7.6, 9.2, 0.22)] }) },
  { id: "crater-field", title: "Crater field", goal: "Moon craters pull the ball in and push it aside. Pick your path.", hint: "Gently! On the Moon even a shallow crater bends the path a lot.", par: 4, theme: "moon", tee: { x: 1.3, y: 1.8 }, course: course({ x: 7.9, y: 3.9 }, { gravity: LUNAR_GRAVITY, terrain: [mound(3.4, 2.4, -0.12, 0.45), mound(5.4, 3.5, -0.12, 0.45), mound(6.4, 1.9, 0.1, 0.4)] }) },
  { id: "frozen-lake", title: "Frozen lake", goal: "Almost all ice, with holes in it. Soft touches only!", hint: "Cross in two gentle putts and stay clear of the water.", par: 4, theme: "frost", tee: { x: 1.2, y: 4.2 }, course: course({ x: 8.2, y: 1.7 }, { walls: [wall(6.6, 2.6, 7.4, 2.6, BUMPER)], zones: [zone("ice", 2.2, 0.9, 7.6, 4.9), zone("water", 3.4, 2.9, 4.8, 4.9), zone("water", 4.8, 0.9, 5.8, 2.0)] }) },
  { id: "grand-finale", title: "Grand finale", goal: "A windmill, a climb and a sand trap. One last great hole!", hint: "Pass the windmill first, then climb to the flag.", par: 5, theme: "meadow", tee: { x: 1.3, y: 2.9 }, course: course({ x: 8.4, y: 2.0 }, { walls: [wall(4.0, 0.9, 4.0, 2.2), wall(4.0, 3.6, 4.0, 4.9)], obstacles: [windmill(4.0, 2.9, 0.62, 0.9, 3)], zones: [zone("sand", 6.4, 2.6, 7.6, 4.0)], terrain: [ramp("x", 5.0, 6.2, 0.09)] }) },
]);

export const golfHoleOf = (level: number): GolfHole => GOLF_HOLES[Math.min(GOLF_HOLES.length - 1, Math.max(0, level))] as GolfHole;
export const strokeLimit = (hole: GolfHole): number => hole.par + 4;
