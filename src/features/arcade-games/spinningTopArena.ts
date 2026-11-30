import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { topArt } from "../../game-engine/arcade/art/sprites";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateCordAngularAcceleration,
  calculateSleepingSpin,
  calculateSpinFromCord,
  calculateSpinInertia,
  calculateStandingTime,
  spinDown,
  topMass,
  type TopDesign,
} from "../../physics/mechanics";

/**
 * Spinning Top Arena (ROADMAP task 176). Design a top (rim weight and size), pull the cord,
 * and out-spin Pip's challenger. The cord's work becomes spin, ½ I ω² = F L; tip friction and
 * air drag slow the top down; it falls once its spin drops below the stability limit
 * (src/physics/mechanics/spinningTop.ts). Time in the arena runs 6× faster than real life.
 */

export const RIMS = Object.freeze([
  { name: "Light", mass: 0.02, colour: "#7fd0ff" },
  { name: "Medium", mass: 0.04, colour: "#ff9a1f" },
  { name: "Heavy", mass: 0.07, colour: "#e2463b" },
] as const);

export const SIZES = Object.freeze([
  { name: "Small", radius: 0.02 },
  { name: "Medium", radius: 0.03 },
  { name: "Wide", radius: 0.042 },
] as const);

/** Length of the cord wound on the axle, m. */
export const CORD_LENGTH = 0.5;
const TIME_SCALE = 6;

export function designTop(rim: number, size: number): TopDesign {
  return {
    rimMass: (RIMS[rim] ?? RIMS[1]).mass,
    rimRadius: (SIZES[size] ?? SIZES[1]).radius,
    hubMass: 0.01,
    hubRadius: 0.008,
    axleRadius: 0.004,
    tipRadius: 0.0005,
    centreHeight: 0.015,
  };
}

export interface Bout {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly surface: { readonly name: string; readonly friction: number; readonly colour: string };
  /** How hard you pull the cord, N. */
  readonly force: number;
  readonly rival: { readonly name: string; readonly rim: number; readonly size: number; readonly force: number };
}

const WOOD = { name: "wooden table", friction: 0.3, colour: "#b07a45" };
const ICE = { name: "ice rink", friction: 0.08, colour: "#cfefff" };
const CARPET = { name: "fluffy carpet", friction: 0.9, colour: "#9b6ad8" };
const STEEL = { name: "steel tray", friction: 0.18, colour: "#9aa3b5" };

export const BOUTS: readonly Bout[] = Object.freeze([
  { id: "first-spin", title: "First spin", goal: "Pull the cord all the way and outspin Wobbly Will.", surface: WOOD, force: 3, rival: { name: "Wobbly Will", rim: 0, size: 0, force: 1.5 } },
  { id: "pick-a-rim", title: "Pick a rim", goal: "Try different rims. Which one spins longest?", surface: WOOD, force: 3, rival: { name: "Steady Sue", rim: 1, size: 1, force: 3 } },
  { id: "on-ice", title: "On ice", goal: "Less friction on ice! Win the slippery duel.", surface: ICE, force: 3, rival: { name: "Glide", rim: 2, size: 1, force: 2.5 } },
  { id: "carpet-trouble", title: "Carpet trouble", goal: "Carpet drags hard on the tip. Find a design that lasts.", surface: CARPET, force: 3, rival: { name: "Fuzz", rim: 0, size: 2, force: 3 } },
  { id: "weak-pull", title: "Weak pull", goal: "Your cord is weak today. Choose wisely!", surface: WOOD, force: 1.6, rival: { name: "Bolt", rim: 1, size: 1, force: 1.85 } },
  { id: "steel-tray", title: "Steel tray", goal: "A shiny tray and a tough rival.", surface: STEEL, force: 3, rival: { name: "Titan", rim: 2, size: 2, force: 2.6 } },
  { id: "champion", title: "Champion", goal: "Beat the arena champion!", surface: WOOD, force: 3, rival: { name: "Whirlwind", rim: 2, size: 2, force: 2.5 } },
  { id: "grand-final", title: "Grand final", goal: "On ice, against the best. Only the perfect top wins.", surface: ICE, force: 3, rival: { name: "Nova Star", rim: 2, size: 2, force: 2.6 } },
]);

