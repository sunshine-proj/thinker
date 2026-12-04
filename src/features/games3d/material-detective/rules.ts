import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { SPECIFIC_HEAT_WATER } from "../../../physics/core";
import { calculateEquilibriumTemperature } from "../../../physics/thermodynamics";

/**
 * Material Detective (ROADMAP task 288): a grey mystery block is some metal. Drop it, and blocks of known metals, hot
 * into water, compare how far each warms the water, and name it. The specific heat is the fingerprint. The first three
 * cases are those of the round-based game this replaces.
 */
export interface Material { readonly name: string; readonly specificHeat: number }

/** Handbook values near room temperature, J/(kg·K). */
export const MATERIALS: readonly Material[] = Object.freeze([
  { name: "lead", specificHeat: 130 }, { name: "silver", specificHeat: 235 }, { name: "copper", specificHeat: 385 },
  { name: "iron", specificHeat: 450 }, { name: "glass", specificHeat: 840 }, { name: "aluminium", specificHeat: 900 },
]);

export interface Case {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hidden: string;
  readonly mysteryKg: number;
  readonly hotCelsius: number;
  readonly waterKg: number;
  /** Heat capacity of the cup, J/K. */
  readonly cup: number;
  /** How many times anything may be dropped in. */
  readonly dunks: number;
}

export const WATER_CELSIUS = 20;
export const MASS = Object.freeze({ minimum: 0.1, maximum: 0.5, step: 0.05, start: 0.3 });

export const CASES: readonly Case[] = Object.freeze([
  { id: "first-sample", title: "The first sample", goal: "Name the grey block: drop it in the water, then drop known blocks to compare.", hidden: "aluminium", mysteryKg: 0.2, hotCelsius: 99, waterKg: 0.3, cup: 0, dunks: 5 },
  { id: "copper-clue", title: "A heavier clue", goal: "This block is not 0.3 kg. Match its mass to compare fairly.", hidden: "copper", mysteryKg: 0.4, hotCelsius: 90, waterKg: 0.25, cup: 0, dunks: 4 },
  { id: "real-calorimeter", title: "A real cup", goal: "The cup soaks up heat too. Compare in the same cup and the cup cancels out.", hidden: "iron", mysteryKg: 0.3, hotCelsius: 95, waterKg: 0.3, cup: 120, dunks: 4 },
  { id: "soft-and-heavy", title: "Soft and heavy", goal: "This one hardly warms the water at all.", hidden: "lead", mysteryKg: 0.5, hotCelsius: 99, waterKg: 0.2, cup: 0, dunks: 4 },
  { id: "silver-lining", title: "Silver lining", goal: "A small precious block. Three drops only.", hidden: "silver", mysteryKg: 0.15, hotCelsius: 99, waterKg: 0.15, cup: 0, dunks: 3 },
  { id: "see-through", title: "Painted grey", goal: "Not every mystery block is a metal.", hidden: "glass", mysteryKg: 0.25, hotCelsius: 80, waterKg: 0.2, cup: 0, dunks: 3 },
  { id: "close-call", title: "Close call", goal: "Two suspects are very alike. Use plenty of block and little water. Three drops.", hidden: "copper", mysteryKg: 0.5, hotCelsius: 99, waterKg: 0.15, cup: 0, dunks: 3 },
  { id: "big-cup", title: "The thick cup", goal: "A thick cup and a light block. Three drops.", hidden: "aluminium", mysteryKg: 0.15, hotCelsius: 90, waterKg: 0.25, cup: 150, dunks: 3 },
  { id: "two-drops", title: "Two drops", goal: "Only two drops: the mystery block and one clue. Think about which clue.", hidden: "silver", mysteryKg: 0.35, hotCelsius: 99, waterKg: 0.2, cup: 0, dunks: 2 },
  { id: "master", title: "Master detective", goal: "Light block, thick cup, two drops.", hidden: "iron", mysteryKg: 0.45, hotCelsius: 99, waterKg: 0.2, cup: 200, dunks: 2 },
]);

export const caseOf = (level: number): Case => CASES[Math.min(CASES.length - 1, Math.max(0, level))] as Case;
const materialOf = (name: string): Material => MATERIALS.find((material) => material.name === name)!;

