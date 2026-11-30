import { drawBackdrop, drawLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom } from "../../game-engine/arcade/art/motion";
import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { Vector3 } from "../../physics/core";
import { advanceChargedParticleBoris, calculateParallelSpeed } from "../../physics/electromagnetism";

/**
 * Aurora Guardians (ROADMAP task 183). Solar-wind particles stream towards a planet. Without
 * a magnetic field they would rain on the cities. The Lorentz force F = q v × B makes a
 * charged particle circle round a field line while it slides along it, a helix
 * (advanceChargedParticleBoris and calculateParallelSpeed in
 * src/physics/electromagnetism/chargedParticle.ts). Turn the field lines so they lead to the
 * polar sky, and make the field strong enough that the spirals stay narrow: there the
 * particles light up the aurora.
 *
 * Simplification: close to a pole, the planet's field is nearly uniform over a short stretch,
 * so the game uses a uniform field you can turn and strengthen. Distances and charges are in
 * game units (q/m = 1 for protons) chosen so the spirals are big enough to see.
 */

const UNIT_PX = 40;
const SCENE = Object.freeze({ width: 24, height: 13.5 });
export const MAX_FIELD = 8;
const TURN_SPEED = 1;
const STRENGTH_SPEED = 3;
/** Particles that have not landed after this long fizzle out. */
const LIFETIME = 9;

export interface Zone {
  readonly from: number;
  readonly to: number;
}

export interface Storm {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly particles: number;
  /** Seconds between particles. */
  readonly interval: number;
  readonly speed: number;
  /** Where particles enter (x range at the top) and their direction (degrees below horizontal). */
  readonly entry: Zone;
  readonly dive: number;
  /** Sideways (into-the-screen) speed spread, as a fraction of the speed: it sets the spiral size. */
  readonly sideways: number;
  /** Share of electrons (charge −1, a sixth of the proton's mass in game units). */
  readonly electrons: number;
  readonly aurora: Zone;
  readonly cities: readonly Zone[];
  readonly satellites: readonly { readonly x: number; readonly y: number }[];
  readonly target: number;
  /** City or satellite hits allowed. */
  readonly allowedHits: number;
  /** Field energy budget: seconds at full strength. */
  readonly power: number;
}

export const STORMS: readonly Storm[] = Object.freeze([
  { id: "first-light", title: "First light", goal: "The storm is heading for the cities. Turn the field lines towards the polar sky (green).", particles: 14, interval: 0.6, speed: 4, entry: { from: 2, to: 4 }, dive: 40, sideways: 0.3, electrons: 0, aurora: { from: 6, to: 12 }, cities: [{ from: 15, to: 23 }], satellites: [], target: 9, allowedHits: 2, power: 20 },
  { id: "tight-spirals", title: "Tight spirals", goal: "A narrow polar sky and wide spirals. A stronger field keeps them tight.", particles: 14, interval: 0.6, speed: 4, entry: { from: 2, to: 4 }, dive: 40, sideways: 0.7, electrons: 0, aurora: { from: 7, to: 11 }, cities: [{ from: 13, to: 23 }], satellites: [], target: 9, allowedHits: 1, power: 20 },
  { id: "steep-storm", title: "Steep storm", goal: "These particles dive steeply at the city below. Lead them away!", particles: 16, interval: 0.5, speed: 4, entry: { from: 4, to: 7 }, dive: 70, sideways: 0.4, electrons: 0, aurora: { from: 16, to: 22 }, cities: [{ from: 6, to: 14 }], satellites: [], target: 10, allowedHits: 1, power: 18 },
  { id: "electrons-too", title: "Electrons too", goal: "Electrons spin the other way, in much smaller circles.", particles: 16, interval: 0.5, speed: 4, entry: { from: 2, to: 4 }, dive: 40, sideways: 0.6, electrons: 0.5, aurora: { from: 6, to: 12 }, cities: [{ from: 14, to: 23 }], satellites: [], target: 10, allowedHits: 1, power: 16 },
  { id: "satellite-alley", title: "Satellite alley", goal: "Guide the particles between the satellites.", particles: 16, interval: 0.5, speed: 4, entry: { from: 2, to: 4 }, dive: 40, sideways: 0.5, electrons: 0.3, aurora: { from: 6, to: 12 }, cities: [{ from: 14, to: 23 }], satellites: [{ x: 8.5, y: 9 }, { x: 3.5, y: 4 }], target: 10, allowedHits: 1, power: 18 },
  { id: "low-power", title: "Low power", goal: "Not much power today. Use just enough field.", particles: 14, interval: 0.6, speed: 4, entry: { from: 2, to: 4 }, dive: 40, sideways: 0.4, electrons: 0.3, aurora: { from: 6, to: 12 }, cities: [{ from: 14, to: 23 }], satellites: [], target: 9, allowedHits: 1, power: 4 },
  { id: "backwards", title: "Backwards", goal: "The polar sky is behind the storm this time!", particles: 14, interval: 0.6, speed: 4, entry: { from: 12, to: 14 }, dive: 70, sideways: 0.4, electrons: 0.3, aurora: { from: 2, to: 8 }, cities: [{ from: 14, to: 22 }], satellites: [], target: 9, allowedHits: 1, power: 18 },
  { id: "great-storm", title: "Great storm", goal: "The biggest storm of the year. Save the cities!", particles: 24, interval: 0.4, speed: 4.5, entry: { from: 2, to: 5 }, dive: 45, sideways: 0.6, electrons: 0.4, aurora: { from: 6, to: 11 }, cities: [{ from: 13, to: 21 }], satellites: [{ x: 9, y: 8 }], target: 15, allowedHits: 1, power: 14 },
]);