interface Spinner {
  readonly spin: number;
  readonly phase: number;
  readonly standing: boolean;
  readonly time: number;
}

export interface ArenaState {
  readonly phase: "design" | "pulling" | "duel" | "over";
  readonly rim: number;
  readonly size: number;
  /** Cord pulled so far, m. */
  readonly pulled: number;
  readonly mine: Spinner;
  readonly rival: Spinner;
  readonly startSpin: number;
  readonly sparks: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly clock: number;
}

const boutOf = (level: number): Bout => BOUTS[Math.min(BOUTS.length - 1, Math.max(0, level))] as Bout;
const rivalTop = (bout: Bout) => designTop(bout.rival.rim, bout.rival.size);
const rivalStart = (bout: Bout) => calculateSpinFromCord(rivalTop(bout), bout.rival.force, CORD_LENGTH);
const rpm = (spin: number) => (spin * 60) / (2 * Math.PI);

/** How long a design stands after a full pull, seconds of real time (for tests and the science panel). */
export function fullPullStandingTime(bout: Bout, rim: number, size: number): number {
  const top = designTop(rim, size);
  return calculateStandingTime(top, calculateSpinFromCord(top, bout.force, CORD_LENGTH), bout.surface.friction);
}

/**
 * How long your top stands in total: the time it has stood plus, if the duel ended while it
 * was still up, how much longer it would have stood (exact spin-down).
 */
export function myStandingTime(state: ArenaState, level: number): number {
  const bout = boutOf(level);
  const remaining = state.mine.standing ? calculateStandingTime(designTop(state.rim, state.size), state.mine.spin, bout.surface.friction) : 0;
  return state.mine.time + remaining;
}

/** The longest any design can stand in this bout after a full pull, s. */
export function bestStandingTime(bout: Bout): number {
  return Math.max(...RIMS.flatMap((_, rim) => SIZES.map((__, size) => fullPullStandingTime(bout, rim, size))));
}

export const rivalStandingTime = (bout: Bout): number => calculateStandingTime(rivalTop(bout), rivalStart(bout), bout.surface.friction);

export function createArena(_level: number): ArenaState {
  const still: Spinner = { spin: 0, phase: 0, standing: true, time: 0 };
  return { phase: "design", rim: 1, size: 1, pulled: 0, mine: still, rival: still, startSpin: 0, sparks: [], emissions: 0, events: [], clock: 0 };
}

function addEvent(state: ArenaState, effect: SoundEffect): ArenaState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

/** Option chips on the stage in design mode: [rims..., sizes...] as stage rectangles. */
export const CHIPS = Object.freeze([
  ...RIMS.map((rim, index) => ({ kind: "rim" as const, index, label: `${rim.name} rim`, x: 40 + index * 150, y: 380, width: 140, height: 48 })),
  ...SIZES.map((size, index) => ({ kind: "size" as const, index, label: `${size.name}`, x: 40 + index * 150, y: 446, width: 140, height: 48 })),
]);

function spinOn(spinner: Spinner, top: TopDesign, friction: number, dt: number): Spinner {
  if (!spinner.standing) {
    return spinner;
  }
  const spin = spinDown(top, spinner.spin, dt, friction);
  const standing = spin > calculateSleepingSpin(top);
  return { spin, phase: spinner.phase + spin * dt, standing, time: spinner.time + (standing ? dt : 0) };
}

