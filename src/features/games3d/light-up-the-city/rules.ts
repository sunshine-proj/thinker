import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { wireCity, type CityReading } from "../../../physics/electromagnetism";

/**
 * Light Up the City (ROADMAP task 285): wire the houses into streets (in series along a street, streets in parallel)
 * and throw the switch. The player drags along the row of houses to say how many share a street. The towns and their
 * order are those of the 2D game this replaces.
 */

/** Each bulb is made for 12 V and 6 W, so its resistance is V²/P = 24 Ω. */
const BULB_OHMS = 24;
const GOOD_LIGHT = { minimum: 4.5, maximum: 8 } as const;
const BURN_OUT_WATTS = 12;

interface Town { readonly title: string; readonly goal: string; readonly volts: number; readonly houses: number; readonly fuseAmps: number }
export const TOWNS: readonly Town[] = [
  { title: "The little village", goal: "Light all 4 houses from a 12 V battery. Each bulb wants 12 V.", volts: 12, houses: 4, fuseAmps: 3 },
  { title: "The busy town", goal: "Light 6 houses from a 24 V battery without blowing the 2 A fuse.", volts: 24, houses: 6, fuseAmps: 2 },
  { title: "The big city", goal: "Light 9 houses from a 36 V battery. The fuse allows only 1.6 A.", volts: 36, houses: 9, fuseAmps: 1.6 },
  { title: "Seaside street", goal: "6 houses on a 12 V battery. The fuse is a strong 3.5 A one.", volts: 12, houses: 6, fuseAmps: 3.5 },
  { title: "Ten little houses", goal: "10 houses from 24 V, with a 3 A fuse.", volts: 24, houses: 10, fuseAmps: 3 },
  { title: "Hill town", goal: "8 houses from a big 48 V battery. The fuse takes only 1.5 A.", volts: 48, houses: 8, fuseAmps: 1.5 },
  { title: "Market square", goal: "12 houses from 36 V, fuse 2.5 A.", volts: 36, houses: 12, fuseAmps: 2.5 },
  { title: "Power station", goal: "10 houses from a 60 V supply. The fuse blows above 1.2 A.", volts: 60, houses: 10, fuseAmps: 1.2 },
  { title: "Factory row", goal: "12 houses from 72 V and a 1.2 A fuse. How many bulbs per street share the voltage?", volts: 72, houses: 12, fuseAmps: 1.2 },
  { title: "Capital city", goal: "16 houses from 48 V. The fuse allows 2.2 A.", volts: 48, houses: 16, fuseAmps: 2.2 },
];

