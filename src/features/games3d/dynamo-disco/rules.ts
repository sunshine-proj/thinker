import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateApplianceResistance, calculateDynamoCurrent, calculateDynamoDecayRate, calculateDynamoVoltage, calculateGeneratorOutput, calculateParallelLoad, pedalStroke, stepDynamo, type DynamoSpecification } from "../../../physics/electromagnetism";

/**
 * Dynamo Disco (ROADMAP task 181). Pedal a bike dynamo to power a forest party. Spinning
 * faster makes more voltage (ε = k ω, Faraday's law). Every appliance switched on lowers the
 * total resistance, draws more current and brakes the wheel harder (torque k I), so a full
 * dance floor needs faster pedalling (src/physics/electromagnetism/dynamo.ts). Too much
 * voltage makes the lights flicker.
 *
 * Three power stations (task 284) took over the round-based Power Plant: choose the coil, the magnet and the speed of
 * an AC generator so that a town gets the power it asks for (Faraday's law, calculateGeneratorOutput).
 */

export const DYNAMO: DynamoSpecification = Object.freeze({ constant: 0.25, coilResistance: 0.5, inertia: 0.12, friction: 0.002 });
/** Angular momentum one pedal stroke adds, N·m·s. */
export const STROKE = 0.6;
/** Legs can't pedal faster than this many strokes a second. */
const MIN_STROKE_GAP = 0.15;
export const WORKING_MIN = 10.5;
export const WORKING_MAX = 14.5;

export const APPLIANCES = Object.freeze([
  { id: "lights", name: "Fairy lights", watts: 6, key: "1" },
  { id: "disco", name: "Disco ball", watts: 9, key: "2" },
  { id: "speakers", name: "Speakers", watts: 12, key: "3" },
  { id: "smoke", name: "Smoke machine", watts: 24, key: "4" },
] as const);
const RATED_VOLTS = 12;
export const resistanceOf = (index: number) => calculateApplianceResistance(RATED_VOLTS, (APPLIANCES[index] ?? APPLIANCES[0]).watts);

export interface Party {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Appliance indexes that must be working. */
  readonly needs: readonly number[];
  readonly seconds: number;
  readonly timeLimit: number;
}

export const PARTIES: readonly Party[] = Object.freeze([
  { id: "fairy-lights", title: "Fairy lights", goal: "Switch on the fairy lights and keep them glowing for 8 seconds.", needs: [0], seconds: 8, timeLimit: 40 },
  { id: "lets-dance", title: "Let's dance", goal: "Lights and music for 10 seconds.", needs: [0, 2], seconds: 10, timeLimit: 45 },
  { id: "disco-ball", title: "Disco ball", goal: "Lights, disco ball and music: 10 seconds.", needs: [0, 1, 2], seconds: 10, timeLimit: 50 },
  { id: "smoke", title: "Smoke!", goal: "The smoke machine is power-hungry. Keep it going for 8 seconds.", needs: [3], seconds: 8, timeLimit: 45 },
  { id: "full-party", title: "Full party", goal: "Everything at once for 10 seconds!", needs: [0, 1, 2, 3], seconds: 10, timeLimit: 60 },
  { id: "careful-now", title: "Careful now", goal: "Just the lights, for 15 seconds, and don't let them flicker.", needs: [0], seconds: 15, timeLimit: 50 },
  { id: "long-party", title: "Long party", goal: "Lights, disco ball and music for 20 seconds.", needs: [0, 1, 2], seconds: 20, timeLimit: 70 },
  { id: "big-finale", title: "Big finale", goal: "Everything for 15 seconds. The forest is watching!", needs: [0, 1, 2, 3], seconds: 15, timeLimit: 70 },
  { id: "quiet-disco", title: "Quiet disco", goal: "Only the disco ball, for 18 seconds. A light load is easy to over-pedal!", needs: [1], seconds: 18, timeLimit: 55 },
  { id: "smoke-show", title: "Smoke show", goal: "Fairy lights in the smoke for 18 seconds.", needs: [0, 3], seconds: 18, timeLimit: 70 },
]);

export interface Station {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly targetWatts: number;
  readonly minimumEfficiency: number | null;
  /** The coils on the rack, in turns; one entry when the coil is fixed. */
  readonly coils: readonly number[];
  readonly startCoil: number;
  /** What the dial sets; the other of speed and field is fixed. */
  readonly dial: { readonly kind: "rpm" | "field"; readonly low: number; readonly high: number; readonly step: number; readonly start: number };
  readonly fixed: number;
}

