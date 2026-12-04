import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { SPECIFIC_HEAT_ICE } from "../../../physics/core";
import { CONDUCTORS, calculateRoomTemperature, calculateThermalConductance } from "../../../physics/thermodynamics";
import { DRINKS, judgeDrink, mixDrink, type Drink } from "./drinks";

/**
 * Ice Cream Rescue (ROADMAP task 289): line the van's freezer box with insulation, pull its walls thicker, and drive.
 * The journeys are those of the 2D game this replaces; the drinks after them come from the Ice Melting Challenge.
 */
const ICE_CREAM_KG = 20;
const START_CELSIUS = -18;
/** Above this the ice cream turns soft and starts to melt. */
export const SOFT_CELSIUS = -8;
const BOX_AREA = 2;
/** Real seconds the animated journey takes, whatever its length. */
export const DRIVE_SECONDS = 8;
const MIX_SECONDS = 2.5;

export const INSULATORS = ["steel", "glass", "wood", "foam"].map((id) => CONDUCTORS.find((material) => material.id === id)!);

export interface Journey { readonly title: string; readonly goal: string; readonly hours: number; readonly outsideCelsius: number; readonly maxThicknessCm: number }
export const JOURNEYS: readonly Journey[] = [
  { title: "To the park", goal: "Deliver the ice cream on a 30-minute drive at 30 °C, still colder than −8 °C.", hours: 0.5, outsideCelsius: 30, maxThicknessCm: 10 },
  { title: "Seaside trip", goal: "A 2-hour drive at 35 °C, and the van walls can hold only 8 cm of insulation.", hours: 2, outsideCelsius: 35, maxThicknessCm: 8 },
  { title: "Desert dash", goal: "A 4-hour drive across the desert at 40 °C. Up to 16 cm of insulation.", hours: 4, outsideCelsius: 40, maxThicknessCm: 16 },
  { title: "Cool morning", goal: "A 3-hour drive, but only 15 °C outside. The van fits 6 cm of insulation.", hours: 3, outsideCelsius: 15, maxThicknessCm: 6 },
  { title: "Thin walls", goal: "A small van with room for only 3 cm of insulation, on a 1-hour drive at 35 °C.", hours: 1, outsideCelsius: 35, maxThicknessCm: 3 },
  { title: "Mountain pass", goal: "5 hours over the mountains at 20 °C, with up to 10 cm of insulation.", hours: 5, outsideCelsius: 20, maxThicknessCm: 10 },
  { title: "Heatwave", goal: "A 3-hour drive in a 45 °C heatwave. Up to 14 cm of insulation.", hours: 3, outsideCelsius: 45, maxThicknessCm: 14 },
  { title: "Long road", goal: "6 hours on the motorway at 30 °C, with up to 20 cm of insulation.", hours: 6, outsideCelsius: 30, maxThicknessCm: 20 },
  { title: "Overnight", goal: "A 10-hour overnight drive at 25 °C. Up to 25 cm of insulation.", hours: 10, outsideCelsius: 25, maxThicknessCm: 25 },
  { title: "Grand delivery", goal: "8 hours at 40 °C to the big festival. Up to 30 cm of insulation.", hours: 8, outsideCelsius: 40, maxThicknessCm: 30 },
];

export function iceCreamTemperature(level: number, materialIndex: number, thicknessCm: number, hoursDriven: number): number {
  const journey = JOURNEYS[level] as Journey;
  const material = INSULATORS[materialIndex] ?? INSULATORS[0]!;
  return calculateRoomTemperature(
    {
      outsideTemperatureCelsius: journey.outsideCelsius,
      heaterPowerWatts: 0,
      conductanceWattsPerKelvin: calculateThermalConductance(material.conductivity, BOX_AREA, thicknessCm / 100),
      heatCapacityJoulesPerKelvin: ICE_CREAM_KG * SPECIFIC_HEAT_ICE,
      initialTemperatureCelsius: START_CELSIUS,
    },
    hoursDriven * 3600,
  );
}

export const isDrink = (level: number): boolean => level >= JOURNEYS.length;
export const drinkOf = (level: number): Drink => DRINKS[Math.min(DRINKS.length - 1, Math.max(0, level - JOURNEYS.length))] as Drink;

// ---------- the stage ----------
/** The freezer box seen from the side: the ice cream in the middle, walls drawn `CM_PX` pixels per centimetre. */
export const BOX = Object.freeze({ x: 430, y: 300, inner: 70, cm: 7 });
export const TILES = Object.freeze(INSULATORS.map((_, index) => ({ x: 200 + index * 160, y: 105 })));
export const GO = Object.freeze({ x: 860, y: 480 });
/** Drink levels: the buttons that change the setting, in the order of the actions. */
export const STEPS = Object.freeze([
  { action: "more", x: 780, y: 190, sign: 1, coarse: true },
  { action: "less", x: 780, y: 330, sign: -1, coarse: true },
  { action: "fineMore", x: 880, y: 190, sign: 1, coarse: false },
  { action: "fineLess", x: 880, y: 330, sign: -1, coarse: false },
] as const);

