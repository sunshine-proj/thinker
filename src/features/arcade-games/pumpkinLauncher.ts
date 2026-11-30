import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { pumpkinArt, scarecrowArt } from "../../game-engine/arcade/art/sprites";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../physics/core";
import {
  advanceProjectile,
  calculateTrebuchetRelease,
  stepTrebuchet,
  type ProjectileState,
  type TrebuchetArm,
  type TrebuchetSpecification,
} from "../../physics/mechanics";

/**
 * Pumpkin Launcher (ROADMAP task 175). Build a trebuchet shot: pick the counterweight and set
 * the release pin, then fire. The falling counterweight swings the arm
 * (src/physics/mechanics/trebuchet.ts); at the pin the pumpkin leaves along the tangent and
 * flies as a projectile (no air resistance). Knock over the scarecrow forts.
 *
 * World units: metres, the trebuchet pivot at x = 0, ground at y = 0.
 */

const PX_PER_M = 20;
const ORIGIN_X = 150;
const GROUND_Y = 470;
const PUMPKIN_RADIUS = 0.35;
const START_ANGLE = (210 * Math.PI) / 180;
/** If the pin is never reached, the pumpkin slips out here (the end of the swing). */
const SLIP_ANGLE = (20 * Math.PI) / 180;
export const PIN_MIN = (60 * Math.PI) / 180;
export const PIN_MAX = (170 * Math.PI) / 180;
const PIN_SPEED = 0.9;
const SETTLE_SECONDS = 1.2;

export const TREBUCHET_BASE: Omit<TrebuchetSpecification, "counterweightMass"> = Object.freeze({
  pivotHeight: 3,
  shortArm: 1.5,
  longArm: 4.5,
  projectileMass: 8,
  armMass: 30,
});

export const toStage = (x: number, y: number) => ({ x: ORIGIN_X + x * PX_PER_M, y: GROUND_Y - y * PX_PER_M });
const toWorld = (px: number, py: number) => ({ x: (px - ORIGIN_X) / PX_PER_M, y: (GROUND_Y - py) / PX_PER_M });

interface Box {
  /** Centre x, m. */
  readonly x: number;
  readonly width: number;
  readonly height: number;
}

export interface Field {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly weights: readonly number[];
  readonly forts: readonly Box[];
  readonly walls: readonly Box[];
  readonly pumpkins: number;
}

export const FIELDS: readonly Field[] = Object.freeze([
  { id: "first-fling", title: "First fling", goal: "Knock over the scarecrow fort!", weights: [300], forts: [{ x: 20, width: 3, height: 2 }], walls: [], pumpkins: 3 },
  { id: "heavier-helps", title: "Heavier helps", goal: "A fort far away. Try a heavier counterweight.", weights: [200, 400], forts: [{ x: 23.5, width: 3, height: 2 }], walls: [], pumpkins: 3 },
  { id: "close-call", title: "Close call", goal: "This fort is close. Don't throw too far!", weights: [200, 400], forts: [{ x: 11, width: 3, height: 2 }], walls: [], pumpkins: 3 },
  { id: "over-the-wall", title: "Over the wall", goal: "Lob your pumpkin over the wall.", weights: [250, 400], forts: [{ x: 22, width: 3, height: 2 }], walls: [{ x: 14, width: 1, height: 5 }], pumpkins: 3 },
  { id: "two-forts", title: "Two forts", goal: "Knock over both forts.", weights: [200, 300, 400], forts: [{ x: 15, width: 3, height: 2 }, { x: 26, width: 3, height: 2 }], walls: [], pumpkins: 4 },
  { id: "far-field", title: "Far field", goal: "The farthest fort yet!", weights: [250, 350, 450, 550], forts: [{ x: 27.5, width: 3, height: 2 }], walls: [], pumpkins: 3 },
  { id: "tall-tower", title: "Tall tower", goal: "Hit the tall tower anywhere.", weights: [200, 300, 400], forts: [{ x: 22, width: 2, height: 6 }], walls: [], pumpkins: 3 },
  { id: "high-hedge", title: "High hedge", goal: "A very tall hedge. Throw high and steep!", weights: [300, 450], forts: [{ x: 17, width: 3, height: 2 }], walls: [{ x: 12, width: 1.5, height: 7 }], pumpkins: 4 },
  { id: "little-target", title: "Little target", goal: "A tiny fort. Aim carefully.", weights: [250, 350, 450], forts: [{ x: 24.5, width: 1.6, height: 1.6 }], walls: [], pumpkins: 4 },
  {
    id: "grand-siege",
    title: "Grand siege",
    goal: "Three forts and a wall. Show what you know!",
    weights: [200, 300, 400, 500],
    forts: [{ x: 13, width: 2.6, height: 2 }, { x: 19.5, width: 2.6, height: 2 }, { x: 26, width: 2.6, height: 2 }],
    walls: [{ x: 9, width: 1, height: 4 }],
    pumpkins: 5,
  },
]);