export function stepArena(state: ArenaState, input: ArcadeInput, dt: number, level: number): ArenaState {
  const bout = boutOf(level);
  let next: ArenaState = { ...state, clock: state.clock + dt, sparks: stepParticles(state.sparks, dt, 300, 1) };
  const pointerPulling = input.pointer?.down === true && input.pointer.y < 360;
  const pulling = input.held.has("pull") || pointerPulling;

  if (next.phase === "design") {
    let { rim, size, events } = next;
    if (input.pressed.has("rim")) {
      rim = (rim + 1) % RIMS.length;
      events = addEvent(next, "tap");
    }
    if (input.pressed.has("size")) {
      size = (size + 1) % SIZES.length;
      events = addEvent(next, "tap");
    }
    if (input.pressed.has(POINTER_DOWN) && input.pointer) {
      const chip = CHIPS.find((candidate) => Math.abs(input.pointer!.x - (candidate.x + candidate.width / 2)) <= candidate.width / 2 && Math.abs(input.pointer!.y - (candidate.y + candidate.height / 2)) <= candidate.height / 2);
      if (chip?.kind === "rim") rim = chip.index;
      if (chip?.kind === "size") size = chip.index;
      if (chip) events = addEvent(next, "tap");
    }
    next = { ...next, rim, size, events };
    if (!pulling) {
      return next;
    }
    next = { ...next, phase: "pulling", events: addEvent(next, "whoosh") };
  }

  const mineTop = designTop(next.rim, next.size);
  if (next.phase === "pulling") {
    if (pulling && next.pulled < CORD_LENGTH) {
      // Constant force on the axle: ω grows at α = F r / I₃ and the cord unwinds at r ω.
      const alpha = calculateCordAngularAcceleration(mineTop, bout.force);
      const before = next.mine.spin;
      const after = before + alpha * dt;
      const pulled = Math.min(CORD_LENGTH, next.pulled + mineTop.axleRadius * ((before + after) / 2) * dt);
      const spin = calculateSpinFromCord(mineTop, bout.force, pulled);
      return { ...next, pulled, mine: { ...next.mine, spin, phase: next.mine.phase + spin * dt } };
    }
    // The cord is out (or let go): both tops go into the arena together.
    return {
      ...next,
      phase: "duel",
      startSpin: next.mine.spin,
      mine: { ...next.mine, standing: next.mine.spin > calculateSleepingSpin(mineTop) },
      rival: { spin: rivalStart(bout), phase: 0, standing: true, time: 0 },
      events: addEvent(next, "pop"),
    };
  }

  if (next.phase === "duel") {
    const mine = spinOn(next.mine, mineTop, bout.surface.friction, dt);
    const rival = spinOn(next.rival, rivalTop(bout), bout.surface.friction, dt);
    let { sparks, emissions, events } = next;
    if (mine.standing && Math.floor(next.clock * 6) !== Math.floor((next.clock + dt) * 6) && mine.spin > 2.5 * calculateSleepingSpin(mineTop)) {
      emissions += 1;
      sparks = emitParticles(sparks, { x: 330, y: 330, count: 3, speed: 120, direction: -Math.PI / 2, spread: 2.4, life: 0.4, size: 3, colours: ["#ffd23f", "#ffffff"], shape: "spark" }, createRandom(emissions * 7919));
    }
    const over = !mine.standing || !rival.standing;
    if (over) {
      events = addEvent(next, mine.standing ? "star" : "bounce");
    }
    return { ...next, mine, rival, sparks, emissions, events, phase: over ? "over" : "duel" };
  }
  return next;
}

function verdict(state: ArenaState, level: number) {
  const bout = boutOf(level);
  if (state.phase !== "over") {
    return {
      status: "playing" as const,
      message: state.phase === "design" ? "Choose a rim and a size, then hold Pull to spin your top." : state.phase === "pulling" ? "Keep pulling!" : `Spin duel against ${bout.rival.name}!`,
    };
  }
  if (state.mine.standing) {
    return { status: "won" as const, message: `${bout.rival.name} toppled first after ${state.rival.time.toFixed(0)} s. Your top could have kept going for ${myStandingTime(state, level).toFixed(0)} s.` };
  }
  return {
    status: "lost" as const,
    message: state.pulled < CORD_LENGTH - 1e-9 ? "Your top fell first. Pull the cord all the way for the most spin!" : `Your top fell first after ${state.mine.time.toFixed(0)} s. Try another rim or size.`,
  };
}

// ---------- drawing ----------

