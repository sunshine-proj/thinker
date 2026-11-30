import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { LATENT_HEAT_FUSION_WATER } from "../../physics/core";
import { calculateDaySunshine, calculateIceHeatGain, calculateMeltRate, type IceHeatGain } from "../../physics/thermodynamics";

/**
 * Ice Palace Keeper (ROADMAP task 185). Keep an ice palace from melting through a sunny day. Heat reaches the ice
 * three ways: sunshine (radiation), warm wind (convection) and warm ground (conduction), and every 334 kJ that gets
 * in melts a kilogram (latent heat). Each defence blocks one route: a parasol or a reflective foil for the sun, a
 * snow wall against the wind, a straw mat on the warm ground, and a fan that blows cold air from an ice cave
 * (src/physics/thermodynamics/meltingIce.ts). Find the biggest heat route and block it with the fewest coins.
 */

/** Hours of sunshine in the game's day, and how long that day lasts on screen. */
export const DAY_HOURS = 10;
export const DAY_SECONDS = 45;
const TIME_SPEED = (DAY_HOURS * 3600) / DAY_SECONDS;

export const PALACE = Object.freeze({
  massKilograms: 300,
  sunlitArea: 3,
  airArea: 6,
  floorArea: 2,
  /** Old snowy ice absorbs about 45 % of sunshine and reflects the rest. */
  absorptivity: 0.45,
});

export type Slot = "roof" | "west" | "east" | "floor";
export const SLOTS: readonly Slot[] = Object.freeze(["roof", "west", "east", "floor"]);
export type DefenceId = "parasol" | "foil" | "snow-wall" | "fan" | "straw";

export const DEFENCES: Readonly<Record<DefenceId, { readonly name: string; readonly cost: number; readonly blurb: string }>> = Object.freeze({
  parasol: { name: "Parasol", cost: 2, blurb: "Shades the roof from the sun (blocks 90 %)" },
  foil: { name: "Shiny foil", cost: 1, blurb: "Reflects sunlight (the ice absorbs 10 %, not 45 %)" },
  "snow-wall": { name: "Snow wall", cost: 2, blurb: "Slows the wind from its side to a fifth" },
  fan: { name: "Fan", cost: 3, blurb: "Blows air from its side onto the palace at 5 m/s (half cave air on the cave side)" },
  straw: { name: "Straw mat", cost: 1, blurb: "Insulates the ice from warm ground" },
});
const SLOT_CHOICES: Readonly<Record<Slot, readonly DefenceId[]>> = Object.freeze({
  roof: ["parasol", "foil"],
  west: ["snow-wall", "fan"],
  east: ["snow-wall", "fan"],
  floor: ["straw"],
});
const SHADE_OF_PARASOL = 0.9;
const FOIL_ABSORPTIVITY = 0.1;
const WALL_WIND_FACTOR = 0.2;
const FAN_SPEED = 5;
/** Share of cave air in what a fan on the cave side blows at the palace. */
const FAN_MIX = 0.5;
const PLACEMENT_SETTLE_SECONDS = 1;
const SOIL = Object.freeze({ conductivity: 1.0, thickness: 0.1 });
const STRAW = Object.freeze({ conductivity: 0.06, thickness: 0.1 });

export interface Day {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly peakSun: number;
  readonly airCelsius: number;
  readonly groundCelsius: number;
  readonly windSpeed: number;
  /** Where the wind blows from in the morning and the afternoon. */
  readonly windFrom: readonly ["west" | "east", "west" | "east"];
  /** The side with a cold ice cave, if any, and the cave's air temperature. */
  readonly cave: { readonly side: "west" | "east"; readonly celsius: number } | null;
  /** Ice that must be left at sunset, as a fraction. */
  readonly keep: number;
  readonly budget: number;
  /** Coins a smart keeper needs; spending no more earns three stars. */
  readonly par: number;
}

