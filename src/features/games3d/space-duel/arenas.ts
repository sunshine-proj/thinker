import type { Skill } from "../../../game-engine/play3d/types";
import type { Attractor } from "../../../physics/astronomy/spaceCombat";

/** The Space Duel arenas (ROADMAP task 270). Original layouts; distances in metres of a miniature system. */
export interface ShipStart {
  readonly x: number;
  readonly y: number;
  /** Radians. */
  readonly heading: number;
  /** "hold": station-keeping keeps it in place. "orbit": starts on a circle round body 0. "drift": no help. */
  readonly motion: "hold" | "orbit" | "drift";
  readonly vx?: number;
  readonly vy?: number;
}

export interface Arena {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly bodies: readonly Attractor[];
  readonly ships: readonly [ShipStart, ShipStart];
  /** Shells the learner has in a level. */
  readonly shells: number;
  /** null: the other ship never shoots (a practice target). */
  readonly enemy: Skill | null;
}

const EAST = 0;
const WEST = Math.PI;
const hold = (x: number, y: number, heading = x < 0 ? EAST : WEST): ShipStart => ({ x, y, heading, motion: "hold" });
const orbit = (x: number, y: number): ShipStart => ({ x, y, heading: x < 0 ? EAST : WEST, motion: "orbit" });
const planet = (x: number, y: number, mu: number, radius: number): Attractor => ({ x, y, mu, radius });

export const ARENAS: readonly Arena[] = Object.freeze([
  { id: "arena-1", title: "Empty space", goal: "Hit the drone. Nothing pulls on your shell here.", hint: "With no gravity and no drag the shell flies dead straight at a steady speed. Point just at the drone.", bodies: [], ships: [hold(-28, -6), hold(26, 10)], shells: 6, enemy: null },
  { id: "arena-2", title: "Recoil", goal: "Hit the drifting drone while your own ship is free to move.", hint: "Each shot pushes you backwards. The drone drifts, so aim ahead of it.", bodies: [], ships: [{ x: -26, y: 0, heading: EAST, motion: "drift" }, { x: 20, y: -14, heading: WEST, motion: "drift", vy: 1.4 }], shells: 6, enemy: null },
  { id: "arena-3", title: "First planet", goal: "A planet is in the way. Bend your shot around it.", hint: "Aim past the side of the planet. Its gravity pulls the shell back round.", bodies: [planet(0, 0, 420, 6)], ships: [hold(-30, 0), hold(30, 0)], shells: 8, enemy: null },
  { id: "arena-4", title: "Heavy world", goal: "This planet pulls hard. Hit the drone behind it.", hint: "A faster shell bends less; a slower one curls round more.", bodies: [planet(0, 0, 900, 8)], ships: [hold(-28, -12), hold(24, 16)], shells: 8, enemy: null },
  { id: "arena-5", title: "Moving target", goal: "The drone is in orbit. Hit it.", hint: "Aim where the drone will be when the shell arrives. You can wait a turn for a better position.", bodies: [planet(0, 0, 600, 6)], ships: [hold(-32, 0), orbit(18, 0)], shells: 8, enemy: null },
  { id: "arena-6", title: "Return fire", goal: "This one shoots back. Knock it out first.", hint: "Two hits finish it. Watch where your last shot went and correct a little.", bodies: [planet(0, -4, 420, 6)], ships: [hold(-30, 6), hold(30, 6)], shells: 10, enemy: "easy" },
  { id: "arena-7", title: "Twin planets", goal: "Thread your shot between two planets.", hint: "Between two equal pulls the shell goes almost straight.", bodies: [planet(0, 14, 500, 6), planet(0, -14, 500, 6)], ships: [hold(-32, 8), hold(32, -8)], shells: 10, enemy: "easy" },
  { id: "arena-8", title: "Orbit fight", goal: "Both ships circle the planet. Win the fight in orbit.", hint: "A thrust forwards raises your orbit; backwards lowers it. Motion continues without thrust.", bodies: [planet(0, 0, 800, 6)], ships: [orbit(-20, 0), orbit(20, 0)], shells: 12, enemy: "medium" },
  { id: "arena-9", title: "Moon shot", goal: "A moon circles the planet and gets in the way.", hint: "The moon moves. Coast a turn if it blocks you, or swing a shot around it.", bodies: [planet(0, 0, 700, 6), { x: 15, y: 0, mu: 90, radius: 2.5, orbit: { parent: 0, distance: 15, phase: Math.PI / 2 } }], ships: [hold(-34, -10), hold(34, 10)], shells: 12, enemy: "medium" },
  { id: "arena-10", title: "Slingshot final", goal: "Beat the ace behind a giant planet. Use its gravity as your sling.", hint: "A shell skimming close to the giant swings through a big angle and comes out where the ace does not expect.", bodies: [planet(0, 0, 1500, 9), { x: 22, y: 0, mu: 120, radius: 2.5, orbit: { parent: 0, distance: 22, phase: -Math.PI / 2 } }], ships: [hold(-34, 0), hold(34, 4)], shells: 14, enemy: "medium" },
]);

export const arenaOf = (index: number): Arena => ARENAS[index] ?? ARENAS[0]!;