function drawTop(context: CanvasRenderingContext2D, x: number, y: number, design: TopDesign, colour: string, spinner: Spinner, frame: { time: number; reducedMotion: boolean }, wide: number, name: string): void {
  const limit = calculateSleepingSpin(design);
  let tilt = 0;
  if (!spinner.standing && spinner.spin >= 0 && spinner.time > 0) {
    tilt = 1.35;
  } else if (spinner.spin > 0 && spinner.spin < 1.8 * limit) {
    const wobble = 1 - (spinner.spin - limit) / (0.8 * limit);
    tilt = (frame.reducedMotion ? 0.2 : 0.35 * wobble * Math.sin(frame.time * 9)) ;
  }
  const size = 120 + wide * 70;
  context.fillStyle = "rgb(0 0 0 / 22%)";
  context.beginPath();
  context.ellipse(x, y + size * 0.42, size * 0.45, 8, 0, 0, 2 * Math.PI);
  context.fill();
  drawArt(context, topArt(colour, wide), x, y, size, { rotation: tilt });
  if (spinner.standing && spinner.spin > 0 && !frame.reducedMotion) {
    // Motion stripes that turn with the rim.
    context.strokeStyle = "rgb(255 255 255 / 70%)";
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const offset = Math.sin(spinner.phase / 6 + (i * 2 * Math.PI) / 3) * size * 0.32;
      context.beginPath();
      context.moveTo(x + offset, y - size * 0.06);
      context.lineTo(x + offset, y + size * 0.06);
      context.stroke();
    }
  }
  drawLabel(context, `${name}: ${spinner.standing ? `${Math.round(rpm(spinner.spin))} rpm` : spinner.time > 0 ? "fallen" : "ready"}`, x, y - size * 0.62, "night");
}