interface Particle3 {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly chargeToMass: number;
  readonly age: number;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
}

export interface AuroraState {
  /** Field direction (rad, anticlockwise from +x in the screen plane) and strength. */
  readonly angle: number;
  readonly strength: number;
  readonly powerUsed: number;
  readonly spawned: number;
  readonly clock: number;
  readonly flying: readonly Particle3[];
  readonly auroras: number;
  readonly hits: number;
  readonly glows: readonly { readonly x: number; readonly age: number; readonly electron: boolean }[];
  readonly flashes: readonly { readonly x: number; readonly y: number; readonly age: number }[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly message: string;
}

const stormOf = (level: number): Storm => STORMS[Math.min(STORMS.length - 1, Math.max(0, level))] as Storm;

/** The particles of a storm, the same every time the level is played (seeded). */
export function stormParticles(level: number): readonly { readonly x: number; readonly velocity: Vector3; readonly chargeToMass: number }[] {
  const storm = stormOf(level);
  const random = createRandom(1000 + level * 77);
  return Array.from({ length: storm.particles }, () => {
    const x = storm.entry.from + random() * (storm.entry.to - storm.entry.from);
    const dive = ((storm.dive + (random() - 0.5) * 10) * Math.PI) / 180;
    const sideways = (random() - 0.5) * 2 * storm.sideways * storm.speed;
    const inPlane = Math.sqrt(Math.max(0, storm.speed ** 2 - sideways ** 2));
    const electron = random() < storm.electrons;
    return {
      x,
      velocity: new Vector3(inPlane * Math.cos(dive), -inPlane * Math.sin(dive), sideways),
      chargeToMass: electron ? -6 : 1,
    };
  });
}

export const fieldVector = (angle: number, strength: number) => new Vector3(Math.cos(angle), Math.sin(angle), 0).scale(strength);

export function createStorm(_level: number): AuroraState {
  return { angle: -Math.PI / 2, strength: 0, powerUsed: 0, spawned: 0, clock: 0, flying: [], auroras: 0, hits: 0, glows: [], flashes: [], events: [], message: "Turn the field lines and make them stronger." };
}

function addEvent(state: AuroraState, effect: SoundEffect): AuroraState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

const inside = (zone: Zone, x: number) => x >= zone.from && x <= zone.to;

export function stepStorm(state: AuroraState, input: ArcadeInput, dt: number, level: number): AuroraState {
  const storm = stormOf(level);
  const turn = (input.held.has("turn-left") ? 1 : 0) - (input.held.has("turn-right") ? 1 : 0);
  let angle = state.angle + turn * TURN_SPEED * dt;
  // Dragging points the field lines along the drag, through the middle of the sky.
  if (input.pointer?.down) {
    const dx = input.pointer.x / UNIT_PX - SCENE.width / 2;
    const dy = (STAGE_HEIGHT - input.pointer.y) / UNIT_PX - SCENE.height / 2;
    if (Math.hypot(dx, dy) > 1) angle = Math.atan2(dy, dx);
  }
  const outOfPower = state.powerUsed >= storm.power;
  let strength = state.strength + ((input.held.has("stronger") ? 1 : 0) - (input.held.has("weaker") ? 1 : 0)) * STRENGTH_SPEED * dt;
  strength = outOfPower ? 0 : Math.min(MAX_FIELD, Math.max(0, strength));
  const powerUsed = Math.min(storm.power, state.powerUsed + (strength / MAX_FIELD) ** 2 * dt);
  const field = fieldVector(angle, strength);
  const clock = state.clock + dt;

  let flying = state.flying;
  let spawned = state.spawned;
  const plan = stormParticles(level);
  while (spawned < plan.length && clock >= spawned * storm.interval + 1) {
    const particle = plan[spawned]!;
    flying = [...flying, { position: new Vector3(particle.x, SCENE.height - 0.2, 0), velocity: particle.velocity, chargeToMass: particle.chargeToMass, age: 0, trail: [] }];
    spawned += 1;
  }

  let { auroras, hits, events } = state;
  let glows = state.glows.map((glow) => ({ ...glow, age: glow.age + dt })).filter((glow) => glow.age < 6);
  let flashes = state.flashes.map((flash) => ({ ...flash, age: flash.age + dt })).filter((flash) => flash.age < 0.8);
  let message = state.message;
  const survivors: Particle3[] = [];
  for (const particle of flying) {
    const moved = advanceChargedParticleBoris(
      { position: particle.position, velocity: particle.velocity },
      { chargeCoulombs: particle.chargeToMass, massKilograms: 1, electric: new Vector3(0, 0, 0), magnetic: field, timeStepSeconds: dt },
    );
    const { x, y } = moved.position;
    const satellite = storm.satellites.find((s) => Math.hypot(s.x - x, s.y - y) < 0.6);
    if (satellite) {
      hits += 1;
      flashes = [...flashes, { x, y, age: 0 }];
      events = addEvent({ ...state, events }, "bounce");
      message = "A satellite was zapped!";
      continue;
    }
    if (y <= 0) {
      if (inside(storm.aurora, x)) {
        auroras += 1;
        glows = [...glows, { x, age: 0, electron: particle.chargeToMass < 0 }];
        events = addEvent({ ...state, events }, "star");
        message = "Aurora!";
      } else if (storm.cities.some((city) => inside(city, x))) {
        hits += 1;
        flashes = [...flashes, { x, y: 0, age: 0 }];
        events = addEvent({ ...state, events }, "bounce");
        message = "A city got zapped! Turn the field lines away from it.";
      }
      continue;
    }
    if (x < -2 || x > SCENE.width + 2 || y > SCENE.height + 2 || particle.age + dt > LIFETIME) continue;
    const trail = [...particle.trail, { x, y }].slice(-40);
    survivors.push({ ...particle, position: moved.position, velocity: moved.velocity, age: particle.age + dt, trail });
  }
  return { angle, strength, powerUsed, spawned, clock, flying: survivors, auroras, hits, glows, flashes, events, message: outOfPower && !state.message.startsWith("Out of power") ? "Out of power! The field has switched off." : message };
}

function verdict(state: AuroraState, level: number) {
  const storm = stormOf(level);
  if (state.hits > storm.allowedHits) {
    return { status: "lost" as const, message: `${state.hits} hits on cities and satellites. Turn the field lines so they lead to the polar sky.` };
  }
  const over = state.spawned >= storm.particles && state.flying.length === 0;
  if (over) {
    return state.auroras >= storm.target
      ? { status: "won" as const, message: `${state.auroras} aurora flashes and ${state.hits === 0 ? "no" : state.hits} hits. The cities are safe!` }
      : { status: "lost" as const, message: `Only ${state.auroras} of ${storm.target} aurora flashes. Make the spirals narrower with a stronger field.` };
  }
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

const toStage = (x: number, y: number) => ({ x: x * UNIT_PX, y: STAGE_HEIGHT - y * UNIT_PX });

function drawStorm(context: CanvasRenderingContext2D, state: AuroraState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const storm = stormOf(level);
  // The night sky above the planet's pole (the planet is the ground at the bottom).
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT - 14, time: frame.time, reducedMotion: frame.reducedMotion });

