import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateRoomTemperature, calculateThermalConductance } from "../../../physics/thermodynamics";
import { AMBIENT, IRRADIANCE, MEALS, REFLECTIVITY, SUN_ELEVATION, WRAPS, runCooker, type Cooker, type Meal } from "./cooker";

/**
 * Penguin Igloo Builder (ROADMAP task 289): drag a snow dome bigger or smaller and its walls thicker or thinner, then
 * let the night decide. The nights are those of the 2D game this replaces; the meals after them come from Solar Cooker.
 */
/** Packed snow conducts heat poorly: about 0.15 W/(m·K). */
export const SNOW_CONDUCTIVITY = 0.15;
/** Heat given off by one resting emperor penguin, in watts. */
export const PENGUIN_WATTS = 60;
export const FLOOR_PER_PENGUIN = 0.5;
/** Heat capacity of the air and the inner snow surface that warm up, in J/K. */
const HEAT_CAPACITY = 5e4;
export const NIGHT_HOURS = 12;
export const NIGHT_SECONDS = 10;
const COOK_SECONDS = 3;
const MELT_CELSIUS = 0;

export interface Night { readonly title: string; readonly goal: string; readonly penguins: number; readonly outsideCelsius: number; readonly snowM3: number; readonly cosyFrom: number }
export const NIGHTS: readonly Night[] = [
  { title: "First night", goal: "Build an igloo for 4 penguins. By morning it must be between −10 °C and 0 °C inside (above 0 °C the igloo melts!).", penguins: 4, outsideCelsius: -30, snowM3: 1, cosyFrom: -10 },
  { title: "Blizzard", goal: "Only 2 penguins and −40 °C outside, with just 0.4 m³ of snow. Get them to −12 °C or warmer.", penguins: 2, outsideCelsius: -40, snowM3: 0.4, cosyFrom: -12 },
  { title: "Penguin party", goal: "10 penguins make a lot of heat! Keep the igloo between −8 °C and 0 °C so it does not melt.", penguins: 10, outsideCelsius: -20, snowM3: 1.5, cosyFrom: -8 },
  { title: "Mild night", goal: "Only −10 °C outside tonight, and 6 penguins. Keep it between −5 °C and 0 °C.", penguins: 6, outsideCelsius: -10, snowM3: 2, cosyFrom: -5 },
  { title: "Just two", goal: "Two penguins at −25 °C with 1 m³ of snow. Reach −8 °C or warmer.", penguins: 2, outsideCelsius: -25, snowM3: 1, cosyFrom: -8 },
  { title: "Big family", goal: "8 penguins at −35 °C and plenty of snow (3 m³). Between −10 °C and 0 °C.", penguins: 8, outsideCelsius: -35, snowM3: 3, cosyFrom: -10 },
  { title: "Little snow", goal: "5 penguins at −30 °C but only 0.6 m³ of snow. Get them to −15 °C or warmer.", penguins: 5, outsideCelsius: -30, snowM3: 0.6, cosyFrom: -15 },
  { title: "Crowded igloo", goal: "16 penguins! So much body heat. Keep it between −6 °C and 0 °C.", penguins: 16, outsideCelsius: -25, snowM3: 2.5, cosyFrom: -6 },
  { title: "Polar storm", goal: "−50 °C! 4 penguins and 1.2 m³ of snow. Reach −15 °C or warmer.", penguins: 4, outsideCelsius: -50, snowM3: 1.2, cosyFrom: -15 },
  { title: "Penguin palace", goal: "12 penguins at −40 °C with 4 m³ of snow. Make it just right: −4 °C to 0 °C.", penguins: 12, outsideCelsius: -40, snowM3: 4, cosyFrom: -4 },
];

export interface IglooDesign { readonly radius: number; readonly wallCm: number }

/** A hemispherical dome: wall area 2πr², snow volume ≈ 2πr²·d, floor πr². Heat escapes only through the dome. */
export function iglooFacts(level: number, design: IglooDesign) {
  const night = NIGHTS[level] as Night;
  const wall = 2 * Math.PI * design.radius ** 2;
  const snow = wall * (design.wallCm / 100);
  const floor = Math.PI * design.radius ** 2;
  const conductance = calculateThermalConductance(SNOW_CONDUCTIVITY, wall, design.wallCm / 100);
  const heat = night.penguins * PENGUIN_WATTS;
  return { snow, floor, fits: floor >= night.penguins * FLOOR_PER_PENGUIN, enoughSnow: snow <= night.snowM3, conductance, heat, steady: night.outsideCelsius + heat / conductance };
}

