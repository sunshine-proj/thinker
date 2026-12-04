import { ASTEROID, HOME, MARS, MOON, type World } from "../../../physics/astronomy/launch";

/** The rocket missions (ROADMAP tasks 260, 262). */
export interface Pad {
  /** Distance downrange from the start, m. */
  readonly at: number;
  readonly halfWidth: number;
}

interface Base {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
}

/** Build a rocket in the hangar, then fly it. */
export interface LaunchMission extends Base {
  readonly kind: "launch";
  readonly parts: readonly string[];
  readonly maxParts: number;
  readonly target:
    | { readonly type: "height"; readonly height: number }
    | { readonly type: "recover"; readonly height: number }
    | { readonly type: "orbit" }
    | { readonly type: "escape" };
}

/** A ready-built lander that must touch down gently. */
export interface LanderMission extends Base {
  readonly kind: "lander";
  readonly world: World;
  readonly parts: readonly string[];
  readonly fuelShare: number;
  readonly height: number;
  /** Starting speeds, m/s: up is negative when falling. */
  readonly up: number;
  readonly along: number;
  readonly pad?: Pad;
}

/** A bottle rocket: water and pump strokes, then release. */
export interface WaterMission extends Base {
  readonly kind: "water";
  readonly pad: Pad;
  readonly bottles: number;
}

/** A capsule falling in a wind: choose a canopy and the moment to open it. */
export interface DropMission extends Base {
  readonly kind: "drop";
  readonly height: number;
  readonly wind: number;
  readonly pad: Pad;
}

export type Mission = LaunchMission | LanderMission | WaterMission | DropMission;

export const LANDER = ["spark", "legs", "small", "capsule"] as const;

export const MISSIONS: readonly Mission[] = Object.freeze([
  { id: "mission-1", kind: "launch", title: "First hop", goal: "Build a rocket and reach 300 m.", hint: "An engine at the bottom, a tank on top of it, a nose on top. Then launch and open the throttle.", parts: ["spark", "small", "nose"], maxParts: 4, target: { type: "height", height: 300 } },
  { id: "mission-2", kind: "water", title: "Bottle rocket", goal: "Land the water rocket on the pad.", hint: "Water gives the push, squashed air gives the pressure. About a third water goes far; the angle and pumps set where it lands.", pad: { at: 60, halfWidth: 7 }, bottles: 5 },
  { id: "mission-3", kind: "launch", title: "Straight and true", goal: "Reach 3 km without tumbling.", hint: "Without fins the air flips the rocket. Fit fins above the engine and watch the centre of pressure move below the centre of mass.", parts: ["spark", "fins", "small", "large", "nose"], maxParts: 5, target: { type: "height", height: 3000 } },
  { id: "mission-4", kind: "launch", title: "Come home", goal: "Climb past 1 km, then land softly.", hint: "Use a capsule with a parachute. Open it on the way down, below 300 m/s.", parts: ["spark", "fins", "small", "capsule", "chute", "nose"], maxParts: 5, target: { type: "recover", height: 1000 } },
  { id: "mission-5", kind: "drop", title: "Drop zone", goal: "Parachute the capsule onto the pad.", hint: "Under the canopy the wind carries you. Open late to drift less, but early enough to slow down. A big canopy slows more and drifts longer.", height: 900, wind: 6, pad: { at: 120, halfWidth: 14 } },
  { id: "mission-6", kind: "water", title: "Far pad", goal: "Reach the far pad with the bottle rocket.", hint: "Pump more for more pressure. Near 45 degrees goes far, but air resistance favours a little lower.", pad: { at: 80, halfWidth: 7 }, bottles: 5 },
  { id: "mission-7", kind: "lander", title: "Moon landing", goal: "Touch down on the Moon at under 6 m/s.", hint: "Fall for a while, then burn. Burning early wastes fuel on holding yourself up; burning late leaves no time to stop.", world: MOON, parts: LANDER, fuelShare: 0.3, height: 800, up: -20, along: 0 },
  { id: "mission-8", kind: "lander", title: "Pizza on Mars", goal: "Set the delivery down softly on the Mars pad.", hint: "Lean the lander against your sideways drift, then stand upright before touching down.", world: MARS, parts: LANDER, fuelShare: 0.6, height: 600, up: -20, along: 15, pad: { at: 350, halfWidth: 60 } },
  { id: "mission-9", kind: "launch", title: "Heavy lifter", goal: "Reach 10 km.", hint: "Thrust must beat weight. The booster engine can lift a large tank.", parts: ["spark", "boost", "fins", "big-fins", "small", "large", "nose"], maxParts: 6, target: { type: "height", height: 10_000 } },
  { id: "mission-10", kind: "lander", title: "Moon drift", goal: "Kill your sideways speed and land on the Moon pad.", hint: "Sideways speed does not fade in a vacuum. Tilt back against it and burn.", world: MOON, parts: LANDER, fuelShare: 0.7, height: 1200, up: -10, along: 45, pad: { at: 1600, halfWidth: 150 } },
  { id: "mission-11", kind: "launch", title: "Edge of space", goal: "Climb above the air, to 35 km.", hint: "More propellant for the same engine means more speed, as long as it can still lift off.", parts: ["boost", "fins", "big-fins", "small", "large", "nose"], maxParts: 6, target: { type: "height", height: 35_000 } },
  { id: "mission-12", kind: "launch", title: "Two stages", goal: "Reach 80 km.", hint: "Drop the empty first tank: put a separator on it, then a space engine, a small tank and a nose. Press Stage when the first tank is empty.", parts: ["boost", "vacuum", "big-fins", "small", "large", "decoupler", "nose"], maxParts: 9, target: { type: "height", height: 80_000 } },
  { id: "mission-13", kind: "lander", title: "Asteroid drop", goal: "Deliver to the asteroid, softly and on the pad.", hint: "Gravity is tiny, so a very little thrust goes a long way. Be patient.", world: ASTEROID, parts: LANDER, fuelShare: 0.4, height: 300, up: -3, along: 8, pad: { at: 380, halfWidth: 70 } },
  { id: "mission-14", kind: "launch", title: "Orbit", goal: "Get into orbit: the whole path must stay above the air.", hint: "Climb, then lean over and gain sideways speed. Cut the engine when the highest point is above 40 km, coast there, and burn level until the lowest point is above 35 km.", parts: ["boost", "vacuum", "big-fins", "small", "large", "decoupler", "nose"], maxParts: 9, target: { type: "orbit" } },
  { id: "mission-15", kind: "launch", title: "Break free", goal: "Reach escape speed above the air.", hint: "Escape needs about 1.4 times orbit speed. Stage, and use every drop, leaning over once the air is thin.", parts: ["boost", "vacuum", "big-fins", "small", "large", "decoupler", "nose"], maxParts: 10, target: { type: "escape" } },
]);

export const missionOf = (index: number): Mission => MISSIONS[index] ?? MISSIONS[0]!;
export const worldOf = (mission: Mission): World => (mission.kind === "lander" ? mission.world : HOME);
