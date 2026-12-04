import type { Skill } from "../../../game-engine/play3d/types";
import { LUNAR_GRAVITY, MARS_GRAVITY, STANDARD_GRAVITY } from "../../../physics/core";

/**
 * The battlefields. The first ten levels keep the order and names of the 2D Tank Duel they replace, so saved results carry
 * over level for level (PRD §5.8). The field is 100 m long; heights in metres.
 */
export type World = "earth" | "moon" | "mars";

export const WORLDS: Readonly<Record<World, { readonly name: string; readonly gravity: number; readonly air: number }>> = Object.freeze({
  earth: { name: "Earth", gravity: STANDARD_GRAVITY, air: 1 },
  // No air on the Moon; Mars's is about one sixtieth as dense as Earth's.
  moon: { name: "Moon", gravity: LUNAR_GRAVITY, air: 0 },
  mars: { name: "Mars", gravity: MARS_GRAVITY, air: 0.016 },
});

export interface Battlefield {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly world: World;
  /** Wind speed along x, m/s; positive blows toward the right. */
  readonly wind: number;
  readonly ground: (x: number) => number;
  readonly night: boolean;
  readonly skill: Skill;
  /** Shells the learner has on a level. */
  readonly shells: number;
  /** A practice range: the red tank never fires, and `targets` are the places it is moved to, one hit at a time. */
  readonly practice?: { readonly targets: readonly number[]; /** Needs one hit below 45° and one above. */ readonly bothArcs?: boolean };
}

const hill = (x: number, at: number, height: number, width: number) => height * Math.exp(-(((x - at) / width) ** 2));

export const BATTLEFIELDS: readonly Battlefield[] = Object.freeze([
  { id: "field-1", title: "Training field", goal: "Knock out the red tank. No wind today.", hint: "Start near 45° and change only the power.", world: "earth", wind: 0, ground: (x) => 6 + 2 * Math.sin(x / 14), night: false, skill: "easy", shells: 10 },
  { id: "field-2", title: "Windy valley", goal: "A steady wind blows toward the red tank. Allow for it!", hint: "With a tail wind you need less power.", world: "earth", wind: 8, ground: (x) => 7 + 3 * Math.sin(x / 11) + 2 * Math.sin(x / 5), night: false, skill: "easy", shells: 10 },
  { id: "field-3", title: "Moon base", goal: "On the Moon gravity is six times weaker and there is no air. A crater rim stands in the way.", hint: "Much less power than on Earth.", world: "moon", wind: 0, ground: (x) => 5 + hill(x, 48, 12, 9), night: true, skill: "easy", shells: 10 },
  { id: "field-4", title: "Headwind", goal: "The wind blows back towards you. Your shells will fall short unless you allow for it.", hint: "More power, and a flatter shot spends less time in the wind.", world: "earth", wind: -10, ground: (x) => 6 + 2 * Math.sin(x / 9), night: false, skill: "easy", shells: 10 },
  { id: "field-5", title: "Tall hill", goal: "A tall hill stands between the tanks. Lob your shell over it!", hint: "Raise the barrel above 55°.", world: "earth", wind: 0, ground: (x) => 6 + hill(x, 48, 18, 8), night: false, skill: "medium", shells: 10 },
  { id: "field-6", title: "Mars dunes", goal: "On Mars gravity is about 38 % of Earth's and the air is very thin.", hint: "About two thirds of the speed you would use on Earth.", world: "mars", wind: 20, ground: (x) => 6 + 3 * Math.sin(x / 7), night: false, skill: "medium", shells: 10 },
  { id: "field-7", title: "Deep canyon", goal: "The red tank is across a deep canyon. Don't let your shell drop into it!", hint: "Aim long: a short shell is lost in the canyon.", world: "earth", wind: 5, ground: (x) => (x > 30 && x < 70 ? 2 : 12) + 2 * Math.sin(x / 6), night: false, skill: "medium", shells: 9 },
  { id: "field-8", title: "Stormy ridge", goal: "A strong tail wind and a ridge. Gentler shots go further than you'd think!", hint: "High shots ride the wind longest.", world: "earth", wind: 16, ground: (x) => 6 + hill(x, 60, 11, 7), night: true, skill: "medium", shells: 9 },
  { id: "field-9", title: "Moon canyon", goal: "Back on the Moon, with a canyon and a crater wall. Craters you dig stay.", hint: "A small change of power moves the shell a long way here.", world: "moon", wind: 0, ground: (x) => 7 + hill(x, 70, 12, 6) - hill(x, 40, 5, 10), night: true, skill: "hard", shells: 9 },
  { id: "field-10", title: "Grand battle", goal: "Mars, a head wind and a hill. The final showdown!", hint: "Try a heavy shell: a near miss still counts.", world: "mars", wind: -18, ground: (x) => 6 + hill(x, 45, 14, 9) + Math.sin(x / 5), night: false, skill: "hard", shells: 9 },
  // The practice ranges that took in Projectile Master (PRD §5.8): the same lesson in angle, speed and range.
  { id: "field-11", title: "Target practice", goal: "The red tank is only a target today. Hit it at three distances, each farther than the last.", hint: "Keep the angle and add power for each farther target.", world: "earth", wind: 0, ground: () => 6, night: false, skill: "easy", shells: 12, practice: { targets: [36, 46, 56] } },
  { id: "field-12", title: "Two ways to hit", goal: "Hit the same target twice: once with the barrel below 45° and once above it.", hint: "Angles the same amount above and below 45° nearly share a range. Air makes them differ a little.", world: "earth", wind: 0, ground: () => 6, night: false, skill: "medium", shells: 12, practice: { targets: [51], bothArcs: true } },
]);

/** The fields two sides can fight over; the practice ranges are for one. */
export const ARENAS: readonly Battlefield[] = Object.freeze(BATTLEFIELDS.filter((field) => !field.practice));

export const battlefieldOf = (index: number): Battlefield => BATTLEFIELDS[Math.min(BATTLEFIELDS.length - 1, Math.max(0, index))] as Battlefield;