  // Aurora curtains where particles landed.
  for (const glow of state.glows) {
    const base = toStage(glow.x, 0);
    const fade = Math.max(0, 1 - glow.age / 6);
    const gradient = context.createLinearGradient(0, base.y - 220, 0, base.y);
    gradient.addColorStop(0, "rgb(62 214 165 / 0%)");
    gradient.addColorStop(0.6, glow.electron ? `rgb(123 92 255 / ${Math.round(40 * fade)}%)` : `rgb(62 214 165 / ${Math.round(45 * fade)}%)`);
    gradient.addColorStop(1, `rgb(62 214 165 / ${Math.round(70 * fade)}%)`);
    context.fillStyle = gradient;
    const sway = frame.reducedMotion ? 0 : Math.sin(frame.time * 1.3 + glow.x) * 8;
    context.beginPath();
    context.moveTo(base.x - 14, base.y);
    context.quadraticCurveTo(base.x - 20 + sway, base.y - 120, base.x - 6 + sway, base.y - 220);
    context.lineTo(base.x + 10 + sway, base.y - 220);
    context.quadraticCurveTo(base.x + 22 + sway, base.y - 120, base.x + 14, base.y);
    context.fill();
  }

  // Field lines: parallel lines across the sky, brighter for a stronger field.
  if (state.strength > 0.05) {
    const ux = Math.cos(state.angle);
    const uy = Math.sin(state.angle);
    context.strokeStyle = `rgb(127 208 255 / ${Math.round(15 + 45 * (state.strength / MAX_FIELD))}%)`;
    context.lineWidth = 1.5;
    for (let offset = -30; offset <= 30; offset += 1.8) {
      const cx = SCENE.width / 2 - uy * offset;
      const cy = SCENE.height / 2 + ux * offset;
      const a = toStage(cx - ux * 40, cy - uy * 40);
      const b = toStage(cx + ux * 40, cy + uy * 40);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    // One arrow in the middle shows the direction.
    const mid = toStage(SCENE.width / 2, SCENE.height / 2);
    context.strokeStyle = "#7fd0ff";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(mid.x - ux * 30, mid.y + uy * 30);
    context.lineTo(mid.x + ux * 30, mid.y - uy * 30);
    context.lineTo(mid.x + ux * 18 - uy * 8, mid.y - uy * 18 - ux * 8);
    context.moveTo(mid.x + ux * 30, mid.y - uy * 30);
    context.lineTo(mid.x + ux * 18 + uy * 8, mid.y - uy * 18 + ux * 8);
    context.stroke();
  }

  // The planet's surface: polar sky zone, cities and sea.
  const ground = toStage(0, 0).y;
  context.fillStyle = "#1f3a6a";
  context.fillRect(0, ground - 14, STAGE_WIDTH, 14);
  const zoneBar = (zone: Zone, colour: string) => {
    context.fillStyle = colour;
    context.fillRect(zone.from * UNIT_PX, ground - 14, (zone.to - zone.from) * UNIT_PX, 14);
  };
  zoneBar(storm.aurora, "#3ed6a5");
  for (const city of storm.cities) {
    zoneBar(city, "#5a6080");
    for (let x = city.from + 0.3; x < city.to - 0.3; x += 0.8) {
      const height = 14 + ((x * 37) % 22);
      context.fillStyle = "#2a2b66";
      context.fillRect(x * UNIT_PX, ground - 14 - height, 22, height);
      context.fillStyle = "#fff2b3";
      context.fillRect(x * UNIT_PX + 5, ground - 10 - height, 4, 4);
      context.fillRect(x * UNIT_PX + 13, ground - 4 - height, 4, 4);
    }
  }
  drawLabel(context, "Polar sky", ((storm.aurora.from + storm.aurora.to) / 2) * UNIT_PX, ground - 30, "space");

  for (const satellite of storm.satellites) {
    const at = toStage(satellite.x, satellite.y);
    context.fillStyle = "#c9d1e0";
    context.fillRect(at.x - 8, at.y - 8, 16, 16);
    context.fillStyle = "#3f7fd1";
    context.fillRect(at.x - 30, at.y - 5, 18, 10);
    context.fillRect(at.x + 12, at.y - 5, 18, 10);
  }

  // Particles with their spiral trails (the trail is the helix seen from the side).
  for (const particle of state.flying) {
    const electron = particle.chargeToMass < 0;
    context.strokeStyle = electron ? "rgb(127 208 255 / 60%)" : "rgb(255 107 90 / 60%)";
    context.lineWidth = 2;
    context.beginPath();
    particle.trail.forEach((point, index) => {
      const p = toStage(point.x, point.y);
      if (index === 0) context.moveTo(p.x, p.y);
      else context.lineTo(p.x, p.y);
    });
    context.stroke();
    const p = toStage(particle.position.x, particle.position.y);
    context.fillStyle = electron ? "#7fd0ff" : "#ff6b5a";
    context.beginPath();
    context.arc(p.x, p.y, electron ? 3 : 5, 0, 2 * Math.PI);
    context.fill();
  }
  for (const flash of state.flashes) {
    const p = toStage(flash.x, flash.y);
    context.fillStyle = `rgb(255 107 90 / ${Math.round(60 * (1 - flash.age / 0.8))}%)`;
    context.beginPath();
    context.arc(p.x, p.y, 10 + flash.age * 40, 0, 2 * Math.PI);
    context.fill();
  }
  // The sun's storm comes from the top.
  drawLabel(context, "Solar wind ↘", ((storm.entry.from + storm.entry.to) / 2) * UNIT_PX, 84, "space");
}

export const auroraGuardians: ArcadeGameDefinition<AuroraState> = {
  id: "aurora-guardians",
  title: "Aurora Guardians",
  worldId: "electromagnetism",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag on the sky to turn the magnetic field lines (or hold Left and Right). Hold Stronger and Weaker to change the field. Charged particles spiral along the lines: lead them to the green polar sky, away from the cities.",
  levels: STORMS.map((storm) => ({ id: storm.id, title: storm.title, goal: storm.goal })),
  actions: [
    { id: "weaker", label: "Weaker", keys: ["ArrowDown", "s"], hold: true, touchButton: true },
    { id: "stronger", label: "Stronger", keys: ["ArrowUp", "w"], hold: true, touchButton: true },
    { id: "turn-left", label: "Turn left", keys: ["ArrowLeft", "a"], hold: true },
    { id: "turn-right", label: "Turn right", keys: ["ArrowRight", "d"], hold: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createStorm,
  step: stepStorm,
  verdict,
  stars: (state, level) => {
    const storm = stormOf(level);
    if (state.hits > 0) return 1;
    return state.powerUsed <= 0.7 * storm.power ? 3 : 2;
  },
  hud: (state, level) => {
    const storm = stormOf(level);
    return {
      goal: { done: state.auroras, total: storm.target, label: "Auroras" },
      lives: Math.max(0, storm.allowedHits + 1 - state.hits),
      maxLives: storm.allowedHits + 1,
      meter: { label: "Power", value: 1 - state.powerUsed / storm.power, text: `${Math.round((1 - state.powerUsed / storm.power) * 100)}%` },
    };
  },
  draw: drawStorm,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const storm = stormOf(level);
    const degrees = Math.round((((state.angle * 180) / Math.PI) % 360 + 360) % 360);
    return `The field lines point at ${degrees} degrees with strength ${state.strength.toFixed(1)} of ${MAX_FIELD}. ${state.flying.length} particles are in the sky; ${storm.particles - state.spawned} still to come. The polar sky is from ${storm.aurora.from} to ${storm.aurora.to}; cities at ${storm.cities.map((c) => `${c.from} to ${c.to}`).join(" and ")}. ${state.auroras} auroras, ${state.hits} hits.`;
  },
  science: {
    idea: "A magnetic field pushes a moving charged particle sideways, at right angles to both its motion and the field. So the particle circles round the field line while it slides along it, a spiral. Near a planet's poles, those spirals guide particles from the Sun into the sky, where they make the air glow: the aurora.",
    formula: "Lorentz force F = q v × B.  Spiral radius r = m v⊥ / (|q| B): a stronger field makes tighter spirals.  Speed along the line v∥ = v · B̂ never changes.",
    explain: (state, level) => {
      const storm = stormOf(level);
      const field = fieldVector(state.angle, Math.max(state.strength, 1e-9));
      const sample = stormParticles(level)[0]!;
      const along = calculateParallelSpeed(sample.velocity, field);
      const across = Math.sqrt(Math.max(0, storm.speed ** 2 - along ** 2));
      return [
        { label: "Field strength", value: `${state.strength.toFixed(1)} of ${MAX_FIELD}` },
        { label: "Proton spiral radius", value: state.strength > 0.05 ? `${(across / state.strength).toFixed(2)} units` : "no field: straight line" },
        { label: "Electron spiral radius", value: state.strength > 0.05 ? `${(across / (6 * state.strength)).toFixed(2)} units` : "no field: straight line" },
        { label: "Speed along the line", value: `${Math.abs(along).toFixed(1)} of ${storm.speed} units/s` },
        { label: "Power used", value: `${Math.round((state.powerUsed / storm.power) * 100)}%` },
      ];
    },
    assumptions: "Close to a pole, a planet's field is nearly the same everywhere over a short stretch, so the game uses a uniform field that you can turn. (In space, a planet's field mostly turns the solar wind away; the particles that make real aurorae are fed in from the far side of the planet's field, which this game leaves out.) Distances, charges and speeds are in game units sized so the spirals can be seen; electrons have the opposite charge and a sixth of the proton's mass here (really 1/1836). The motion follows the Lorentz force exactly. Power used grows with the field strength squared.",
  },
};