export const DAYS: readonly Day[] = Object.freeze([
  { id: "sunny-morning", title: "Sunny day", goal: "Bright sun, hardly any wind. Keep 75 % of the palace.", peakSun: 900, airCelsius: 2, groundCelsius: 2, windSpeed: 0.5, windFrom: ["west", "west"], cave: null, keep: 0.75, budget: 4, par: 1 },
  { id: "breezy", title: "Warm breeze", goal: "A warm wind blows from the west. Keep 60 % of the palace.", peakSun: 300, airCelsius: 10, groundCelsius: 2, windSpeed: 4, windFrom: ["west", "west"], cave: null, keep: 0.6, budget: 4, par: 2 },
  { id: "hot-spring", title: "Hot spring", goal: "The palace sits on warm ground near a hot spring. Keep 80 %.", peakSun: 300, airCelsius: 3, groundCelsius: 25, windSpeed: 0.5, windFrom: ["east", "east"], cave: null, keep: 0.8, budget: 4, par: 1 },
  { id: "sun-and-wind", title: "Sun and wind", goal: "Sunshine and a warm east wind. Keep 70 %.", peakSun: 800, airCelsius: 8, groundCelsius: 3, windSpeed: 4, windFrom: ["east", "east"], cave: null, keep: 0.7, budget: 6, par: 3 },
  { id: "wind-change", title: "The wind turns", goal: "The wind blows from the west, then from the east after noon. Move your wall in time! Keep 67 %.", peakSun: 300, airCelsius: 10, groundCelsius: 2, windSpeed: 4, windFrom: ["west", "east"], cave: null, keep: 0.67, budget: 5, par: 2 },
  { id: "ice-cave", title: "Ice cave", goal: "A still, hot day, but there's a freezing ice cave to the east. Keep 80 %.", peakSun: 400, airCelsius: 16, groundCelsius: 4, windSpeed: 0.5, windFrom: ["west", "west"], cave: { side: "east", celsius: -12 }, keep: 0.8, budget: 6, par: 4 },
  { id: "heatwave", title: "Heatwave", goal: "Strong sun, warm air and a west wind. Keep 70 %.", peakSun: 900, airCelsius: 12, groundCelsius: 8, windSpeed: 3, windFrom: ["west", "west"], cave: null, keep: 0.7, budget: 7, par: 4 },
  { id: "grand-ball", title: "The grand ball", goal: "The queen's ball is tonight! Sun, warm ground, a turning wind and an ice cave to the west. Keep 85 %.", peakSun: 800, airCelsius: 9, groundCelsius: 12, windSpeed: 4, windFrom: ["east", "west"], cave: { side: "west", celsius: -10 }, keep: 0.85, budget: 8, par: 4 },
]);

export type Placement = Readonly<Record<Slot, DefenceId | null>>;
export const EMPTY_PLACEMENT: Placement = Object.freeze({ roof: null, west: null, east: null, floor: null });

