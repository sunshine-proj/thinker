import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateApplianceResistance,
  calculateDynamoCurrent,
  calculateDynamoDecayRate,
  calculateDynamoVoltage,
  calculateParallelLoad,
  pedalStroke,
  stepDynamo,
  type DynamoSpecification,
} from "../../physics/electromagnetism";

/**
 * Dynamo Disco (ROADMAP task 181). Pedal a bike dynamo to power a forest party. Spinning
 * faster makes more voltage (ε = k ω, Faraday's law). Every appliance switched on lowers the
 * total resistance, draws more current and brakes the wheel harder (torque k I), so a full
 * dance floor needs faster pedalling (src/physics/electromagnetism/dynamo.ts). Too much
 * voltage makes the lights flicker.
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
]);

export interface DiscoState {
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

export function createParty(_level: number): DiscoState {
  return { spin: 0, wheel: 0, on: APPLIANCES.map(() => false), party: 0, time: 0, sinceStroke: 1, overloads: 0, wasOver: false, strokes: 0, fx: [], emissions: 0, events: [] };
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

export function stepParty(state: DiscoState, input: ArcadeInput, dt: number, level: number): DiscoState {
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

// ---------- drawing ----------

function drawParty(context: CanvasRenderingContext2D, state: DiscoState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const party = partyOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 430, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#151638";
  context.fillRect(0, 430, STAGE_WIDTH, STAGE_HEIGHT - 430);
  for (const [x, h] of [[40, 220], [130, 260], [900, 240], [960, 200]] as const) {
    context.fillStyle = "#1f3a2a";
    context.beginPath();
    context.moveTo(x - 50, 430);
    context.lineTo(x, 430 - h);
    context.lineTo(x + 50, 430);
    context.fill();
  }
  const voltage = voltageOf(state);
  const working = (index: number) => state.on[index] === true && voltage >= WORKING_MIN && voltage <= WORKING_MAX;
  const glow = (index: number) => (state.on[index] ? Math.min(1.3, (voltage / 12) ** 2) : 0);
  const flicker = voltage > WORKING_MAX && !frame.reducedMotion ? 0.5 + 0.5 * Math.sin(frame.time * 60) : 1;

  // Fairy lights strung between the trees.
  context.strokeStyle = "#4a5578";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(120, 90);
  context.quadraticCurveTo(480, 170, 880, 90);
  context.stroke();
  for (let i = 0; i < 18; i += 1) {
    const t = i / 17;
    const x = 120 + 760 * t;
    const y = 90 + 160 * t * (1 - t) * 1.0;
    const brightness = glow(0) * flicker;
    context.fillStyle = brightness > 0.05 ? ["#ffd23f", "#ff8fb1", "#3ed6a5", "#7fd0ff"][i % 4] as string : "#3b3f66";
    context.globalAlpha = 0.35 + 0.65 * Math.min(1, brightness);
    context.beginPath();
    context.arc(x, y + 8, 7, 0, 2 * Math.PI);
    context.fill();
    context.globalAlpha = 1;
  }
  // Disco ball.
  context.strokeStyle = "#8fa3c8";
  context.beginPath();
  context.moveTo(700, 0);
  context.lineTo(700, 120);
  context.stroke();
  context.fillStyle = working(1) ? "#e9f3ff" : "#8fa3c8";
  context.beginPath();
  context.arc(700, 150, 30, 0, 2 * Math.PI);
  context.fill();
  if (glow(1) > 0.3) {
    for (let i = 0; i < 14; i += 1) {
      const angle = i * 0.9 + (frame.reducedMotion ? 0 : state.wheel * 0.02);
      context.fillStyle = `rgb(255 255 255 / ${Math.round(40 * Math.min(1, glow(1)) * flicker)}%)`;
      context.beginPath();
      context.arc(700 + Math.cos(angle) * (90 + i * 18), 300 + Math.sin(angle) * 60, 6, 0, 2 * Math.PI);
      context.fill();
    }
  }
  // Speakers and smoke machine.
  const pulse = working(2) && !frame.reducedMotion ? 1 + 0.06 * Math.sin(frame.time * 14) : 1;
  context.fillStyle = "#1d2440";
  context.fillRect(810, 280, 64, 110);
  context.fillStyle = state.on[2] ? "#7b5cff" : "#3b3f66";
  context.beginPath();
  context.arc(842, 315, 18 * pulse, 0, 2 * Math.PI);
  context.arc(842, 362, 22 * pulse, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = state.on[3] ? "#5ab4ff" : "#3b3f66";
  context.fillRect(600, 370, 80, 44);
  context.fillStyle = "#1d2440";
  context.fillRect(670, 380, 24, 14);
  drawParticles(context, state.fx);

  // Switch labels by each appliance.
  APPLIANCES.forEach((appliance, index) => {
    const spot = APPLIANCE_SPOTS[index] as { x: number; y: number };
    const needed = party.needs.includes(index);
    drawLabel(context, `${appliance.key} · ${appliance.name}: ${state.on[index] ? (working(index) ? "ON ✓" : "ON") : "off"}${needed ? " ★" : ""}`, spot.x, spot.y + (index === 0 ? -50 : 60), "night");
  });

  // Pip on the bike, with a dynamo on the back wheel.
  const back = { x: 170, y: 390 };
  const front = { x: 300, y: 390 };
  for (const wheel of [back, front]) {
    context.strokeStyle = "#e9f3ff";
    context.lineWidth = 4;
    context.beginPath();
    context.arc(wheel.x, wheel.y, 38, 0, 2 * Math.PI);
    context.stroke();
    context.lineWidth = 2;
    for (let s = 0; s < 6; s += 1) {
      const angle = (frame.reducedMotion ? 0 : state.wheel) + (s * Math.PI) / 3;
      context.beginPath();
      context.moveTo(wheel.x, wheel.y);
      context.lineTo(wheel.x + 36 * Math.cos(angle), wheel.y + 36 * Math.sin(angle));
      context.stroke();
    }
  }
  context.strokeStyle = "#ff6b5a";
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(back.x, back.y);
  context.lineTo(235, 340);
  context.lineTo(front.x, front.y);
  context.moveTo(235, 340);
  context.lineTo(220, 390);
  context.lineTo(back.x, back.y);
  context.stroke();
  context.fillStyle = "#ffd23f";
  context.fillRect(back.x + 20, back.y - 52, 22, 16);
  context.strokeStyle = "#ffd23f";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(back.x + 42, back.y - 44);
  context.quadraticCurveTo(420, 200, 600, 392);
  context.stroke();
  const bob = state.sinceStroke < 0.2 && !frame.reducedMotion ? -4 : 0;
  drawArt(context, characterPicture("pip", voltage > WORKING_MAX ? "surprised" : working(0) || working(3) ? "happy" : "idle"), 235, 290 + bob, 100);
  drawLabel(context, `${voltage.toFixed(1)} V · ${calculateDynamoCurrent(DYNAMO, state.spin, loadOf(state.on)).toFixed(2)} A`, 235, 460, "night");
}

export const dynamoDisco: ArcadeGameDefinition<DiscoState> = {
  id: "dynamo-disco",
  title: "Dynamo Disco",
  worldId: "electromagnetism",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap Pedal (or Space, or tap the bike) to pedal. Tap an appliance (or press 1 to 4) to switch it on or off. Keep the voltage between 10.5 V and 14.5 V.",
  levels: PARTIES.map((party) => ({ id: party.id, title: party.title, goal: party.goal })),
  actions: [
    { id: "pedal", label: "Pedal!", keys: [" ", "Enter"], touchButton: true },
    ...APPLIANCES.map((appliance) => ({ id: appliance.id, label: appliance.name, keys: [appliance.key] })),
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createParty,
  step: stepParty,
  verdict,
  stars: (state) => (state.overloads === 0 ? 3 : state.overloads <= 2 ? 2 : 1),
  hud: (state, level) => {
    const party = partyOf(level);
    const voltage = voltageOf(state);
    return {
      goal: { done: Math.floor(state.party), total: party.seconds, label: "Party seconds" },
      meter: { label: "Volts", value: voltage / 16, text: `${voltage.toFixed(1)} V${voltage > WORKING_MAX ? " too high" : voltage < WORKING_MIN ? " too low" : " ✓"}` },
    };
  },
  draw: drawParty,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const party = partyOf(level);
    const on = APPLIANCES.filter((_, index) => state.on[index]).map((appliance) => appliance.name);
    return `The dynamo makes ${voltageOf(state).toFixed(1)} volts. Switched on: ${on.length ? on.join(", ") : "nothing"}. Needed: ${party.needs.map((index) => APPLIANCES[index]?.name).join(", ")}. Party time ${state.party.toFixed(0)} of ${party.seconds} seconds.`;
  },
  science: {
    idea: "A dynamo turns a magnet near a coil of wire, and the changing magnetism pushes electric current round (induction). Faster spinning makes more voltage. Each appliance you switch on draws more current, and that current makes the dynamo harder to turn.",
    formula: "Voltage ε = k ω (faster spin, more volts).  Current I = ε / (R + r).  Appliances side by side: 1/R = 1/R₁ + 1/R₂ + …  Braking torque = k I.",
    explain: (state) => {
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
    assumptions: "An ideal DC dynamo (k = 0.25 V per rad/s, coil 0.5 Ω) on a wheel and flywheel of 0.12 kg·m², with a little bearing friction. Every pedal stroke adds the same push (0.6 N·m·s), at most about 6 strokes a second. Appliances are simple resistors rated at 12 V, and they work between 10.5 V and 14.5 V.",
  },
};