export interface PumpkinState {
  readonly phase: "ready" | "swinging" | "flying" | "settling";
  readonly weightIndex: number;
  /** Release pin: the arm angle at which the pumpkin is let go, rad. */
  readonly pin: number;
  readonly arm: TrebuchetArm;
  readonly pumpkin: ProjectileState | null;
  readonly spin: number;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly knocked: readonly boolean[];
  readonly thrown: number;
  readonly settle: number;
  readonly firstLanding: { readonly x: number; readonly y: number } | null;
  readonly last: { readonly message: string; readonly speed: number; readonly angleDegrees: number; readonly distance: number; readonly peak: number } | null;
  readonly launch: { readonly speed: number; readonly angleDegrees: number; readonly x: number } | null;
  readonly peak: number;
  readonly splats: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const fieldOf = (level: number): Field => FIELDS[Math.min(FIELDS.length - 1, Math.max(0, level))] as Field;
export const specFor = (field: Field, weightIndex: number): TrebuchetSpecification => ({ ...TREBUCHET_BASE, counterweightMass: field.weights[weightIndex] as number });

export function createField(level: number): PumpkinState {
  const field = fieldOf(level);
  return {
    phase: "ready",
    weightIndex: Math.floor((field.weights.length - 1) / 2),
    pin: (135 * Math.PI) / 180,
    arm: { angle: START_ANGLE, angularVelocity: 0 },
    pumpkin: null,
    spin: 0,
    trail: [],
    knocked: field.forts.map(() => false),
    thrown: 0,
    settle: 0,
    firstLanding: null,
    last: null,
    launch: null,
    peak: 0,
    splats: [],
    emissions: 0,
    events: [],
  };
}

const inside = (box: Box, x: number, y: number, pad: number) => Math.abs(x - box.x) <= box.width / 2 + pad && y <= box.height + pad && y >= -pad;

function addEvent(state: PumpkinState, effect: SoundEffect): PumpkinState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

/** Where a throw with this weight and pin would hit, with the game's own steps (for tests and hints). */
export function throwOutcome(level: number, weightIndex: number, pin: number, dt: number): { readonly x: number; readonly hitFort: number; readonly hitWall: boolean } {
  let state: PumpkinState = { ...createField(level), weightIndex, pin, phase: "swinging" };
  const input: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
  for (let i = 0; i < 20_000 && state.phase !== "settling"; i += 1) {
    state = stepField(state, input, dt, level);
  }
  const hitFort = state.knocked.findIndex(Boolean);
  return { x: state.firstLanding?.x ?? Number.NaN, hitFort, hitWall: state.last?.message.startsWith("Splat! The wall") ?? false };
}

export function stepField(state: PumpkinState, input: ArcadeInput, dt: number, level: number): PumpkinState {
  const field = fieldOf(level);
  let next: PumpkinState = { ...state, splats: stepParticles(state.splats, dt, 600, 0.5) };

  if (next.phase === "ready") {
    let { weightIndex, pin } = next;
    let events = next.events;
    if (input.pressed.has("heavier") && weightIndex < field.weights.length - 1) {
      weightIndex += 1;
      events = addEvent(next, "tap");
    }
    if (input.pressed.has("lighter") && weightIndex > 0) {
      weightIndex -= 1;
      events = addEvent(next, "tap");
    }
    const turn = (input.held.has("pin-up") ? 1 : 0) - (input.held.has("pin-down") ? 1 : 0);
    pin += turn * PIN_SPEED * dt;
    // Dragging near the trebuchet points the pin at the finger.
    if (input.pointer?.down) {
      const world = toWorld(input.pointer.x, input.pointer.y);
      const dx = world.x;
      const dy = world.y - TREBUCHET_BASE.pivotHeight;
      if (Math.hypot(dx, dy) < 9 && dy > -1) {
        pin = Math.atan2(dy, dx);
      }
    }
    pin = Math.min(PIN_MAX, Math.max(PIN_MIN, pin));
    next = { ...next, weightIndex, pin, events };
    const tapToFire = input.pressed.has(POINTER_DOWN) && input.pointer !== null && toWorld(input.pointer.x, input.pointer.y).x > 10;
    if ((input.pressed.has("fire") || tapToFire) && next.thrown < field.pumpkins) {
      return { ...next, phase: "swinging", arm: { angle: START_ANGLE, angularVelocity: 0 }, thrown: next.thrown + 1, trail: [], peak: 0, events: addEvent(next, "whoosh") };
    }
    return next;
  }

  if (next.phase === "swinging") {
    const spec = specFor(field, next.weightIndex);
    const arm = stepTrebuchet(spec, next.arm, dt);
    const crossing = arm.angle <= next.pin || arm.angle <= SLIP_ANGLE;
    if (!crossing) {
      return { ...next, arm };
    }
    const release = calculateTrebuchetRelease(spec, arm);
    const speed = Math.hypot(release.vx, release.vy);
    return {
      ...next,
      arm,
      phase: "flying",
      pumpkin: { x: release.x, y: release.y, vx: release.vx, vy: release.vy },
      launch: { speed, angleDegrees: (Math.atan2(release.vy, release.vx) * 180) / Math.PI, x: release.x },
      peak: release.y,
    };
  }

  if (next.phase === "flying" && next.pumpkin) {
    const pumpkin = advanceProjectile(next.pumpkin, dt, STANDARD_GRAVITY);
    const trail = [...next.trail, { x: pumpkin.x, y: pumpkin.y }].slice(-40);
    const peak = Math.max(next.peak, pumpkin.y);
    const fort = field.forts.findIndex((box, index) => !next.knocked[index] && inside(box, pumpkin.x, pumpkin.y, PUMPKIN_RADIUS));
    const wall = field.walls.findIndex((box) => inside(box, pumpkin.x, pumpkin.y, PUMPKIN_RADIUS));
    const landed = pumpkin.y <= PUMPKIN_RADIUS * 0.5 || pumpkin.x > 42;
    if (fort < 0 && wall < 0 && !landed) {
      return { ...next, pumpkin, trail, peak, spin: next.spin + dt * 8 };
    }
    const at = { x: pumpkin.x, y: Math.max(0, pumpkin.y) };
    const stage = toStage(at.x, at.y);
    const emissions = next.emissions + 1;
    const splats = emitParticles(next.splats, { x: stage.x, y: stage.y, count: 26, speed: 220, direction: -Math.PI / 2, spread: 2.6, life: 0.9, size: 5, colours: ["#ff8c2a", "#e8751a", "#ffd23f"] }, createRandom(emissions * 7919));
    const launch = next.launch;
    let message: string;
    if (fort >= 0) {
      message = "Bullseye! The scarecrow tumbles over.";
    } else if (wall >= 0) {
      message = "Splat! The wall was in the way. Throw higher.";
    } else {
      const nearest = field.forts.filter((_, index) => !next.knocked[index]).reduce<Box | null>((best, box) => (best === null || Math.abs(box.x - at.x) < Math.abs(best.x - at.x) ? box : best), null);
      message = nearest && at.x < nearest.x ? `Short by ${(nearest.x - nearest.width / 2 - at.x).toFixed(1)} m. More energy, or a better angle!` : nearest ? `Too far by ${(at.x - nearest.x - nearest.width / 2).toFixed(1)} m.` : "Splat!";
    }
    return {
      ...next,
      pumpkin: null,
      trail,
      phase: "settling",
      settle: SETTLE_SECONDS,
      knocked: next.knocked.map((done, index) => done || index === fort),
      firstLanding: next.firstLanding ?? at,
      last: { message, speed: launch?.speed ?? 0, angleDegrees: launch?.angleDegrees ?? 0, distance: at.x - (launch?.x ?? 0), peak },
      splats,
      emissions,
      events: addEvent(next, fort >= 0 ? "catch" : "splash"),
    };
  }

  if (next.phase === "settling") {
    const settle = next.settle - dt;
    return settle > 0 ? { ...next, settle } : { ...next, settle: 0, phase: "ready", arm: { angle: START_ANGLE, angularVelocity: 0 } };
  }
  return next;
}

function verdict(state: PumpkinState, level: number) {
  const field = fieldOf(level);
  const hits = state.knocked.filter(Boolean).length;
  if (hits === field.forts.length) {
    return { status: "won" as const, message: `All forts down with ${state.thrown} pumpkin${state.thrown === 1 ? "" : "s"}!` };
  }
  if (state.phase === "ready" && state.thrown >= field.pumpkins) {
    return { status: "lost" as const, message: `Out of pumpkins. ${state.last?.message ?? ""}`.trim() };
  }
  return { status: "playing" as const, message: state.last?.message ?? "Choose a counterweight, drag the release pin, then fire!" };
}

// ---------- drawing ----------

function drawField(context: CanvasRenderingContext2D, state: PumpkinState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const field = fieldOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: GROUND_Y, time: frame.time, reducedMotion: frame.reducedMotion });
  const ground = context.createLinearGradient(0, GROUND_Y, 0, STAGE_HEIGHT);
  ground.addColorStop(0, "#6cc27a");
  ground.addColorStop(1, "#3f9c4f");
  context.fillStyle = ground;
  context.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  // Distance marks every 5 m, so throws can be compared.
  context.fillStyle = "#1d2440";
  context.font = "700 12px 'DM Sans', sans-serif";
  context.textAlign = "center";
  for (let metres = 5; metres <= 35; metres += 5) {
    const mark = toStage(metres, 0);
    context.fillRect(mark.x - 1, GROUND_Y, 2, 8);
    context.fillText(`${metres} m`, mark.x, GROUND_Y + 22);
  }

  for (const wall of field.walls) {
    const left = toStage(wall.x - wall.width / 2, wall.height);
    context.fillStyle = "#2f7a3a";
    context.beginPath();
    context.roundRect(left.x, left.y, wall.width * PX_PER_M, wall.height * PX_PER_M, 8);
    context.fill();
    context.fillStyle = "#3f9c4f";
    for (let y = left.y + 8; y < GROUND_Y; y += 14) {
      context.beginPath();
      context.arc(left.x + (y % 2) * 6 + 6, y, 5, 0, 2 * Math.PI);
      context.fill();
    }
  }

  field.forts.forEach((fort, index) => {
    const left = toStage(fort.x - fort.width / 2, fort.height);
    const width = fort.width * PX_PER_M;
    const height = fort.height * PX_PER_M;
    context.fillStyle = state.knocked[index] ? "#8b6a3a" : "#c98a3c";
    context.fillRect(left.x, left.y, width, height);
    context.strokeStyle = "#7a4a1a";
    context.lineWidth = 3;
    context.strokeRect(left.x, left.y, width, height);
    for (let x = left.x + 10; x < left.x + width; x += 12) {
      context.beginPath();
      context.moveTo(x, left.y);
      context.lineTo(x, GROUND_Y);
      context.stroke();
    }
    const top = toStage(fort.x, fort.height);
    drawArt(context, scarecrowArt(), top.x + (state.knocked[index] ? 26 : 0), top.y - (state.knocked[index] ? 8 : 26), 54, { rotation: state.knocked[index] ? Math.PI / 2 : 0 });
  });

  // The trebuchet: frame, arm, counterweight and the release pin.
  const spec = specFor(field, state.weightIndex);
  const pivot = toStage(0, spec.pivotHeight);
  context.strokeStyle = "#7a4a1a";
  context.lineWidth = 8;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(pivot.x - 34, GROUND_Y);
  context.lineTo(pivot.x, pivot.y);
  context.lineTo(pivot.x + 34, GROUND_Y);
  context.stroke();
  const arm = state.phase === "swinging" || state.phase === "flying" || state.phase === "settling" ? state.arm : { angle: START_ANGLE, angularVelocity: 0 };
  const tip = toStage(spec.longArm * Math.cos(arm.angle), spec.pivotHeight + spec.longArm * Math.sin(arm.angle));
  const back = toStage(-spec.shortArm * Math.cos(arm.angle), spec.pivotHeight - spec.shortArm * Math.sin(arm.angle));
  context.strokeStyle = "#8b5a2b";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(back.x, back.y);
  context.lineTo(tip.x, tip.y);
  context.stroke();
  const size = 18 + (spec.counterweightMass / 600) * 26;
  context.fillStyle = "#4a5578";
  context.fillRect(back.x - size / 2, back.y, size, size);
  context.fillStyle = "#ffffff";
  context.font = "800 11px 'DM Sans', sans-serif";
  context.textAlign = "center";
  context.fillText(`${spec.counterweightMass} kg`, back.x, back.y + size / 2 + 4);
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(pivot.x, pivot.y, 6, 0, 2 * Math.PI);
  context.fill();

  if (state.phase === "ready") {
    context.setLineDash([3, 7]);
    context.strokeStyle = "rgb(29 36 64 / 55%)";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(pivot.x, pivot.y, spec.longArm * PX_PER_M, -PIN_MAX, -PIN_MIN);
    context.stroke();
    context.setLineDash([]);
    const flag = toStage(spec.longArm * Math.cos(state.pin), spec.pivotHeight + spec.longArm * Math.sin(state.pin));
    context.fillStyle = "#c2410c";
    context.beginPath();
    context.arc(flag.x, flag.y, 9, 0, 2 * Math.PI);
    context.fill();
    // The direction the pumpkin will leave in: along the tangent, at right angles to the arm.
    const launchAngle = state.pin - Math.PI / 2;
    context.strokeStyle = "#c2410c";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(flag.x, flag.y);
    context.lineTo(flag.x + 34 * Math.cos(launchAngle), flag.y - 34 * Math.sin(launchAngle));
    context.stroke();
    drawLabel(context, `Let go at ${Math.round((state.pin * 180) / Math.PI - 90)}° up`, flag.x + 40, flag.y - 24, "day", "left");
  }

  // Trail of the last throw.
  context.fillStyle = "rgb(29 36 64 / 35%)";
  state.trail.forEach((point, index) => {
    if (index % 3 !== 0) return;
    const p = toStage(point.x, point.y);
    context.beginPath();
    context.arc(p.x, p.y, 2.5, 0, 2 * Math.PI);
    context.fill();
  });
  if (state.pumpkin) {
    const p = toStage(state.pumpkin.x, state.pumpkin.y);
    drawArt(context, pumpkinArt(), p.x, p.y, PUMPKIN_RADIUS * 2 * PX_PER_M + 6, { rotation: frame.reducedMotion ? 0 : state.spin });
  } else if (state.phase === "ready" || state.phase === "swinging") {
    drawArt(context, pumpkinArt(), tip.x, tip.y, PUMPKIN_RADIUS * 2 * PX_PER_M + 6);
  }
  drawParticles(context, state.splats);
}

