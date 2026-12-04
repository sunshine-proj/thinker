import type { Material, Pole, Rope, Segment } from "../../../physics/electromagnetism/magneticPull";

/** The Magnetic Pull courses (ROADMAP tasks 265, 267). Original layouts; the play plane is upright, in metres. */
export interface MagnetSpec {
  readonly x: number;
  readonly y: number;
  readonly pole: Pole;
  /** Multiple of the rated current. */
  readonly current?: number;
  /** "place": can be dragged before the ball is released. "crane": can be moved at any time. */
  readonly mobile?: "place" | "crane";
}

export interface Zone {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Course {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly material: Material;
  readonly mass: number;
  readonly start: { readonly x: number; readonly y: number; readonly vx?: number };
  readonly magnets: readonly MagnetSpec[];
  readonly walls: readonly Segment[];
  readonly hazards: readonly Zone[];
  /** Rings to pass through before the cup counts. */
  readonly rings: readonly { readonly x: number; readonly y: number }[];
  /** The cup: reach it, slower than `catchSpeed` if given. */
  readonly cup: { readonly x: number; readonly y: number; readonly radius: number; readonly catchSpeed?: number };
  readonly rope?: Rope;
  /** Seconds of magnet use the battery holds. */
  readonly battery: number;
  /** True: coils warm up and can cut out. */
  readonly heating?: boolean;
}

export const WIDTH = 20;
export const HEIGHT = 12;

const wood = 0.04;
const ice = 0.004;
const rubber = 0.3;
const wall = (x1: number, y1: number, x2: number, y2: number, friction = wood): Segment => ({ x1, y1, x2, y2, friction });
const floor = (x1: number, x2: number, y = 1, friction = wood) => wall(x1, y, x2, y, friction);
const box = [wall(0, 0, 0, HEIGHT), wall(WIDTH, 0, WIDTH, HEIGHT)];
const pit = (x: number, w: number): Zone => ({ x, y: -1, w, h: 1.4 });

export const COURSES: readonly Course[] = Object.freeze([
  { id: "course-1", title: "First pull", goal: "Roll the magnet ball into the cup.", hint: "Hold the magnet on the right to pull. Let go before the ball gets there.", material: "magnet", mass: 1, start: { x: 3, y: 1.35 }, magnets: [{ x: 13, y: 2.6, pole: "S" }], walls: [...box, floor(0, 20)], hazards: [], rings: [], cup: { x: 16, y: 1.35, radius: 0.9 }, battery: 30 },
  { id: "course-2", title: "Push off", goal: "Push the ball away into the cup.", hint: "A north face pushes the ball's north pole. Tap a magnet to switch its pole.", material: "magnet", mass: 1, start: { x: 7, y: 1.35 }, magnets: [{ x: 5, y: 1.9, pole: "S" }], walls: [...box, floor(0, 20)], hazards: [], rings: [], cup: { x: 17, y: 1.35, radius: 0.9 }, battery: 20 },
  { id: "course-3", title: "Over the gap", goal: "Cross the pit and reach the cup.", hint: "Pull hard from the far side, then switch off so momentum carries the ball over.", material: "magnet", mass: 1, start: { x: 3, y: 1.35 }, magnets: [{ x: 7, y: 4.2, pole: "S" }, { x: 13.5, y: 4.2, pole: "S" }], walls: [...box, floor(0, 8), floor(11, 20)], hazards: [pit(8.2, 2.6)], rings: [], cup: { x: 17.5, y: 1.35, radius: 0.9 }, battery: 25 },
  { id: "course-4", title: "Up the step", goal: "Climb onto the high shelf.", hint: "The upper magnet lifts. Release it while the ball is still rising.", material: "magnet", mass: 1, start: { x: 4, y: 1.35 }, magnets: [{ x: 8, y: 6.5, pole: "S", current: 1.4 }, { x: 15, y: 6.5, pole: "S" }], walls: [...box, floor(0, 10), wall(10, 1, 10, 4), floor(10, 20, 4)], hazards: [], rings: [], cup: { x: 17, y: 4.35, radius: 1 }, battery: 25 },
  { id: "course-5", title: "Ring run", goal: "Fly through both rings, then drop into the cup.", hint: "Rings come first. A short pull gives a low hop; a long one a high one.", material: "magnet", mass: 1, start: { x: 2.5, y: 1.35 }, magnets: [{ x: 6, y: 6, pole: "S", current: 1.3 }, { x: 14, y: 6, pole: "S", current: 1.3 }], walls: [...box, floor(0, 20)], hazards: [], rings: [{ x: 6, y: 3.2 }, { x: 12, y: 3 }], cup: { x: 18, y: 1.35, radius: 0.9 }, battery: 25 },
  { id: "course-6", title: "Gentle catch", goal: "Land in the cup slowly: under 2 metres a second.", hint: "Brake with a magnet behind the ball: pull backwards just before the cup.", material: "magnet", mass: 1, start: { x: 4, y: 1.35 }, magnets: [{ x: 9, y: 2.8, pole: "S" }, { x: 17, y: 2.8, pole: "S" }], walls: [...box, floor(0, 20, 1, ice)], hazards: [], rings: [], cup: { x: 13, y: 1.35, radius: 0.8, catchSpeed: 2 }, battery: 25 },
  { id: "course-7", title: "Steel does not care", goal: "Bring the steel ball to the cup.", hint: "Unmagnetised steel is pulled by either pole. Switching poles will not push it.", material: "steel", mass: 1.2, start: { x: 10, y: 1.35 }, magnets: [{ x: 4, y: 3, pole: "N" }, { x: 16.5, y: 3, pole: "N", current: 1.3 }], walls: [...box, floor(0, 20)], hazards: [], rings: [{ x: 7, y: 1.5 }], cup: { x: 18.5, y: 1.35, radius: 0.9 }, battery: 30 },
  { id: "course-8", title: "The swing", goal: "The ball hangs on a string. Swing it up into the high cup.", hint: "Pull in time with the swing, like pushing a playground swing, and each swing grows.", material: "magnet", mass: 1, start: { x: 10, y: 3 }, magnets: [{ x: 4.5, y: 3.5, pole: "S", current: 0.55 }, { x: 15.5, y: 3.5, pole: "S", current: 0.55 }], walls: [...box], hazards: [], rings: [], cup: { x: 15.3, y: 7, radius: 1.1 }, rope: { x: 10, y: 9, length: 6 }, battery: 30 },
  { id: "course-9", title: "Place the magnet", goal: "Drag your magnet to a good spot, then send the ball to the cup.", hint: "Put the magnet beyond the pit and a little above the floor.", material: "magnet", mass: 1, start: { x: 3, y: 1.35 }, magnets: [{ x: 2, y: 8, pole: "S", current: 1.2, mobile: "place" }, { x: 15, y: 4.5, pole: "S" }], walls: [...box, floor(0, 6), floor(9, 20)], hazards: [pit(6.2, 2.6)], rings: [], cup: { x: 18, y: 1.35, radius: 0.9 }, battery: 25 },
  { id: "course-10", title: "Maglev sprint", goal: "Speed along the ice through the rings and stop in the station.", hint: "Pull from ahead, switch off before you pass, then use the next one. Brake at the end.", material: "magnet", mass: 1.5, start: { x: 1.5, y: 1.35 }, magnets: [{ x: 6, y: 3, pole: "S" }, { x: 12, y: 3, pole: "S" }, { x: 18, y: 3, pole: "S" }], walls: [...box, floor(0, 20, 1, ice)], hazards: [], rings: [{ x: 5, y: 1.4 }, { x: 10, y: 1.4 }], cup: { x: 15, y: 1.35, radius: 1, catchSpeed: 3 }, battery: 25 },
  { id: "course-11", title: "Crane lift", goal: "Carry the steel can over the wall into the cup.", hint: "Hold the crane magnet on and move it while the can hangs below. Set it down, then switch off.", material: "steel", mass: 1, start: { x: 4, y: 1.35 }, magnets: [{ x: 4, y: 4, pole: "S", current: 1.1, mobile: "crane" }], walls: [...box, floor(0, 20), wall(10, 1, 10, 4.5)], hazards: [], rings: [], cup: { x: 15, y: 1.35, radius: 1, catchSpeed: 2.5 }, battery: 25 },
  { id: "course-12", title: "Hot coil", goal: "Lift the steel load to the shelf before the coil overheats.", hint: "A coil warms while it is on. Work quickly, or rest the load and let the coil cool.", material: "steel", mass: 1.4, start: { x: 5, y: 1.35 }, magnets: [{ x: 5, y: 4, pole: "S", current: 1.5, mobile: "crane" }], walls: [...box, floor(0, 20), wall(11, 1, 11, 5.5), floor(11, 20, 5.5)], hazards: [], rings: [], cup: { x: 16, y: 5.85, radius: 1.1, catchSpeed: 2.5 }, battery: 25, heating: true },
  { id: "course-13", title: "Sling shot", goal: "Sling the ball across the long pit.", hint: "Push off from behind, then pull from high ahead and let go while the ball is rising and fast.", material: "magnet", mass: 0.8, start: { x: 3, y: 1.35 }, magnets: [{ x: 9, y: 6.5, pole: "S", current: 1.3 }, { x: 1, y: 1.8, pole: "N" }, { x: 17, y: 6, pole: "S" }], walls: [...box, floor(0, 6), floor(12, 20)], hazards: [pit(6.2, 5.6)], rings: [], cup: { x: 18, y: 1.35, radius: 1 }, battery: 25 },
  { id: "course-14", title: "Bumpy road", goal: "Get over both walls.", hint: "Hop each wall in turn. A push from behind and below also lifts.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 5, y: 6, pole: "S", current: 1.3 }, { x: 10, y: 6.5, pole: "S", current: 1.3 }, { x: 16, y: 6, pole: "S", current: 1.3 }], walls: [...box, floor(0, 20), wall(7, 1, 7, 3), wall(13, 1, 13, 3.4)], hazards: [], rings: [], cup: { x: 18.3, y: 1.35, radius: 0.9 }, battery: 30 },
  { id: "course-15", title: "Low ceiling", goal: "Stay under the roof and away from the spikes.", hint: "Short taps keep the ball low and quick.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 8, y: 2.2, pole: "S" }, { x: 14, y: 2.2, pole: "S" }], walls: [...box, floor(0, 20), wall(4, 4.5, 16, 4.5)], hazards: [{ x: 4, y: 3.7, w: 12, h: 0.7 }], rings: [{ x: 11, y: 1.4 }], cup: { x: 18, y: 1.35, radius: 0.9 }, battery: 25 },
  { id: "course-16", title: "Soft carpet", goal: "The carpet stops you fast. Reach the cup anyway.", hint: "On a rough floor the ball loses speed quickly, so pull it through the air.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 6, y: 4, pole: "S", current: 1.3 }, { x: 11, y: 4, pole: "S", current: 1.3 }, { x: 16, y: 4, pole: "S", current: 1.3 }], walls: [...box, floor(0, 20, 1, rubber)], hazards: [], rings: [{ x: 9, y: 2.6 }], cup: { x: 18.2, y: 1.35, radius: 0.9 }, battery: 25 },
  { id: "course-17", title: "Staircase", goal: "Climb three steps.", hint: "Climb one step at a time and let the ball settle before the next.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 6, y: 5.5, pole: "S", current: 1.3 }, { x: 11, y: 7.5, pole: "S", current: 1.3 }, { x: 16, y: 9.5, pole: "S", current: 1.3 }], walls: [...box, floor(0, 7), wall(7, 1, 7, 3), floor(7, 12, 3), wall(12, 3, 12, 5), floor(12, 20, 5)], hazards: [], rings: [], cup: { x: 17.5, y: 5.35, radius: 1 }, battery: 35 },
  { id: "course-18", title: "Weak battery", goal: "Reach the cup with only a little charge.", hint: "Momentum is free. Give a short strong pull and coast.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 7, y: 3, pole: "S", current: 1.2 }, { x: 1, y: 2, pole: "N", current: 1.2 }], walls: [...box, floor(0, 20, 1, ice)], hazards: [], rings: [{ x: 12, y: 1.4 }], cup: { x: 18, y: 1.35, radius: 1 }, battery: 3 },
  { id: "course-19", title: "Two bridges", goal: "Cross both pits.", hint: "Rest on the middle island before the second jump.", material: "magnet", mass: 0.9, start: { x: 1.5, y: 1.35 }, magnets: [{ x: 5, y: 4.5, pole: "S", current: 1.2 }, { x: 10, y: 4.5, pole: "S", current: 1.2 }, { x: 17, y: 4.5, pole: "S", current: 1.2 }], walls: [...box, floor(0, 5), floor(7.5, 12.5), floor(15, 20)], hazards: [pit(5.2, 2.1), pit(12.7, 2.1)], rings: [], cup: { x: 18, y: 1.35, radius: 1 }, battery: 35 },
  { id: "course-20", title: "Grand magnet", goal: "Rings, a pit and a gentle catch: put it all together.", hint: "Place your magnet near the second ring. Save a brake for the end.", material: "magnet", mass: 1, start: { x: 2, y: 1.35 }, magnets: [{ x: 5, y: 5, pole: "S", current: 1.3 }, { x: 2, y: 9, pole: "S", current: 1.2, mobile: "place" }, { x: 19, y: 3, pole: "S" }], walls: [...box, floor(0, 8), floor(10.5, 20)], hazards: [pit(8.2, 2.1)], rings: [{ x: 5, y: 2.4 }], cup: { x: 15, y: 1.35, radius: 1, catchSpeed: 3 }, battery: 30 },
]);

export const courseOf = (index: number): Course => COURSES[index] ?? COURSES[0]!;