export interface PalaceState {
  readonly phase: "setup" | "day";
  readonly placed: Placement;
  /** Fraction of the day since sunrise, 0–1. */
  readonly day: number;
  readonly ice: number;
  readonly melted: { readonly sun: number; readonly air: number; readonly ground: number };
  /** Most coins' worth of defences standing at once (for at least a second) during the day. */
  readonly peakCost: number;
  /** When the current set of defences was placed. */
  readonly placedAt: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const dayOf = (level: number): Day => DAYS[Math.min(DAYS.length - 1, Math.max(0, level))] as Day;

export const costOf = (placed: Placement): number => SLOTS.reduce((sum, slot) => sum + (placed[slot] ? DEFENCES[placed[slot]].cost : 0), 0);

export function createDay(_level: number): PalaceState {
  return { phase: "setup", placed: EMPTY_PLACEMENT, day: 0, ice: PALACE.massKilograms, melted: { sun: 0, air: 0, ground: 0 }, peakCost: 0, placedAt: 0, time: 0, fx: [], emissions: 0, events: [] };
}

/** Where the wind comes from at this time of day. */
export const windSide = (day: Day, dayFraction: number): "west" | "east" => (dayFraction < 0.5 ? day.windFrom[0] : day.windFrom[1]);

/** The air reaching the palace: the wind (slowed by a snow wall on its side), or the fans' air if any are on. */
export function palaceAir(day: Day, placed: Placement, dayFraction: number): { readonly speed: number; readonly celsius: number; readonly cold: boolean } {
  const fans = (["west", "east"] as const).filter((side) => placed[side] === "fan");
  if (fans.length > 0) {
    // Cave air mixes half-and-half with the day's air on its way to the palace.
    const sideCelsius = (side: "west" | "east") => (day.cave?.side === side ? FAN_MIX * day.cave.celsius + (1 - FAN_MIX) * day.airCelsius : day.airCelsius);
    const celsius = fans.reduce((sum, side) => sum + sideCelsius(side), 0) / fans.length;
    return { speed: FAN_SPEED, celsius, cold: celsius < 0 };
  }
  const from = windSide(day, dayFraction);
  const speed = placed[from] === "snow-wall" ? day.windSpeed * WALL_WIND_FACTOR : day.windSpeed;
  return { speed, celsius: day.airCelsius, cold: day.airCelsius < 0 };
}

/** Heat flowing into the palace by each route at this moment, W. */
export function palaceHeat(level: number, placed: Placement, dayFraction: number): IceHeatGain {
  const day = dayOf(level);
  const air = palaceAir(day, placed, dayFraction);
  const floor = placed.floor === "straw" ? STRAW : SOIL;
  return calculateIceHeatGain({
    irradiance: calculateDaySunshine(day.peakSun, dayFraction),
    shade: placed.roof === "parasol" ? SHADE_OF_PARASOL : 0,
    absorptivity: placed.roof === "foil" ? FOIL_ABSORPTIVITY : PALACE.absorptivity,
    sunlitArea: PALACE.sunlitArea,
    airCelsius: air.celsius,
    airSpeed: air.speed,
    airArea: PALACE.airArea,
    groundCelsius: day.groundCelsius,
    floorConductivity: floor.conductivity,
    floorThickness: floor.thickness,
    floorArea: PALACE.floorArea,
  });
}

/** Cycles a slot through its defences and back to empty, skipping what the budget can't pay for. */
export function cycleSlot(level: number, placed: Placement, slot: Slot): Placement {
  const day = dayOf(level);
  const options: readonly (DefenceId | null)[] = [null, ...SLOT_CHOICES[slot]];
  const current = options.indexOf(placed[slot]);
  for (let step = 1; step <= options.length; step += 1) {
    const candidate = options[(current + step) % options.length] ?? null;
    const next = { ...placed, [slot]: candidate };
    if (costOf(next) <= day.budget) return next;
  }
  return placed;
}

/** Stage positions of the slots. */
export const SLOT_SPOTS: Readonly<Record<Slot, { readonly x: number; readonly y: number }>> = Object.freeze({
  roof: { x: 480, y: 150 },
  west: { x: 300, y: 330 },
  east: { x: 660, y: 330 },
  floor: { x: 480, y: 448 },
});

function addEvent(events: PalaceState["events"], effect: SoundEffect): PalaceState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-6);
}