export interface IceCreamState {
  readonly level: number;
  readonly running: boolean;
  readonly progress: number;
  readonly material: number;
  /** Wall thickness in cm on a journey; the ice (g) or water temperature (°C) for a drink. */
  readonly setting: number;
  readonly dragging: boolean;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createRescue(level: number): IceCreamState {
  return { level, running: false, progress: 0, material: 0, setting: isDrink(level) ? drinkOf(level).control.start : Math.min(2, JOURNEYS[level]!.maxThicknessCm), dragging: false, events: [] };
}

const limits = (level: number) => (isDrink(level) ? drinkOf(level).control : { minimum: 1, maximum: (JOURNEYS[level] as Journey).maxThicknessCm, coarse: 2, fine: 0.5 });

export const temperatureNow = (state: IceCreamState): number => iceCreamTemperature(state.level, state.material, state.setting, state.progress * (JOURNEYS[state.level] as Journey).hours);

export function stepRescue(state: IceCreamState, input: ArcadeInput, dt: number, level: number): IceCreamState {
  let { running, progress, material, setting, dragging, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const pointer = input.pointer;
  const tapped = input.pressed.has(POINTER_DOWN) && pointer;
  if (!running) {
    const { minimum, maximum, coarse, fine } = limits(level);
    const clamp = (value: number) => Math.min(maximum, Math.max(minimum, Math.round(value * 10) / 10));
    for (const step of STEPS) {
      const touched = isDrink(level) && tapped && Math.hypot(pointer.x - step.x, pointer.y - step.y) < 45;
      if (input.pressed.has(step.action) || touched) {
        setting = clamp(setting + step.sign * (step.coarse ? coarse : fine));
        sound("tap");
      }
    }
    if (!isDrink(level)) {
      INSULATORS.forEach((_, index) => {
        const tile = TILES[index]!;
        if (input.pressed.has(`material${index + 1}`) || (tapped && Math.abs(pointer.x - tile.x) < 70 && Math.abs(pointer.y - tile.y) < 40)) {
          material = index;
          sound("pop");
        }
      });
      if (tapped && Math.abs(pointer.y - BOX.y) < 120 && pointer.x > BOX.x + BOX.inner - 20 && pointer.x < BOX.x + BOX.inner + maximum * BOX.cm + 50) dragging = true;
      if (dragging && pointer) setting = clamp(Math.round(((pointer.x - BOX.x - BOX.inner) / BOX.cm) * 2) / 2);
    }
    if (input.pressed.has("go") || (tapped && Math.hypot(pointer.x - GO.x, pointer.y - GO.y) < 70)) {
      running = true;
      dragging = false;
      sound("whoosh");
    }
  } else if (rescueVerdict(state, level).status === "playing") {
    progress = Math.min(1, progress + dt / (isDrink(level) ? MIX_SECONDS : DRIVE_SECONDS));
    const status = rescueVerdict({ ...state, running, progress }, level).status;
    if (status !== "playing") sound(status === "won" ? "star" : "splash");
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  return { ...state, running, progress, material, setting, dragging, events };
}

export function rescueVerdict(state: IceCreamState, level: number) {
  if (isDrink(level)) {
    if (!state.running) return { status: "playing" as const, message: drinkOf(level).goal };
    if (state.progress < 1) return { status: "playing" as const, message: "Mixing…" };
    const judged = judgeDrink(drinkOf(level), state.setting);
    return { status: judged.success ? ("won" as const) : ("lost" as const), message: judged.message };
  }
  const journey = JOURNEYS[level] as Journey;
  if (!state.running) return { status: "playing" as const, message: "Pick the insulation, pull the wall thicker and set off." };
  const temperature = temperatureNow(state);
  if (temperature > SOFT_CELSIUS) return { status: "lost" as const, message: `Drip, drip… The ice cream reached ${temperature.toFixed(1)} °C after ${(state.progress * journey.hours).toFixed(1)} h. Try a better insulator or thicker walls.` };
  if (state.progress >= 1) return { status: "won" as const, message: `Delivered at ${temperature.toFixed(1)} °C. Ice cream for everyone!` };
  return { status: "playing" as const, message: `On the road: ${temperature.toFixed(1)} °C.` };
}

export const iceCreamRescue: ArcadeRules<IceCreamState> = {
  id: "ice-cream-rescue",
  title: "Ice Cream Rescue",
  worldId: "thermodynamics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap an insulation (keys 1 to 4), drag the freezer wall thicker (arrow keys) and press Go (Enter). At the drinks stall, add ice or heat the water with the buttons or arrows, then mix.",
  levels: [
    ...JOURNEYS.map((journey, index) => ({ id: `journey-${index + 1}`, title: journey.title, goal: journey.goal })),
    ...DRINKS.map((drink, index) => ({ id: `drink-${index + 1}`, title: drink.title, goal: drink.goal })),
  ],
  actions: [
    ...INSULATORS.map((material, index) => ({ id: `material${index + 1}`, label: material.name, keys: [`${index + 1}`] })),
    { id: "more", label: "Much more", keys: ["ArrowUp"] },
    { id: "less", label: "Much less", keys: ["ArrowDown"] },
    { id: "fineMore", label: "A bit more", keys: ["ArrowRight"] },
    { id: "fineLess", label: "A bit less", keys: ["ArrowLeft"] },
    { id: "go", label: "Go!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createRescue,
  step: stepRescue,
  verdict: rescueVerdict,
  stars: (state, level) => {
    if (isDrink(level)) {
      const { accuracy } = judgeDrink(drinkOf(level), state.setting);
      return accuracy >= 0.6 ? 3 : accuracy >= 0.3 ? 2 : 1;
    }
    const end = iceCreamTemperature(level, state.material, state.setting, (JOURNEYS[level] as Journey).hours);
    return end <= SOFT_CELSIUS - 2 ? 3 : end <= SOFT_CELSIUS - 1 ? 2 : 1;
  },
  hud: (state, level) => {
    if (isDrink(level)) {
      const water = drinkOf(level).control.kind === "water";
      return { meter: { label: water ? "Water" : "Ice", value: state.setting / drinkOf(level).control.maximum, text: water ? `${state.setting} °C` : `${state.setting} g` } };
    }
    const temperature = temperatureNow(state);
    return { meter: { label: "Ice cream", value: Math.min(1, Math.max(0, (temperature + 20) / 20)), text: `${temperature.toFixed(1)} °C (soft above ${SOFT_CELSIUS})` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    if (isDrink(level)) {
      const drink = drinkOf(level);
      const ice = drink.control.kind === "ice" ? state.setting : drink.iceGrams;
      const water = drink.control.kind === "water" ? state.setting : drink.waterCelsius;
      return `${ice} grams of ice at ${drink.iceCelsius} degrees and ${drink.waterKilograms * 1000} grams of water at ${water} degrees.`;
    }
    return `${INSULATORS[state.material]!.name} insulation ${state.setting} centimetres thick. The ice cream is at ${temperatureNow(state).toFixed(1)} degrees Celsius, ${(state.progress * 100).toFixed(0)} percent of the way.`;
  },
  science: {
    idea: "Heat always flows from hot to cold. It leaks through walls by conduction, fast through steel and slowly through foam full of trapped air, and thicker walls slow it more. Melting ice soaks up a great deal of heat without getting any warmer.",
    formula: "Walls: P = k A ΔT / d.  Warming: Q = m c ΔT.  Melting: Q = m L.  In a flask, heat lost = heat gained.",
    explain: (state, level) => {
      if (isDrink(level)) {
        const mixture = mixDrink(drinkOf(level), state.setting);
        return state.running && state.progress >= 1
          ? [{ label: "Settled at", value: `${mixture.finalTemperatureCelsius.toFixed(1)} °C` }, { label: "Ice left", value: `${(mixture.iceMassKilograms * 1000).toFixed(0)} g` }]
          : [{ label: "Setting", value: drinkOf(level).control.kind === "ice" ? `${state.setting} g of ice` : `water at ${state.setting} °C` }];
      }
      const journey = JOURNEYS[level] as Journey;
      const conductance = calculateThermalConductance(INSULATORS[state.material]!.conductivity, BOX_AREA, state.setting / 100);
      return [
        { label: "Insulation", value: `${INSULATORS[state.material]!.name}, ${state.setting} cm` },
        { label: "Heat leaking in at the start", value: `${(conductance * (journey.outsideCelsius - START_CELSIUS)).toFixed(0)} W` },
        { label: "Ice cream", value: `${temperatureNow(state).toFixed(1)} °C` },
        { label: "Journey", value: `${(state.progress * journey.hours).toFixed(1)} of ${journey.hours} h at ${journey.outsideCelsius} °C` },
      ];
    },
    assumptions: "The van carries 20 kg of ice cream with the specific heat of ice at one temperature, a box with 2 m² of walls, and heat entering only by conduction; soft ice cream above −8 °C, so its melting heat is not reached. The drinks are in a perfectly insulated flask with constant specific heats and no evaporation. Walls are drawn thicker than life.",
  },
};