export const STATIONS: readonly Station[] = Object.freeze([
  { id: "small-town", title: "A small town", goal: "Deliver 500 W to the town: set the turbine speed. 200 turns, 0.8 T.", targetWatts: 500, minimumEfficiency: null, coils: [200], startCoil: 0, dial: { kind: "rpm", low: 20, high: 400, step: 5, start: 200 }, fixed: 0.8 },
  { id: "efficient-plant", title: "An efficient plant", goal: "Deliver 800 W and lose at most 10% in the coil. Choose the coil and the speed.", targetWatts: 800, minimumEfficiency: 0.9, coils: [50, 100, 150, 200, 300], startCoil: 2, dial: { kind: "rpm", low: 50, high: 300, step: 5, start: 150 }, fixed: 0.8 },
  { id: "grid", title: "Connect to the grid", goal: "At 3000 rpm for the 50 Hz grid, deliver 2000 W at 95% or better. Choose the coil and the magnet.", targetWatts: 2000, minimumEfficiency: 0.95, coils: [10, 20, 50, 80, 100], startCoil: 1, dial: { kind: "field", low: 0.1, high: 0.6, step: 0.01, start: 0.5 }, fixed: 3000 },
]);

export const COIL_AREA = 0.1;
export const LOAD_OHMS = 20;
export const COIL_OHMS_PER_TURN = 0.02;
export const POWER_TOLERANCE = 0.05;
export const STATION_TRIES = 3;
/** How long the turbine runs before the meter is read, s. */
export const RUN_SECONDS = 2;
export const DIAL = Object.freeze({ x: 120, top: 140, bottom: 430 });
export const coilSpot = (count: number, index: number) => ({ x: 560 + (index - (count - 1) / 2) * 105, y: 420 });

export const LEVEL_COUNT = PARTIES.length + STATIONS.length;
export const stationOf = (level: number): Station | null => STATIONS[level - PARTIES.length] ?? null;

export interface Plant {
  /** How many coils are on the rack. */
  readonly choices: number;
  readonly coil: number;
  readonly dial: number;
  /** Seconds the turbine has been running, or null while it is being set up. */
  readonly run: number | null;
  readonly tries: number;
  readonly dragging: boolean;
}

export function generate(station: Station, plant: Pick<Plant, "coil" | "dial">) {
  const rpm = station.dial.kind === "rpm" ? plant.dial : station.fixed;
  const fieldTesla = station.dial.kind === "field" ? plant.dial : station.fixed;
  return calculateGeneratorOutput({ turns: station.coils[plant.coil]!, fieldTesla, areaSquareMeters: COIL_AREA, revolutionsPerMinute: rpm, loadOhms: LOAD_OHMS, coilOhmsPerTurn: COIL_OHMS_PER_TURN });
}

export function judgePlant(station: Station, plant: Pick<Plant, "coil" | "dial">): { readonly won: boolean; readonly message: string } {
  const output = generate(station, plant);
  const powerOk = Math.abs(output.loadPowerWatts - station.targetWatts) / station.targetWatts <= POWER_TOLERANCE;
  const efficient = station.minimumEfficiency === null || output.efficiency >= station.minimumEfficiency;
  if (powerOk && efficient) return { won: true, message: `${output.loadPowerWatts.toFixed(0)} W delivered at ${output.frequencyHertz.toFixed(1)} Hz, ${(output.efficiency * 100).toFixed(0)}% efficient.` };
  const problems: string[] = [];
  if (!powerOk) problems.push(`The town gets ${output.loadPowerWatts.toFixed(0)} W: too ${output.loadPowerWatts < station.targetWatts ? "little" : "much"}.`);
  if (!efficient) problems.push(`Only ${(output.efficiency * 100).toFixed(0)}% reaches the town. Fewer turns waste less in the coil.`);
  return { won: false, message: problems.join(" ") };
}