function drawArena(context: CanvasRenderingContext2D, state: ArenaState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const bout = boutOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 250, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#151638";
  context.fillRect(0, 250, STAGE_WIDTH, STAGE_HEIGHT - 250);
  // The arena bowl, coloured by its surface.
  context.fillStyle = "#3b2f74";
  context.beginPath();
  context.ellipse(480, 330, 400, 92, 0, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = bout.surface.colour;
  context.beginPath();
  context.ellipse(480, 322, 380, 80, 0, 0, 2 * Math.PI);
  context.fill();
  drawLabel(context, `Arena: ${bout.surface.name}`, 480, 140, "night");

  const mineDesign = designTop(state.rim, state.size);
  const rival = bout.rival;
  const rivalDesign = designTop(rival.rim, rival.size);
  drawTop(context, 330, 262, mineDesign, (RIMS[state.rim] ?? RIMS[1]).colour, state.mine, frame, state.size / 2, "You");
  drawTop(context, 640, 262, rivalDesign, (RIMS[rival.rim] ?? RIMS[1]).colour, state.phase === "design" || state.phase === "pulling" ? { spin: 0, phase: 0, standing: true, time: 0 } : state.rival, frame, rival.size / 2, rival.name);
  drawParticles(context, state.sparks);

  if (state.phase === "design" || state.phase === "pulling") {
    for (const chip of CHIPS) {
      const chosen = chip.kind === "rim" ? chip.index === state.rim : chip.index === state.size;
      context.fillStyle = chosen ? "#fff2b3" : "#2a2b66";
      context.strokeStyle = chosen ? "#c2410c" : "#7b5cff";
      context.lineWidth = chosen ? 4 : 2;
      context.beginPath();
      context.roundRect(chip.x, chip.y, chip.width, chip.height, 14);
      context.fill();
      context.stroke();
      context.fillStyle = chosen ? "#1d2440" : "#ffffff";
      context.font = "800 16px 'DM Sans', sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(`${chosen ? "✓ " : ""}${chip.label}`, chip.x + chip.width / 2, chip.y + chip.height / 2);
    }
    // The cord: how much is still wound on.
    const left = 290;
    context.fillStyle = "#2a2b66";
    context.fillRect(left, 66, 380, 18);
    context.fillStyle = "#ffd23f";
    context.fillRect(left, 66, 380 * (state.pulled / CORD_LENGTH), 18);
    drawLabel(context, `Cord pulled ${(state.pulled * 100).toFixed(0)} of ${CORD_LENGTH * 100} cm · your top ${(topMass(mineDesign) * 1000).toFixed(0)} g, rim ${(mineDesign.rimRadius * 100).toFixed(1)} cm`, left + 190, 104, "night");
  } else {
    drawLabel(context, `Time runs ×${TIME_SCALE} faster`, 480, 104, "night");
  }
}

export const spinningTopArena: ArcadeGameDefinition<ArenaState> = {
  id: "spinning-top-arena",
  title: "Spinning Top Arena",
  worldId: "mechanics",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap a rim and a size to design your top, then hold Pull (or hold a finger on the arena) to pull the cord. The last top standing wins. Keys: Up changes the rim, Right changes the size, hold Space to pull.",
  levels: BOUTS.map((bout) => ({ id: bout.id, title: bout.title, goal: bout.goal })),
  actions: [
    { id: "rim", label: "Rim", keys: ["ArrowUp", "w"], touchButton: true },
    { id: "size", label: "Size", keys: ["ArrowRight", "d"], touchButton: true },
    { id: "pull", label: "Pull!", keys: [" ", "Enter"], hold: true, touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120, timeScale: TIME_SCALE },
  create: createArena,
  step: stepArena,
  verdict,
  // Three stars for the best design in the box (within 1 %), two for beating the rival by
  // at least half as much as the best design could.
  stars: (state, level) => {
    const bout = boutOf(level);
    const best = bestStandingTime(bout);
    const rival = rivalStandingTime(bout);
    const mine = myStandingTime(state, level);
    if (mine >= 0.99 * best) return 3;
    return mine >= (rival + best) / 2 ? 2 : 1;
  },
  hud: (state) => {
    const value = state.phase === "pulling" ? state.pulled / CORD_LENGTH : state.startSpin > 0 ? state.mine.spin / state.startSpin : 0;
    return {
      meter: {
        label: state.phase === "pulling" ? "Cord" : "Spin",
        value: Number.isFinite(value) ? value : 0,
        text: state.phase === "pulling" ? `${Math.round((state.pulled / CORD_LENGTH) * 100)}%` : `${Math.round(rpm(state.mine.spin))} rpm`,
      },
    };
  },
  draw: drawArena,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const bout = boutOf(level);
    const rim = RIMS[state.rim] ?? RIMS[1];
    const size = SIZES[state.size] ?? SIZES[1];
    return `Your top has a ${rim.name.toLowerCase()} rim and is ${size.name.toLowerCase()}. ${state.phase === "design" ? "It is not spinning yet." : `It spins at ${Math.round(rpm(state.mine.spin))} rpm${state.mine.standing ? "" : " and has fallen"}.`} ${bout.rival.name} ${state.phase === "duel" || state.phase === "over" ? `spins at ${Math.round(rpm(state.rival.spin))} rpm${state.rival.standing ? "" : " and has fallen"}` : "waits"}. The arena is a ${bout.surface.name}.`;
  },
  science: {
    idea: "Pulling the cord does work, and that work becomes spinning energy. Friction at the tip and the air slowly take it away. A top only stands up while it spins fast enough.",
    formula: "Spin energy ½ I ω² = F × L (cord force × length).  I = m_rim R² + ½ m_hub r².  Stands while I² ω² > 4 m g h I_tip.",
    explain: (state, level) => {
      const bout = boutOf(level);
      const design = designTop(state.rim, state.size);
      return [
        { label: "Your top's mass", value: `${(topMass(design) * 1000).toFixed(0)} g` },
        { label: "Spin inertia I", value: `${(calculateSpinInertia(design) * 1e6).toFixed(1)} × 10⁻⁶ kg·m²` },
        { label: "Start spin (full pull)", value: `${Math.round(rpm(calculateSpinFromCord(design, bout.force, CORD_LENGTH)))} rpm` },
        { label: "Falls below", value: `${Math.round(rpm(calculateSleepingSpin(design)))} rpm` },
        { label: "Stands for (full pull)", value: `${fullPullStandingTime(bout, state.rim, state.size).toFixed(0)} s` },
        { label: `${bout.rival.name} stands for`, value: `${rivalStandingTime(bout).toFixed(0)} s` },
      ];
    },
    assumptions: "Each top is a thin rim on a small hub, spinning on a sharp tip. Tip friction is a steady drag that depends on the surface; air drag grows with the rim's size and the square of the spin, with an approximate coefficient. A top falls as soon as it spins slower than the standing limit (real tops wobble a little longer). Tops do not bump into each other. Time in the arena runs 6 times faster than real life.",
  },
};