export function stepDay(state: PalaceState, input: ArcadeInput, dt: number, level: number): PalaceState {
  let placed = state.placed;
  let events = state.events;
  const slotKeys: Readonly<Record<Slot, string>> = { roof: "roof", west: "west", east: "east", floor: "floor" };
  for (const slot of SLOTS) {
    if (input.pressed.has(slotKeys[slot])) placed = cycleSlot(level, placed, slot);
  }
  let phase = state.phase;
  if (input.pressed.has(POINTER_DOWN) && input.pointer) {
    const pointer = input.pointer;
    const slot = SLOTS.find((candidate) => Math.hypot(SLOT_SPOTS[candidate].x - pointer.x, SLOT_SPOTS[candidate].y - pointer.y) < 55);
    if (slot) placed = cycleSlot(level, placed, slot);
    else if (phase === "setup" && Math.hypot(pointer.x - 860, pointer.y - 470) < 70) phase = "day";
  }
  if (placed !== state.placed) events = addEvent(events, "tap");
  if (input.pressed.has("start") && phase === "setup") phase = "day";
  if (phase !== state.phase) events = addEvent(events, "whoosh");
  if (phase === "setup") return { ...state, placed, phase, events, peakCost: costOf(placed), placedAt: state.time + dt, time: state.time + dt };
  // Passing through a defence on the way to another (tapping a slot round) costs nothing; only what stands counts.
  const placedAt = placed !== state.placed ? state.time : state.placedAt;
  const peakCost = state.time + dt - placedAt >= PLACEMENT_SETTLE_SECONDS ? Math.max(state.peakCost, costOf(placed)) : state.peakCost;

  const day = Math.min(1, state.day + dt / DAY_SECONDS);
  const heat = palaceHeat(level, placed, (state.day + day) / 2);
  const seconds = dt * TIME_SPEED;
  const meltedNow = calculateMeltRate(heat.total) * seconds;
  const ice = Math.max(0, state.ice - meltedNow);
  // Share the melting between the routes that brought heat in.
  const incoming = Math.max(0, heat.sun) + Math.max(0, heat.air) + Math.max(0, heat.ground);
  const share = (part: number) => (incoming > 0 && meltedNow > 0 ? (Math.max(0, part) / incoming) * meltedNow : 0);
  let fx = stepParticles(state.fx, dt, 240, 0);
  let emissions = state.emissions;
  const drip = Math.floor(state.ice / 2) !== Math.floor(ice / 2);
  if (drip) {
    emissions += 1;
    const random = createRandom(emissions * 7919);
    fx = emitParticles(fx, { x: 400 + 160 * random(), y: 420, count: 1, speed: 20, direction: Math.PI / 2, spread: 0.3, life: 0.8, size: 6, colours: ["#5ab4ff"] }, random);
  }
  return {
    ...state,
    phase,
    placed,
    day,
    ice,
    melted: { sun: state.melted.sun + share(heat.sun), air: state.melted.air + share(heat.air), ground: state.melted.ground + share(heat.ground) },
    peakCost,
    placedAt,
    time: state.time + dt,
    fx,
    emissions,
    events: day >= 1 && state.day < 1 ? addEvent(events, "star") : events,
  };
}

function verdict(state: PalaceState, level: number) {
  const day = dayOf(level);
  const left = state.ice / PALACE.massKilograms;
  if (left < day.keep) {
    return { status: "lost" as const, message: `Splosh! Only ${Math.round(left * 100)} % is left. Watch the biggest heat arrow and block that route first.` };
  }
  if (state.day >= 1) {
    return { status: "won" as const, message: `Sunset! ${Math.round(left * 100)} % of the palace is still standing, for ${state.peakCost} coin${state.peakCost === 1 ? "" : "s"}.` };
  }
  if (state.phase === "setup") {
    return { status: "playing" as const, message: "Tap the snowflake spots to place defences, then press Start the day. The arrows show where the heat comes in." };
  }
  const heat = palaceHeat(level, state.placed, state.day);
  const routes = [
    { name: "sunshine", value: heat.sun },
    { name: "the wind", value: heat.air },
    { name: "the warm ground", value: heat.ground },
  ].sort((a, b) => b.value - a.value);
  return { status: "playing" as const, message: heat.total <= 0 ? "No heat is getting in. Brilliant!" : `Most heat is coming from ${routes[0]?.name}.` };
}

// ---------- drawing ----------

function drawArrow(context: CanvasRenderingContext2D, from: { x: number; y: number }, to: { x: number; y: number }, watts: number, colour: string): void {
  if (Math.abs(watts) < 5) return;
  const width = Math.min(26, 3 + Math.sqrt(Math.abs(watts)) * 0.6);
  const [start, end] = watts >= 0 ? [from, to] : [to, from];
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  context.strokeStyle = colour;
  context.fillStyle = colour;
  context.lineWidth = width;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x - Math.cos(angle) * width, end.y - Math.sin(angle) * width);
  context.stroke();
  context.beginPath();
  context.moveTo(end.x, end.y);
  context.lineTo(end.x - Math.cos(angle - 0.5) * width * 1.8, end.y - Math.sin(angle - 0.5) * width * 1.8);
  context.lineTo(end.x - Math.cos(angle + 0.5) * width * 1.8, end.y - Math.sin(angle + 0.5) * width * 1.8);
  context.fill();
}