export interface CityState {
  readonly perStreet: number;
  readonly dragging: boolean;
  readonly switchedOn: boolean;
  readonly reading: CityReading | null;
  readonly attempts: number;
  readonly result: "none" | "dim" | "lit" | "bulb-blown" | "fuse-blown";
  readonly glow: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function checkCity(level: number, perStreet: number) {
  const town = TOWNS[level] as Town;
  const reading = wireCity(town.volts, BULB_OHMS, town.houses, perStreet);
  const powers = reading.streets.map((street) => street.bulbPowerWatts);
  const result: CityState["result"] =
    reading.totalCurrentAmperes > town.fuseAmps ? "fuse-blown"
    : powers.some((power) => power > BURN_OUT_WATTS) ? "bulb-blown"
    : powers.every((power) => power >= GOOD_LIGHT.minimum && power <= GOOD_LIGHT.maximum) ? "lit"
    : "dim";
  return { reading, result };
}


export const TILE_Y = 130;
const ROW = Object.freeze({ left: 40, width: 880 });
export const tileWidth = (houses: number) => Math.min(70, ROW.width / houses);
/** The centre of the n-th house (from 1) in the row that is dragged along. */
export const tileSpot = (houses: number, n: number) => ({ x: 480 + (n - (houses + 1) / 2) * tileWidth(houses), y: TILE_Y });

export function createCity(level: number): CityState {
  // Every town starts as one long string, which is too dim to win.
  return { perStreet: (TOWNS[level] as Town).houses, dragging: false, switchedOn: false, reading: null, attempts: 0, result: "none", glow: 0, events: [] };
}

export function stepCity(state: CityState, input: ArcadeInput, dt: number, level: number): CityState {
  if (state.result === "lit" || state.result === "bulb-blown" || state.result === "fuse-blown") return { ...state, glow: Math.min(1, state.glow + dt * 2) };
  const town = TOWNS[level] as Town;
  let { perStreet, dragging, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer && Math.abs(pointer.y - TILE_Y) < 60) dragging = true;
  if (dragging && pointer) {
    const n = Math.round((pointer.x - 480) / tileWidth(town.houses) + (town.houses + 1) / 2);
    perStreet = Math.min(town.houses, Math.max(1, n));
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  if (input.pressed.has("fewer")) perStreet = Math.max(1, perStreet - 1);
  if (input.pressed.has("more")) perStreet = Math.min(town.houses, perStreet + 1);
  if (perStreet !== state.perStreet) {
    sound("tap");
    return { ...state, perStreet, dragging, events, switchedOn: false, reading: null, result: "none", glow: 0 };
  }
  if (input.pressed.has("switch") && !state.switchedOn) {
    const { reading, result } = checkCity(level, perStreet);
    sound(result === "lit" ? "star" : result === "dim" ? "pop" : "splash");
    return { ...state, dragging: false, switchedOn: true, reading, attempts: state.attempts + 1, result, glow: 0, events };
  }
  return { ...state, dragging, events, glow: state.switchedOn ? Math.min(1, state.glow + dt * 2) : 0 };
}

export function cityVerdict(state: CityState, level: number) {
  const town = TOWNS[level] as Town;
  switch (state.result) {
    case "lit":
      return { status: "won" as const, message: `Every house glows! The battery supplies ${state.reading?.totalCurrentAmperes.toFixed(2)} A.` };
    case "bulb-blown":
      return { status: "lost" as const, message: "Pop! A bulb got too much power and burned out. Put more houses on each street." };
    case "fuse-blown":
      return { status: "lost" as const, message: `The fuse blew: the streets together drew ${state.reading?.totalCurrentAmperes.toFixed(2)} A, more than ${town.fuseAmps} A.` };
    case "dim":
      return { status: "playing" as const, message: "Some houses are too dim. Change the streets and switch on again." };
    default:
      return { status: "playing" as const, message: town.goal };
  }
}

export const lightUpTheCity: ArcadeRules<CityState> = {
  id: "light-up-the-city",
  title: "Light Up the City",
  worldId: "electromagnetism",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Drag along the top row of houses to say how many share one street, then switch on. Keys: Left and Right change the street length, Space switches on.",
  levels: TOWNS.map((town, index) => ({ id: `town-${index + 1}`, title: town.title, goal: town.goal })),
  actions: [
    { id: "fewer", label: "◀ Shorter", keys: ["ArrowLeft", "a"], touchButton: true },
    { id: "more", label: "Longer ▶", keys: ["ArrowRight", "d"], touchButton: true },
    { id: "switch", label: "Switch on", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createCity,
  step: stepCity,
  verdict: cityVerdict,
  stars: (state) => (state.attempts <= 1 ? 3 : state.attempts <= 2 ? 2 : 1),
  hud: (state, level) => {
    const town = TOWNS[level] as Town;
    const amps = state.reading?.totalCurrentAmperes ?? 0;
    return { meter: { label: "Fuse", value: Math.min(1, amps / town.fuseAmps), text: state.reading ? `${amps.toFixed(2)} of ${town.fuseAmps} A` : `${town.fuseAmps} A` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const town = TOWNS[level] as Town;
    return `${town.houses} houses on a ${town.volts} volt battery, wired ${state.perStreet} to a street. ${state.reading ? `Bulbs get ${state.reading.streets.map((street) => `${street.bulbPowerWatts.toFixed(1)} watts`).join(", ")}; total current ${state.reading.totalCurrentAmperes.toFixed(2)} amperes.` : "The town is dark."}`;
  },
  science: {
    idea: "Bulbs on one street share the battery's voltage, so two bulbs in series each get half of it and glow dimly. Each street that connects straight to the battery gets the full voltage, but adds its own current, so the battery has to supply more. The fuse melts if the total current is too large.",
    formula: "Series: R = R₁ + R₂ + …  Parallel streets: I = I₁ + I₂ + …  Bulb power P = I² R.",
    explain: (state, level) => {
      const town = TOWNS[level] as Town;
      const preview = wireCity(town.volts, BULB_OHMS, town.houses, state.perStreet);
      return [
        { label: "Battery", value: `${town.volts} V` },
        { label: "Streets", value: `${preview.streets.length} (${preview.streets.map((street) => street.bulbs).join(" + ")} houses)` },
        { label: "Bulb power", value: state.reading ? state.reading.streets.map((street) => `${street.bulbPowerWatts.toFixed(1)} W`).join(", ") : "switch on to measure" },
        { label: "Total current", value: state.reading ? `${state.reading.totalCurrentAmperes.toFixed(2)} A (fuse ${town.fuseAmps} A)` : `fuse ${town.fuseAmps} A` },
      ];
    },
    assumptions: "An ideal battery and wires, identical 24 Ω bulbs (made for 12 V, 6 W) whose resistance does not change as they heat, a good glow between 4.5 W and 8 W, burn-out above 12 W, and a fuse that blows above its rating.",
  },
};