export const pumpkinLauncher: ArcadeGameDefinition<PumpkinState> = {
  id: "pumpkin-launcher",
  title: "Pumpkin Launcher",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Pick a counterweight with the Lighter and Heavier buttons, drag the red pin round the arc to choose where the pumpkin is let go, then tap the field or press Fire. Keys: Up and Down weight, Left and Right pin, Space fires.",
  levels: FIELDS.map((field) => ({ id: field.id, title: field.title, goal: field.goal })),
  actions: [
    { id: "lighter", label: "Lighter", keys: ["ArrowDown", "s"], touchButton: true },
    { id: "heavier", label: "Heavier", keys: ["ArrowUp", "w"], touchButton: true },
    { id: "pin-up", label: "Pin back", keys: ["ArrowLeft", "a"], hold: true },
    { id: "pin-down", label: "Pin forward", keys: ["ArrowRight", "d"], hold: true },
    { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Tap where you think your first pumpkin will land.",
    start: { x: 480, y: GROUND_Y },
    goodWithin: 50,
    answer: (state) => (state.firstLanding ? toStage(state.firstLanding.x, state.firstLanding.y) : toStage(20, 0)),
  },
  timing: { fixedTimeStepSeconds: 1 / 240, timeScale: 0.75 },
  create: createField,
  step: stepField,
  verdict,
  stars: (state, level, goodGuess) => {
    const misses = state.thrown - fieldOf(level).forts.length;
    return Math.min(3, (misses <= 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const field = fieldOf(level);
    return {
      goal: { done: state.knocked.filter(Boolean).length, total: field.forts.length, label: "Forts down" },
      lives: field.pumpkins - state.thrown,
      maxLives: field.pumpkins,
    };
  },
  draw: drawField,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const field = fieldOf(level);
    const forts = field.forts.map((fort, index) => `${state.knocked[index] ? "a knocked-over" : "a standing"} fort ${fort.x} m away`).join(", ");
    const walls = field.walls.map((wall) => `a ${wall.height} m tall wall at ${wall.x} m`).join(", ");
    return `Counterweight ${field.weights[state.weightIndex]} kg. The pin lets go at ${Math.round((state.pin * 180) / Math.PI - 90)} degrees up. There is ${forts}${walls ? ` and ${walls}` : ""}. ${field.pumpkins - state.thrown} pumpkins left.`;
  },
  science: {
    idea: "The falling counterweight loses height energy, and the swinging arm gains movement energy. The pumpkin flies off along the edge of the circle (the tangent), then falls like any thrown object.",
    formula: "Energy: M g (height lost) ≈ ½ I ω².  Launch speed v = b ω.  Flight: x = v t cos θ,  y = v t sin θ − ½ g t².",
    explain: (state, level) => {
      const field = fieldOf(level);
      const items = [{ label: "Counterweight", value: `${field.weights[state.weightIndex]} kg` }, { label: "Arm (long : short)", value: "4.5 m : 1.5 m" }];
      if (state.last) {
        items.push(
          { label: "Launch speed", value: `${state.last.speed.toFixed(1)} m/s` },
          { label: "Launch angle", value: `${state.last.angleDegrees.toFixed(0)}°` },
          { label: "Distance flown", value: `${state.last.distance.toFixed(1)} m` },
          { label: "Highest point", value: `${state.last.peak.toFixed(1)} m` },
        );
      }
      return items;
    },
    assumptions: "The arm is rigid and the counterweight is fixed to it (real trebuchets hang it on a hinge and use a sling, which throw further). There is no friction at the pivot and no air resistance on the pumpkin. The game runs at three-quarter speed so the swing is easy to watch. 1 m on the field is 20 px.",
  },
};