function drawDefence(context: CanvasRenderingContext2D, slot: Slot, defence: DefenceId | null, time: number, reducedMotion: boolean): void {
  const spot = SLOT_SPOTS[slot];
  if (!defence) {
    context.strokeStyle = "rgb(255 255 255 / 80%)";
    context.setLineDash([6, 6]);
    context.lineWidth = 3;
    context.beginPath();
    context.arc(spot.x, spot.y, 30, 0, 2 * Math.PI);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "rgb(255 255 255 / 85%)";
    context.font = "700 26px 'DM Sans', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("❄", spot.x, spot.y + 1);
    return;
  }
  if (defence === "parasol") {
    context.fillStyle = "#ff6b5a";
    context.beginPath();
    context.moveTo(spot.x - 120, spot.y + 10);
    context.quadraticCurveTo(spot.x, spot.y - 70, spot.x + 120, spot.y + 10);
    context.fill();
    context.strokeStyle = "#7a4a1a";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(spot.x, spot.y - 30);
    context.lineTo(spot.x, spot.y + 40);
    context.stroke();
  } else if (defence === "foil") {
    context.fillStyle = "#e6ecf5";
    context.strokeStyle = "#ffffff";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(spot.x - 110, spot.y + 40);
    context.lineTo(spot.x, spot.y - 20);
    context.lineTo(spot.x + 110, spot.y + 40);
    context.closePath();
    context.fill();
    context.stroke();
  } else if (defence === "snow-wall") {
    context.fillStyle = "#ffffff";
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 2; column += 1) {
        context.beginPath();
        context.roundRect(spot.x - 26 + column * 26 + (row % 2) * 6, spot.y + 60 - row * 30, 24, 28, 6);
        context.fill();
      }
    }
  } else if (defence === "fan") {
    context.fillStyle = "#4a5578";
    context.fillRect(spot.x - 4, spot.y, 8, 90);
    const spin = reducedMotion ? 0 : time * 14;
    context.fillStyle = "#7fd0ff";
    for (let blade = 0; blade < 3; blade += 1) {
      const angle = spin + (blade * 2 * Math.PI) / 3;
      context.beginPath();
      context.ellipse(spot.x + Math.cos(angle) * 18, spot.y + Math.sin(angle) * 18, 20, 9, angle, 0, 2 * Math.PI);
      context.fill();
    }
  } else if (defence === "straw") {
    context.fillStyle = "#e8c15a";
    context.fillRect(spot.x - 130, spot.y - 14, 260, 20);
    context.strokeStyle = "#b8902a";
    context.lineWidth = 2;
    for (let i = -120; i <= 120; i += 14) {
      context.beginPath();
      context.moveTo(spot.x + i, spot.y - 12);
      context.lineTo(spot.x + i + 8, spot.y + 4);
      context.stroke();
    }
  }
}