/** The final temperature when a block of `material` at the oven's temperature is dropped into the cup of water. */
export function dunkReading(round: Case, material: string, massKg: number): number {
  return calculateEquilibriumTemperature([
    { heatCapacityJoulesPerKelvin: round.waterKg * SPECIFIC_HEAT_WATER + round.cup, temperatureCelsius: WATER_CELSIUS },
    { heatCapacityJoulesPerKelvin: massKg * materialOf(material).specificHeat, temperatureCelsius: round.hotCelsius },
  ]);
}

// ---------- the stage ----------
/** The shelf: the mystery block first, then the known metals. */
export const SHELF = Object.freeze(Array.from({ length: MATERIALS.length + 1 }, (_, index) => ({ x: 90 + index * 130, y: 165 })));
export const BEAKER = Object.freeze({ x: 300, y: 390 });
export const BUTTONS = Object.freeze([
  { action: "heavier", label: "+ mass", x: 520, y: 300 },
  { action: "lighter", label: "− mass", x: 520, y: 420 },
  { action: "name", label: "That's it!", x: 840, y: 480 },
] as const);
const SPLASH_SECONDS = 1.2;

export interface Dunk { readonly block: number; readonly massKg: number; readonly celsius: number }

export interface DetectiveState {
  readonly level: number;
  /** 0 is the mystery block; 1… are MATERIALS. */
  readonly selected: number;
  readonly massKg: number;
  readonly dunks: readonly Dunk[];
  readonly sinceDunk: number;
  /** Index into MATERIALS of the accusation, once made. */
  readonly named: number | null;
  readonly note: string;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createCase(level: number): DetectiveState {
  return { level, selected: 0, massKg: MASS.start, dunks: [], sinceDunk: SPLASH_SECONDS, named: null, note: "", events: [] };
}

export const massOf = (state: DetectiveState): number => (state.selected === 0 ? caseOf(state.level).mysteryKg : state.massKg);

export function stepCase(state: DetectiveState, input: ArcadeInput, dt: number, level: number): DetectiveState {
  const round = caseOf(level);
  if (state.named !== null) return state;
  let { selected, massKg, dunks, note, events } = state;
  let sinceDunk = state.sinceDunk + dt;
  let named: number | null = null;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const tapped = input.pressed.has(POINTER_DOWN) && input.pointer ? input.pointer : null;
  const near = (spot: { x: number; y: number }, x = 55, y = 45) => tapped !== null && Math.abs(tapped.x - spot.x) < x && Math.abs(tapped.y - spot.y) < y;
  const pressed = (action: (typeof BUTTONS)[number]["action"]) => input.pressed.has(action) || near(BUTTONS.find((button) => button.action === action)!, 75);
  const count = SHELF.length;
  let chosen = selected;
  if (input.pressed.has("next")) chosen = (selected + 1) % count;
  if (input.pressed.has("previous")) chosen = (selected + count - 1) % count;
  const picked = SHELF.findIndex((spot) => near(spot, 62, 60));
  if (picked >= 0) chosen = picked;
  if (chosen !== selected) {
    selected = chosen;
    note = "";
    sound("tap");
  }
  const mass = Number(pressed("heavier")) - Number(pressed("lighter"));
  if (mass && selected !== 0) {
    massKg = Math.round(Math.min(MASS.maximum, Math.max(MASS.minimum, massKg + mass * MASS.step)) * 100) / 100;
    sound("tap");
  } else if (mass) note = "The mystery block can't be cut. Change the mass of a known block.";
  if ((input.pressed.has("dunk") || near(BEAKER, 90, 100)) && sinceDunk >= SPLASH_SECONDS) {
    if (dunks.length >= round.dunks) note = "No drops left. Pick the metal you suspect and say “That's it!”";
    else {
      const blockMass = selected === 0 ? round.mysteryKg : massKg;
      const material = selected === 0 ? round.hidden : MATERIALS[selected - 1]!.name;
      dunks = [...dunks, { block: selected, massKg: blockMass, celsius: dunkReading(round, material, blockMass) }];
      sinceDunk = 0;
      note = "";
      sound("splash");
    }
  }
  if (pressed("name")) {
    if (selected === 0) note = "Pick the known metal you think it is first.";
    else if (!dunks.some((dunk) => dunk.block === 0)) note = "Drop the mystery block in the water first.";
    else {
      named = selected - 1;
      sound(MATERIALS[named]!.name === round.hidden ? "star" : "lose");
    }
  }
  return { ...state, selected, massKg, dunks, sinceDunk, named, note, events };
}

export function detectiveVerdict(state: DetectiveState, level: number) {
  const round = caseOf(level);
  if (state.named !== null) {
    const guess = MATERIALS[state.named]!;
    const truth = materialOf(round.hidden);
    return guess.name === truth.name
      ? { status: "won" as const, message: `Case closed: it is ${truth.name} (${truth.specificHeat} J/kg·K).` }
      : { status: "lost" as const, message: `Not ${guess.name}. A ${round.mysteryKg} kg block of ${guess.name} would give ${dunkReading(round, guess.name, round.mysteryKg).toFixed(1)} °C; the mystery block gave ${dunkReading(round, truth.name, round.mysteryKg).toFixed(1)} °C.` };
  }
  const last = state.dunks.at(-1);
  const message = state.note || (last ? `The water reached ${last.celsius.toFixed(1)} °C.` : round.goal);
  return { status: "playing" as const, message };
}

export const blockName = (block: number): string => (block === 0 ? "Mystery" : MATERIALS[block - 1]!.name);

export const materialDetective: ArcadeRules<DetectiveState> = {
  id: "material-detective",
  title: "Material Detective",
  worldId: "thermodynamics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a block on the shelf (← →), set a known block's mass (↑ ↓) and tap the beaker to drop it in (Space). When you know the metal, pick it and tap That's it! (Enter).",
  levels: CASES.map((round) => ({ id: round.id, title: round.title, goal: round.goal })),
  actions: [
    { id: "previous", label: "Previous block", keys: ["ArrowLeft"] },
    { id: "next", label: "Next block", keys: ["ArrowRight"] },
    { id: "heavier", label: "More mass", keys: ["ArrowUp"] },
    { id: "lighter", label: "Less mass", keys: ["ArrowDown"] },
    { id: "dunk", label: "Drop it in", keys: [" "] },
    { id: "name", label: "That's it!", keys: ["Enter"] },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createCase,
  step: stepCase,
  verdict: detectiveVerdict,
  stars: (state) => (state.dunks.length <= 2 ? 3 : state.dunks.length === 3 ? 2 : 1),
  hud: (state, level) => {
    const left = caseOf(level).dunks - state.dunks.length;
    return { meter: { label: "Drops left", value: left / caseOf(level).dunks, text: String(left) } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const round = caseOf(level);
    const readings = state.dunks.map((dunk) => `${blockName(dunk.block)} ${dunk.massKg} kilograms gave ${dunk.celsius.toFixed(1)} degrees`).join("; ");
    const selected = state.selected === 0 ? "the mystery block" : `${blockName(state.selected)}, ${MATERIALS[state.selected - 1]!.specificHeat} joules per kilogram per kelvin`;
    return `Selected: ${selected}, ${massOf(state)} kilograms. ${round.waterKg} kilograms of water at ${WATER_CELSIUS} degrees; blocks at ${round.hotCelsius} degrees. ${readings || "Nothing dropped in yet."}`;
  },
  science: {
    idea: "Heat flows from a hot block into cooler water until they share one temperature. Each material stores its own amount of heat for each kilogram and degree, its specific heat, so equal blocks of different metals warm the water by different amounts.",
    formula: "m_block c_block (T_block − T_final) = (m_water c_water + C_cup)(T_final − T_water),  c_water = 4186 J/kg·K",
    explain: (state, level) => {
      const round = caseOf(level);
      return [
        { label: "Water", value: `${round.waterKg} kg at ${WATER_CELSIUS} °C${round.cup ? `, cup ${round.cup} J/K` : ""}` },
        ...state.dunks.map((dunk) => ({ label: `${blockName(dunk.block)}, ${dunk.massKg} kg`, value: `${dunk.celsius.toFixed(1)} °C` })),
      ];
    },
    assumptions: "A perfectly insulated cup, the block and water reaching one temperature at once, constant specific heats, a fresh cup of water for every drop, every block heated to the same temperature below boiling, and an exact thermometer. All blocks are painted grey.",
  },
};