export interface DiscoState {
  readonly plant: Plant | null;
  readonly spin: number;
  readonly wheel: number;
  readonly on: readonly boolean[];
  readonly party: number;
  readonly time: number;
  readonly sinceStroke: number;
  readonly overloads: number;
  readonly wasOver: boolean;
  readonly strokes: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const partyOf = (level: number): Party => PARTIES[Math.min(PARTIES.length - 1, Math.max(0, level))] as Party;

export const loadOf = (on: readonly boolean[]) => calculateParallelLoad(on.flatMap((isOn, index) => (isOn ? [resistanceOf(index)] : [])));
export const voltageOf = (state: Pick<DiscoState, "spin" | "on">) => calculateDynamoVoltage(DYNAMO, state.spin, loadOf(state.on));

export function createParty(level: number): DiscoState {
  const station = stationOf(level);
  return { plant: station && { choices: station.coils.length, coil: station.startCoil, dial: station.dial.start, run: null, tries: 0, dragging: false }, spin: 0, wheel: 0, on: APPLIANCES.map(() => false), party: 0, time: 0, sinceStroke: 1, overloads: 0, wasOver: false, strokes: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(state: DiscoState, effect: SoundEffect): DiscoState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

/** Stage positions of the appliances, for tapping. */
export const APPLIANCE_SPOTS = Object.freeze([
  { x: 520, y: 120 },
  { x: 700, y: 150 },
  { x: 840, y: 330 },
  { x: 640, y: 360 },
]);

function stepStation(state: DiscoState, plant: Plant, station: Station, input: ArcadeInput, dt: number): DiscoState {
  const finished = (p: Plant) => p.run !== null && p.run >= RUN_SECONDS;
  if (finished(plant) && (judgePlant(station, plant).won || plant.tries >= STATION_TRIES)) return state;
  // While the turbine turns, nothing can be changed.
  if (plant.run !== null && plant.run < RUN_SECONDS) {
    const run = Math.min(RUN_SECONDS, plant.run + dt);
    const events = run >= RUN_SECONDS ? addEvent(state, judgePlant(station, plant).won ? "star" : "lose") : state.events;
    return { ...state, plant: { ...plant, run }, wheel: state.wheel + dt * 8, time: state.time + dt, events };
  }
  const { dial } = station;
  const snap = (value: number) => Math.round(Math.min(dial.high, Math.max(dial.low, value)) / dial.step) * dial.step;
  let { coil, dial: value, dragging } = plant;
  const pointer = input.pointer;
  if (input.pressed.has("faster")) value = snap(value + dial.step);
  if (input.pressed.has("slower")) value = snap(value - dial.step);
  if (input.pressed.has("coil")) coil = (coil + 1) % station.coils.length;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    if (Math.abs(pointer.x - DIAL.x) < 70) dragging = true;
    const tapped = station.coils.findIndex((_, i) => Math.hypot(coilSpot(station.coils.length, i).x - pointer.x, coilSpot(station.coils.length, i).y - pointer.y) < 50);
    if (tapped >= 0) coil = tapped;
  }
  if (dragging && pointer) value = snap(dial.low + ((DIAL.bottom - pointer.y) / (DIAL.bottom - DIAL.top)) * (dial.high - dial.low));
  if (!pointer?.down) dragging = false;
  const changed = coil !== plant.coil || Math.abs(value - plant.dial) > 1e-9;
  if (input.pressed.has("run") && (plant.run === null || changed)) return { ...state, plant: { ...plant, coil, dial: value, dragging: false, run: 0, tries: plant.tries + 1 }, events: addEvent(state, "whoosh") };
  return { ...state, plant: { ...plant, coil, dial: value, dragging, run: changed ? null : plant.run }, time: state.time + dt, events: coil !== plant.coil ? addEvent(state, "tap") : state.events };
}

export function stepParty(state: DiscoState, input: ArcadeInput, dt: number, level: number): DiscoState {
  const station = stationOf(level);
  if (station && state.plant) return stepStation(state, state.plant, station, input, dt);
  const party = partyOf(level);
  let on = state.on;
  let events = state.events;
  const toggle = (index: number) => {
    on = on.map((value, i) => (i === index ? !value : value));
    events = addEvent({ ...state, events }, "pop");
  };
  APPLIANCES.forEach((appliance, index) => {
    if (input.pressed.has(appliance.id)) toggle(index);
  });
  if (input.pressed.has(POINTER_DOWN) && input.pointer) {
    const index = APPLIANCE_SPOTS.findIndex((spot) => Math.hypot(spot.x - input.pointer!.x, spot.y - input.pointer!.y) < 60);
    if (index >= 0) toggle(index);
  }

  let spin = state.spin;
  let sinceStroke = state.sinceStroke + dt;
  let strokes = state.strokes;
  const pedalTap = input.pressed.has("pedal") || (input.pressed.has(POINTER_DOWN) && input.pointer !== null && input.pointer.x < 400);
  if (pedalTap && sinceStroke >= MIN_STROKE_GAP) {
    spin = pedalStroke(DYNAMO, spin, STROKE);
    sinceStroke = 0;
    strokes += 1;
  }
  spin = stepDynamo(DYNAMO, spin, loadOf(on), dt);
  const voltage = calculateDynamoVoltage(DYNAMO, spin, loadOf(on));
  const over = voltage > WORKING_MAX && on.some(Boolean);
  const working = (index: number) => on[index] === true && voltage >= WORKING_MIN && voltage <= WORKING_MAX;
  const partying = party.needs.every(working);
  let next: DiscoState = {
    ...state,
    on,
    spin,
    wheel: state.wheel + spin * dt,
    sinceStroke,
    strokes,
    time: state.time + dt,
    party: state.party + (partying ? dt : 0),
    overloads: state.overloads + (over && !state.wasOver ? 1 : 0),
    wasOver: over,
    fx: stepParticles(state.fx, dt, -30, 0.6),
    events: over && !state.wasOver ? addEvent({ ...state, events }, "bounce") : events,
  };
  // Party effects: smoke puffs and music notes while they are working.
  const tick = Math.floor(next.time * 4) !== Math.floor(state.time * 4);
  if (tick && (working(3) || working(2))) {
    const emissions = next.emissions + 1;
    let fx = next.fx;
    if (working(3)) fx = emitParticles(fx, { x: 640, y: 380, count: 4, speed: 30, direction: -Math.PI / 2, spread: 1.2, life: 2.5, size: 16, colours: ["rgb(230 230 255 / 50%)"] }, createRandom(emissions * 7919));
    if (working(2)) fx = emitParticles(fx, { x: 840, y: 300, count: 1, speed: 50, direction: -Math.PI / 2, spread: 0.8, life: 1.6, size: 7, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 104729));
    next = { ...next, fx, emissions };
  }
  return next;
}

function verdict(state: DiscoState, level: number) {
  const station = stationOf(level);
  if (station && state.plant) {
    if (state.plant.run === null) return { status: "playing" as const, message: station.goal };
    if (state.plant.run < RUN_SECONDS) return { status: "playing" as const, message: "The turbine is running…" };
    const result = judgePlant(station, state.plant);
    if (result.won) return { status: "won" as const, message: result.message };
    return { status: state.plant.tries >= STATION_TRIES ? ("lost" as const) : ("playing" as const), message: result.message };
  }
  const party = partyOf(level);
  if (state.party >= party.seconds) {
    return { status: "won" as const, message: `What a party! ${state.strokes} pedal strokes${state.overloads === 0 ? " and not a single flicker" : ""}.` };
  }
  if (state.time >= party.timeLimit) {
    return { status: "lost" as const, message: "The party fizzled out. Switch on only what's needed, and pedal faster when more is plugged in." };
  }
  const voltage = voltageOf(state);
  const message = !party.needs.every((index) => state.on[index])
    ? `Switch on: ${party.needs.filter((index) => !state.on[index]).map((index) => APPLIANCES[index]?.name).join(", ")}.`
    : voltage > WORKING_MAX
      ? "Too much voltage: the lights flicker! Pedal a little slower."
      : voltage < WORKING_MIN
        ? "Not enough voltage. Pedal faster!"
        : "Party on! Keep the voltage in the green band.";
  return { status: "playing" as const, message };
}

export const dynamoDisco: ArcadeRules<DiscoState> = {
  id: "dynamo-disco",
  title: "Dynamo Disco",
  worldId: "electromagnetism",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap Pedal (or Space, or tap the bike) to pedal. Tap an appliance (or press 1 to 4) to switch it on or off. Keep the voltage between 10.5 V and 14.5 V.",
  levels: [...PARTIES, ...STATIONS].map(({ id, title, goal }) => ({ id, title, goal })),
  actions: [
    { id: "pedal", label: "Pedal!", keys: [" ", "Enter"], touchButton: true },
    ...APPLIANCES.map((appliance) => ({ id: appliance.id, label: appliance.name, keys: [appliance.key] })),
    { id: "slower", label: "▼ Dial", keys: ["ArrowDown", "s"], touchButton: true },
    { id: "faster", label: "▲ Dial", keys: ["ArrowUp", "w"], touchButton: true },
    { id: "coil", label: "Next coil", keys: ["ArrowRight", "d"], touchButton: true },
    { id: "run", label: "Run turbine", keys: ["r"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createParty,
  step: stepParty,
  verdict,
  stars: (state) => (state.plant ? (state.plant.tries <= 1 ? 3 : state.plant.tries === 2 ? 2 : 1) : state.overloads === 0 ? 3 : state.overloads <= 2 ? 2 : 1),
  hud: (state, level) => {
    const station = stationOf(level);
    if (station && state.plant) {
      const { dial } = station;
      return { lives: STATION_TRIES - state.plant.tries, maxLives: STATION_TRIES, meter: { label: dial.kind === "rpm" ? "Speed" : "Magnet", value: (state.plant.dial - dial.low) / (dial.high - dial.low), text: dial.kind === "rpm" ? `${Math.round(state.plant.dial)} rpm` : `${state.plant.dial.toFixed(2)} T` } };
    }
    const party = partyOf(level);
    const voltage = voltageOf(state);
    return {
      goal: { done: Math.floor(state.party), total: party.seconds, label: "Party seconds" },
      meter: { label: "Volts", value: voltage / 16, text: `${voltage.toFixed(1)} V${voltage > WORKING_MAX ? " too high" : voltage < WORKING_MIN ? " too low" : " ✓"}` },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const station = stationOf(level);
    if (station && state.plant) return `A generator with a ${station.coils[state.plant.coil]} turn coil; the dial is at ${state.plant.dial.toFixed(station.dial.kind === "rpm" ? 0 : 2)} ${station.dial.kind === "rpm" ? "revolutions per minute" : "tesla"}. The town wants ${station.targetWatts} watts. ${state.plant.run !== null && state.plant.run >= RUN_SECONDS ? judgePlant(station, state.plant).message : ""}`;
    const party = partyOf(level);
    const on = APPLIANCES.filter((_, index) => state.on[index]).map((appliance) => appliance.name);
    return `The dynamo makes ${voltageOf(state).toFixed(1)} volts. Switched on: ${on.length ? on.join(", ") : "nothing"}. Needed: ${party.needs.map((index) => APPLIANCES[index]?.name).join(", ")}. Party time ${state.party.toFixed(0)} of ${party.seconds} seconds.`;
  },
  science: {
    idea: "A dynamo turns a magnet near a coil of wire, and the changing magnetism pushes electric current round (induction). Faster spinning makes more voltage. Each appliance you switch on draws more current, and that current makes the dynamo harder to turn.",
    formula: "Voltage ε = k ω (faster spin, more volts).  Current I = ε / (R + r).  Appliances side by side: 1/R = 1/R₁ + 1/R₂ + …  Braking torque = k I.",
    explain: (state, level) => {
      const station = stationOf(level);
      if (station && state.plant) {
        const items = [{ label: "Coil", value: `${station.coils[state.plant.coil]} turns of 0.1 m², ${(station.coils[state.plant.coil]! * COIL_OHMS_PER_TURN).toFixed(1)} Ω` }, { label: "Town", value: `${LOAD_OHMS} Ω, wants ${station.targetWatts} W` }];
        if (state.plant.run !== null && state.plant.run >= RUN_SECONDS) {
          const output = generate(station, state.plant);
          items.push({ label: "Peak voltage N B A ω", value: `${output.peakEmfVolts.toFixed(0)} V` }, { label: "Power to the town", value: `${output.loadPowerWatts.toFixed(0)} W` }, { label: "Efficiency", value: `${(output.efficiency * 100).toFixed(1)} %` });
        }
        return items;
      }
      const load = loadOf(state.on);
      return [
        { label: "Wheel spin", value: `${Math.round((state.spin * 60) / (2 * Math.PI))} rpm` },
        { label: "Voltage", value: `${voltageOf(state).toFixed(1)} V` },
        { label: "Current", value: `${calculateDynamoCurrent(DYNAMO, state.spin, load).toFixed(2)} A` },
        { label: "Appliances' resistance", value: Number.isFinite(load) ? `${load.toFixed(1)} Ω` : "nothing connected" },
        { label: "Spin lost per second", value: `${(calculateDynamoDecayRate(DYNAMO, load) * 100).toFixed(0)} %` },
        { label: "Pedal strokes", value: `${state.strokes}` },
      ];
    },
    assumptions: "An ideal DC dynamo (k = 0.25 V per rad/s, coil 0.5 Ω) on a wheel and flywheel of 0.12 kg·m², with a little bearing friction. Every pedal stroke adds the same push (0.6 N·m·s), at most about 6 strokes a second. Appliances are simple resistors rated at 12 V, and they work between 10.5 V and 14.5 V. Power stations: a uniform field, a 0.1 m² coil of 0.02 Ω per turn, a 20 Ω resistive town, a steady sine-wave output (RMS = peak/√2), no coil inductance or mechanical losses.",
  },
};