function drawPalace(context: CanvasRenderingContext2D, state: PalaceState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const day = dayOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 440, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  context.fillStyle = day.groundCelsius > 10 ? "#a8c66c" : "#eef6ff";
  context.fillRect(0, 440, STAGE_WIDTH, STAGE_HEIGHT - 440);
  if (day.cave) {
    const x = day.cave.side === "west" ? 70 : 890;
    context.fillStyle = "#cfe6ff";
    context.beginPath();
    context.arc(x, 440, 90, Math.PI, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#1f3a6a";
    context.beginPath();
    context.arc(x, 440, 40, Math.PI, 2 * Math.PI);
    context.fill();
    drawLabel(context, `Ice cave ${day.cave.celsius} °C`, x, 330, "day");
  }

  // The Sun crosses the sky from east (right) to west (left).
  const progress = state.phase === "setup" ? 0.5 : state.day;
  const sunX = 860 - 760 * progress;
  const sunY = 260 - 200 * Math.sin(Math.PI * progress);
  context.fillStyle = "rgb(255 210 63 / 30%)";
  context.beginPath();
  context.arc(sunX, sunY, 46, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.arc(sunX, sunY, 30, 0, 2 * Math.PI);
  context.fill();

  // The palace shrinks as it melts.
  const left = state.ice / PALACE.massKilograms;
  const scale = Math.cbrt(Math.max(0.001, left));
  const base = 440;
  const towers: readonly [number, number, number][] = [[-100, 40, 150], [-50, 50, 200], [0, 60, 250], [50, 50, 200], [100, 40, 150]];
  for (const [dx, width, height] of towers) {
    const h = height * scale;
    const w = width * Math.max(0.5, scale);
    context.fillStyle = "#bfe9ff";
    context.fillRect(480 + dx * scale - w / 2, base - h, w, h);
    context.fillStyle = "#7fd0ff";
    context.beginPath();
    context.moveTo(480 + dx * scale - w / 2 - 4, base - h);
    context.lineTo(480 + dx * scale, base - h - 36 * scale);
    context.lineTo(480 + dx * scale + w / 2 + 4, base - h);
    context.fill();
  }
  context.fillStyle = "rgb(90 180 255 / 35%)";
  context.beginPath();
  context.ellipse(480, base + 4, 170 * (1.2 - 0.2 * scale), 10, 0, 0, 2 * Math.PI);
  context.fill();

  // Heat arrows: sunshine, air, ground.
  const heat = palaceHeat(level, state.placed, progress);
  drawArrow(context, { x: sunX, y: sunY + 30 }, { x: 480, y: 440 - 250 * scale }, heat.sun, "rgb(255 190 40 / 85%)");
  const air = palaceAir(day, state.placed, progress);
  const airSide = (["west", "east"] as const).find((side) => state.placed[side] === "fan") ?? windSide(day, progress);
  const airX = airSide === "west" ? 170 : 790;
  drawArrow(context, { x: airX, y: 380 }, { x: airSide === "west" ? 380 : 580, y: 380 }, heat.air, air.celsius < 0 ? "rgb(90 180 255 / 90%)" : "rgb(255 122 26 / 80%)");
  drawArrow(context, { x: 480, y: 530 }, { x: 480, y: 470 }, heat.ground, "rgb(226 70 59 / 75%)");
  if (!frame.reducedMotion && air.speed > 1) {
    context.strokeStyle = "rgb(255 255 255 / 60%)";
    context.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const travel = (frame.time * 60 * air.speed * 0.3 + i * 70) % 200;
      const x = airSide === "west" ? 140 + travel : 820 - travel;
      context.beginPath();
      context.moveTo(x, 300 + i * 30);
      context.lineTo(x + (airSide === "west" ? 30 : -30), 300 + i * 30);
      context.stroke();
    }
  }

  for (const slot of SLOTS) drawDefence(context, slot, state.placed[slot], frame.time, frame.reducedMotion);
  drawParticles(context, state.fx);

  drawLabel(context, `☀ ${Math.round(heat.sun)} W   💨 ${Math.round(heat.air)} W   ⬆ ${Math.round(heat.ground)} W`, 480, 30, "day");
  drawLabel(context, `Coins ${costOf(state.placed)} / ${day.budget}   Wind from the ${windSide(day, progress)}, ${day.airCelsius} °C`, 480, 62, "day");
  if (state.phase === "setup") {
    context.fillStyle = "#3ed6a5";
    context.beginPath();
    context.arc(860, 470, 56, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, "Start the day ▶", 860, 470, "day");
  } else {
    drawLabel(context, `${Math.round(DAY_HOURS * state.day)} h of ${DAY_HOURS}`, 860, 500, "day");
  }
  drawArt(context, characterPicture("ember", left < day.keep + 0.08 ? "surprised" : "happy"), 110, 470, 80);
}

export const icePalaceKeeper: ArcadeGameDefinition<PalaceState> = {
  id: "ice-palace-keeper",
  title: "Ice Palace Keeper",
  worldId: "thermodynamics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a snowflake spot (or press 1 to 4) to place or change a defence, then Start the day (Enter). You can move defences during the day too. Block the biggest heat arrow first.",
  levels: DAYS.map((day) => ({ id: day.id, title: day.title, goal: day.goal })),
  actions: [
    { id: "start", label: "Start the day", keys: ["Enter"], touchButton: false },
    { id: "roof", label: "Roof", keys: ["1"] },
    { id: "west", label: "West side", keys: ["2"] },
    { id: "east", label: "East side", keys: ["3"] },
    { id: "floor", label: "Floor", keys: ["4"] },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createDay,
  step: stepDay,
  verdict,
  stars: (state, level) => {
    const par = dayOf(level).par;
    return state.peakCost <= par ? 3 : state.peakCost <= par + 2 ? 2 : 1;
  },
  hud: (state, level) => {
    const day = dayOf(level);
    const left = state.ice / PALACE.massKilograms;
    return {
      goal: { done: Math.round(DAY_HOURS * state.day), total: DAY_HOURS, label: "Hours of sun" },
      meter: { label: "Ice", value: left, text: `${Math.round(left * 100)} % (keep ${Math.round(day.keep * 100)} %)` },
    };
  },
  draw: drawPalace,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const heat = palaceHeat(level, state.placed, state.phase === "setup" ? 0.5 : state.day);
    const placed = SLOTS.map((slot) => `${slot}: ${state.placed[slot] ? DEFENCES[state.placed[slot]].name : "empty"}`).join(", ");
    return `${Math.round((state.ice / PALACE.massKilograms) * 100)} percent of the palace is left. Heat coming in: sunshine ${Math.round(heat.sun)} watts, air ${Math.round(heat.air)} watts, ground ${Math.round(heat.ground)} watts. Defences: ${placed}.`;
  },
  science: {
    idea: "Heat always flows from hot to cold, by radiation (sunshine), convection (moving air) and conduction (touching). Ice at 0 °C doesn't get warmer: every bit of heat that gets in melts some of it.",
    formula: "Melting: Q = m L, with L = 334 kJ per kg of ice.  Sunshine: P = absorbed share × sunshine × area.  Wind: P = h A ΔT, with h = 5.7 + 3.8 v.  Ground: P = k A ΔT / d.",
    explain: (state, level) => {
      const day = dayOf(level);
      const heat = palaceHeat(level, state.placed, 0.5);
      return [
        { label: "Ice melted", value: `${Math.round(PALACE.massKilograms - state.ice)} kg of ${PALACE.massKilograms} kg` },
        { label: "Melted by sunshine", value: `${Math.round(state.melted.sun)} kg` },
        { label: "Melted by the air", value: `${Math.round(state.melted.air)} kg` },
        { label: "Melted by the ground", value: `${Math.round(state.melted.ground)} kg` },
        { label: "Heat to melt it all", value: `${((PALACE.massKilograms * LATENT_HEAT_FUSION_WATER) / 1e6).toFixed(0)} MJ` },
        { label: "Heat in at noon now", value: `${Math.round(heat.total)} W (${heat.total > 0 ? `${((heat.total * 3600) / LATENT_HEAT_FUSION_WATER).toFixed(1)} kg an hour` : "no melting"})` },
        { label: "Coins spent", value: `${state.peakCost} (smart keepers use ${day.par})` },
      ];
    },
    assumptions: `A ${DAY_HOURS}-hour day passes in ${DAY_SECONDS} seconds. The palace is ${PALACE.massKilograms} kg of ice at 0 °C with ${PALACE.sunlitArea} m² in the sun, ${PALACE.airArea} m² in the air and ${PALACE.floorArea} m² on the ground. Sunshine follows a clear-sky arc; old ice absorbs 45 % of it. Wind heat uses h = 5.7 + 3.8 v. Fans' air takes over from the wind. The ice never cools below 0 °C, nothing refreezes, and heat lost to the night sky is left out.`,
  },
};