export function iglooTemperature(level: number, design: IglooDesign, hours: number): number {
  const night = NIGHTS[level] as Night;
  const facts = iglooFacts(level, design);
  return calculateRoomTemperature(
    { outsideTemperatureCelsius: night.outsideCelsius, heaterPowerWatts: facts.heat, conductanceWattsPerKelvin: facts.conductance, heatCapacityJoulesPerKelvin: HEAT_CAPACITY, initialTemperatureCelsius: night.outsideCelsius },
    hours * 3600,
  );
}

export const isMeal = (level: number): boolean => level >= NIGHTS.length;
export const mealOf = (level: number): Meal => MEALS[Math.min(MEALS.length - 1, Math.max(0, level - NIGHTS.length))] as Meal;

// ---------- the stage ----------
export const DOME = Object.freeze({ x: 440, ground: 460, perMetre: 125 });
/** Dragging the wall handle: stage pixels per centimetre of wall. */
export const WALL_PX = 6;
export const GO = Object.freeze({ x: 860, y: 490 });
export const DISH = Object.freeze({ x: 430, y: 380, perMetre: 150 });
export const WRAP_SPOT = Object.freeze({ x: 760, y: 300 });
/** The two things a drag can change, and where their handles are. */
export function handles(state: IglooState): readonly { readonly id: Grip["id"]; readonly x: number; readonly y: number; readonly label: string }[] {
  if (isMeal(state.level)) {
    const meal = mealOf(state.level);
    const half = (state.cooker.diameter * DISH.perMetre) / 2;
    const angle = (state.cooker.tilt * Math.PI) / 180;
    return [
      ...(meal.diameter ? [{ id: "size" as const, x: DISH.x + half, y: DISH.y, label: "dish" }] : []),
      ...(meal.tilt ? [{ id: "tilt" as const, x: DISH.x + Math.cos(angle) * 190, y: DISH.y - Math.sin(angle) * 190, label: "aim" }] : []),
    ];
  }
  const outer = (state.design.radius + state.design.wallCm / 100) * DOME.perMetre;
  return [
    { id: "size", x: DOME.x - state.design.radius * DOME.perMetre, y: DOME.ground - 14, label: "size" },
    { id: "wall", x: DOME.x, y: DOME.ground - outer, label: "wall" },
  ];
}

interface Grip { readonly id: "size" | "wall" | "tilt"; readonly x: number; readonly y: number; readonly design: IglooDesign; readonly cooker: Cooker }

export interface IglooState {
  readonly level: number;
  readonly design: IglooDesign;
  readonly cooker: Cooker;
  readonly grip: Grip | null;
  readonly running: boolean;
  readonly progress: number;
  readonly problem: "none" | "too-small" | "no-snow" | "melted";
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createIgloo(level: number): IglooState {
  return { level, design: { radius: 1.5, wallCm: 10 }, cooker: isMeal(level) ? mealOf(level).start : MEALS[0]!.start, grip: null, running: false, progress: 0, problem: "none", events: [] };
}

const round = (value: number, step: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(value / step) * step));
const tidy = (value: number) => Math.round(value * 1000) / 1000;
const withRadius = (design: IglooDesign, radius: number) => ({ ...design, radius: tidy(round(radius, 0.05, 0.5, 2.5)) });
const withWall = (design: IglooDesign, wallCm: number) => ({ ...design, wallCm: round(wallCm, 1, 5, 50) });
function shape(level: number, cooker: Cooker, change: Partial<Cooker>): Cooker {
  const meal = mealOf(level);
  const next = { ...cooker, ...change };
  return {
    diameter: meal.diameter ? tidy(round(next.diameter, 0.05, meal.diameter[0], meal.diameter[1])) : cooker.diameter,
    tilt: meal.tilt ? round(next.tilt, 1, 0, 90) : cooker.tilt,
    loss: meal.lagging ? next.loss : cooker.loss,
  };
}
const wrapStep = (loss: number, by: number) => WRAPS[Math.min(WRAPS.length - 1, Math.max(0, WRAPS.indexOf(loss) + by))]!;

export function stepIgloo(state: IglooState, input: ArcadeInput, dt: number, level: number): IglooState {
  let { design, cooker, grip, running, progress, problem, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const meal = isMeal(level) ? mealOf(level) : null;
  if (running) {
    if (iglooVerdict(state, level).status !== "playing") return state;
    progress = Math.min(1, progress + dt / (meal ? COOK_SECONDS : NIGHT_SECONDS));
    if (!meal && iglooTemperature(level, design, progress * NIGHT_HOURS) > MELT_CELSIUS) problem = "melted";
    const status = iglooVerdict({ ...state, progress, problem }, level).status;
    if (status !== "playing") sound(status === "won" ? "star" : problem === "melted" ? "splash" : "lose");
    return { ...state, progress, problem, events };
  }
  const pointer = input.pointer;
  const tapped = input.pressed.has(POINTER_DOWN) && pointer ? pointer : null;
  if (tapped) {
    const held = handles(state).find((handle) => Math.hypot(handle.x - tapped.x, handle.y - tapped.y) < 55);
    if (held) grip = { id: held.id, x: tapped.x, y: tapped.y, design, cooker };
  }
  if (grip && pointer?.down) {
    if (!meal) {
      design = grip.id === "size" ? withRadius(grip.design, grip.design.radius + (grip.x - pointer.x) / DOME.perMetre) : withWall(grip.design, grip.design.wallCm + (grip.y - pointer.y) / WALL_PX);
    } else if (grip.id === "size") {
      cooker = shape(level, cooker, { diameter: grip.cooker.diameter + (2 * (pointer.x - grip.x)) / DISH.perMetre });
    } else {
      cooker = shape(level, cooker, { tilt: (Math.atan2(DISH.y - pointer.y, pointer.x - DISH.x) * 180) / Math.PI });
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) grip = null;
  // Keys: left and right shape the size; up and down the walls, the aim or the pot's wrap.
  const across = Number(input.pressed.has("bigger")) - Number(input.pressed.has("smaller"));
  const up = Number(input.pressed.has("thicker")) - Number(input.pressed.has("thinner"));
  if (across || up) {
    sound("tap");
    if (!meal) design = withWall(withRadius(design, design.radius + 0.05 * across), design.wallCm + up);
    else cooker = shape(level, cooker, { diameter: cooker.diameter + 0.05 * across, tilt: cooker.tilt + 2 * up, loss: wrapStep(cooker.loss, up) });
  }
  if (meal?.lagging && tapped && Math.hypot(tapped.x - WRAP_SPOT.x, tapped.y - WRAP_SPOT.y) < 70) {
    cooker = { ...cooker, loss: WRAPS[(WRAPS.indexOf(cooker.loss) + 1) % WRAPS.length]! };
    sound("pop");
  }
  if (design !== state.design || cooker !== state.cooker) problem = "none";
  if (input.pressed.has("go") || (tapped && Math.hypot(tapped.x - GO.x, tapped.y - GO.y) < 70)) {
    const facts = meal ? null : iglooFacts(level, design);
    if (facts && !facts.fits) problem = "too-small";
    else if (facts && !facts.enoughSnow) problem = "no-snow";
    else {
      running = true;
      grip = null;
    }
    sound(running ? "whoosh" : "bounce");
  }
  return { ...state, design, cooker, grip, running, progress, problem, events };
}

export function iglooVerdict(state: IglooState, level: number) {
  if (isMeal(level)) {
    if (!state.running) return { status: "playing" as const, message: mealOf(level).goal };
    if (state.progress < 1) return { status: "playing" as const, message: "Cooking in the sun…" };
    const result = runCooker(mealOf(level), state.cooker);
    return { status: result.success ? ("won" as const) : ("lost" as const), message: result.message };
  }
  const night = NIGHTS[level] as Night;
  if (state.problem === "too-small") return { status: "playing" as const, message: `The penguins do not fit: ${night.penguins} penguins need ${night.penguins * FLOOR_PER_PENGUIN} m² of floor.` };
  if (state.problem === "no-snow") return { status: "playing" as const, message: `There is not enough snow: you have ${night.snowM3} m³.` };
  if (!state.running) return { status: "playing" as const, message: "Shape the igloo, then start the night." };
  const temperature = iglooTemperature(level, state.design, state.progress * NIGHT_HOURS);
  if (state.problem === "melted") return { status: "lost" as const, message: "Drip! The penguins made it warmer than 0 °C and the igloo started to melt. Make it bigger or the walls thinner." };
  if (state.progress < 1) return { status: "playing" as const, message: `${(state.progress * NIGHT_HOURS).toFixed(0)} hours into the night: ${temperature.toFixed(1)} °C inside.` };
  return temperature >= night.cosyFrom
    ? { status: "won" as const, message: `Good morning! The penguins slept at a cosy ${temperature.toFixed(1)} °C.` }
    : { status: "lost" as const, message: `Brrr! Only ${temperature.toFixed(1)} °C inside by morning. Make the igloo smaller or the walls thicker.` };
}

export const penguinIgloo: ArcadeRules<IglooState> = {
  id: "penguin-igloo",
  title: "Penguin Igloo Builder",
  worldId: "thermodynamics",
  host: "ember",
  theme: "night",
  music: "night",
  howToPlay: "Drag the igloo's side to resize it (← →) and its top to change the wall (↑ ↓), then press Start (Enter). At the solar cooker, drag the dish or its aim and tap the pot wrap.",
  levels: [
    ...NIGHTS.map((night, index) => ({ id: `night-${index + 1}`, title: night.title, goal: night.goal })),
    ...MEALS.map((meal, index) => ({ id: `meal-${index + 1}`, title: meal.title, goal: meal.goal })),
  ],
  actions: [
    { id: "smaller", label: "Smaller", keys: ["ArrowLeft"] },
    { id: "bigger", label: "Bigger", keys: ["ArrowRight"] },
    { id: "thicker", label: "More", keys: ["ArrowUp"] },
    { id: "thinner", label: "Less", keys: ["ArrowDown"] },
    { id: "go", label: "Start", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createIgloo,
  step: stepIgloo,
  verdict: iglooVerdict,
  stars: (state, level) => {
    if (isMeal(level)) {
      const { accuracy } = runCooker(mealOf(level), state.cooker);
      return accuracy >= 0.5 ? 3 : accuracy >= 0.25 ? 2 : 1;
    }
    const night = NIGHTS[level] as Night;
    const middle = (night.cosyFrom + MELT_CELSIUS) / 2;
    const off = Math.abs(iglooTemperature(level, state.design, NIGHT_HOURS) - middle) / ((MELT_CELSIUS - night.cosyFrom) / 2);
    return off <= 0.4 ? 3 : off <= 0.8 ? 2 : 1;
  },
  hud: (state, level) => {
    if (isMeal(level)) return { meter: { label: "Cooking", value: state.progress, text: `${Math.round(state.progress * 100)} %` } };
    const night = NIGHTS[level] as Night;
    const facts = iglooFacts(level, state.design);
    return {
      goal: { done: Math.round(state.progress * NIGHT_HOURS), total: NIGHT_HOURS, label: "Hours of night" },
      meter: { label: "Snow", value: Math.min(1, facts.snow / night.snowM3), text: `${facts.snow.toFixed(2)} of ${night.snowM3} m³` },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    if (isMeal(level)) return `A ${state.cooker.diameter.toFixed(2)} metre dish aimed ${state.cooker.tilt} degrees above the horizon, with the sun at ${SUN_ELEVATION} degrees, and a pot losing ${state.cooker.loss} watts per square metre per kelvin.`;
    const facts = iglooFacts(level, state.design);
    return `Igloo of radius ${state.design.radius.toFixed(2)} metres with ${state.design.wallCm} centimetre walls, using ${facts.snow.toFixed(2)} cubic metres of snow, floor ${facts.floor.toFixed(1)} square metres.`;
  },
  science: {
    idea: "Heat leaks out through walls by conduction, and sunlight brings heat in by radiation. Something stops warming when the heat coming in equals the heat leaking out: thermal equilibrium.",
    formula: "Igloo: T = T_outside + P / U, with U = k A / d.  Solar cooker: P = I A ρ cos θ, t = m c ΔT / P, T = T_air + P / (h S).",
    explain: (state, level) => {
      if (isMeal(level)) {
        const result = runCooker(mealOf(level), state.cooker);
        const base = [{ label: "Dish", value: `${state.cooker.diameter.toFixed(2)} m at ${state.cooker.tilt}°` }];
        if (!state.running || state.progress < 1) return base;
        return [
          ...base,
          { label: "Power collected", value: `${result.powerWatts.toFixed(0)} W` },
          result.steadyCelsius === null ? { label: "Time to boil", value: result.minutes === null ? "never" : `${result.minutes.toFixed(1)} min` } : { label: "Oven settles at", value: `${result.steadyCelsius.toFixed(0)} °C` },
        ];
      }
      const facts = iglooFacts(level, state.design);
      return [
        { label: "Penguin heat", value: `${facts.heat} W` },
        { label: "Walls let through", value: `${facts.conductance.toFixed(1)} W for each °C` },
        { label: "Floor", value: `${facts.floor.toFixed(1)} m² (need ${(NIGHTS[level] as Night).penguins * FLOOR_PER_PENGUIN} m²)` },
        { label: "Inside now", value: `${iglooTemperature(level, state.design, state.progress * NIGHT_HOURS).toFixed(1)} °C` },
      ];
    },
    assumptions: `A hemispherical dome of packed snow (k = ${SNOW_CONDUCTIVITY} W/m·K) with thin walls, no heat lost through the floor or entrance, still air at one temperature, a heat capacity of 50 kJ/K and ${PENGUIN_WATTS} W from each penguin. The cooker has ${IRRADIANCE} W/m² of sunshine, a perfectly focused dish reflecting ${REFLECTIVITY * 100} %, ${AMBIENT} °C air and one loss coefficient for the pot.`,
  },
};
