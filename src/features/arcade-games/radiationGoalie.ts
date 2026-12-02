import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { SHIELD_MATERIALS, calculateAlphaRangeInAir, calculateBetaRange, calculateHalfValueLayer, calculateRemainingFraction, calculateStackTransmission, nextRandom, type Ray, type ShieldMaterialId } from "../../physics/nuclear";

/**
 * Radiation Goalie (ROADMAP task 207). Radioactive sources fire alpha, beta and gamma rays down the lanes at the
 * greenhouse. Drag paper, aluminium and lead shields into the lanes. A sheet of paper stops alphas, a few
 * millimetres of aluminium stop betas, and lead only thins out gammas: each centimetre lets a fraction through
 * (src/physics/nuclear/shielding.ts). Alphas also run out of energy after a few centimetres of air. The sources
 * decay as the wave goes on, so the rays come less and less often.
 */

export interface Source {
  readonly name: string;
  readonly ray: Ray;
  /** Real half-life, for the "How it works" panel. */
  readonly realHalfLife: string;
}

export const SOURCES = Object.freeze({
  americium: { name: "Americium-241", ray: { kind: "alpha", energyMeV: 5.49 }, realHalfLife: "432 years" },
  polonium: { name: "Polonium-210", ray: { kind: "alpha", energyMeV: 5.3 }, realHalfLife: "138 days" },
  strontium: { name: "Strontium-90", ray: { kind: "beta", energyMeV: 2.28 }, realHalfLife: "29 years" },
  caesium: { name: "Caesium-137", ray: { kind: "gamma", energyMeV: 0.662 }, realHalfLife: "30 years" },
  cobalt: { name: "Cobalt-60", ray: { kind: "gamma", energyMeV: 1.25 }, realHalfLife: "5.3 years" },
} satisfies Record<string, Source>);
export type SourceId = keyof typeof SOURCES;

export interface Shield {
  readonly id: ShieldMaterialId;
  readonly label: string;
  /** cm. */
  readonly thickness: number;
}

export const SHIELDS: Readonly<Record<ShieldMaterialId, Shield>> = Object.freeze({
  paper: { id: "paper", label: "Paper sheet (0.1 mm)", thickness: 0.01 },
  aluminium: { id: "aluminium", label: "Aluminium plate (3 mm)", thickness: 0.3 },
  lead: { id: "lead", label: "Lead brick (1 cm)", thickness: 1 },
});
export const SHIELD_ORDER: readonly ShieldMaterialId[] = Object.freeze(["paper", "aluminium", "lead"]);

export interface Lane {
  readonly source: SourceId;
  /** Distance from the source to the plants, cm. */
  readonly distance: number;
  /** Rays per second when the wave starts. */
  readonly rate: number;
}

export interface Greenhouse {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly lanes: readonly Lane[];
  readonly stock: Readonly<Record<ShieldMaterialId, number>>;
  /** Leaves the plants can lose. */
  readonly leaves: number;
  /** Game half-life of every source, s (much faster than real). */
  readonly halfLife: number;
}

export const GREENHOUSES: readonly Greenhouse[] = Object.freeze([
  { id: "alpha-attack", title: "Alpha attack", goal: "Alpha rays are coming! Drag a sheet of paper into the lane.", lanes: [{ source: "americium", distance: 2, rate: 2 }], stock: { paper: 2, aluminium: 0, lead: 0 }, leaves: 3, halfLife: 6 },
  { id: "beta-breeze", title: "Beta breeze", goal: "Paper stopped the alphas. Will it stop beta rays too?", lanes: [{ source: "polonium", distance: 2, rate: 2 }, { source: "strontium", distance: 20, rate: 2 }], stock: { paper: 2, aluminium: 1, lead: 0 }, leaves: 3, halfLife: 6 },
  { id: "far-away", title: "Far away", goal: "Two beta lanes but only two plates. Does the alpha source 10 cm away need a shield at all?", lanes: [{ source: "strontium", distance: 30, rate: 2 }, { source: "americium", distance: 10, rate: 3 }, { source: "strontium", distance: 25, rate: 2 }], stock: { paper: 0, aluminium: 2, lead: 0 }, leaves: 3, halfLife: 6 },
  { id: "gamma-glow", title: "Gamma glow", goal: "Gamma rays! Lead slows them down, but does it stop them all?", lanes: [{ source: "caesium", distance: 30, rate: 2 }], stock: { paper: 1, aluminium: 1, lead: 3 }, leaves: 4, halfLife: 6 },
  { id: "mixed-bag", title: "Mixed bag", goal: "Alpha, beta and gamma together. Give each lane the right shield.", lanes: [{ source: "americium", distance: 3, rate: 2 }, { source: "strontium", distance: 20, rate: 2 }, { source: "caesium", distance: 30, rate: 2 }], stock: { paper: 1, aluminium: 1, lead: 3 }, leaves: 4, halfLife: 6 },
  { id: "cobalt-storm", title: "Cobalt storm", goal: "Cobalt-60 gammas are extra strong. Pile up the lead!", lanes: [{ source: "cobalt", distance: 40, rate: 2 }, { source: "polonium", distance: 2, rate: 2 }], stock: { paper: 1, aluminium: 0, lead: 3 }, leaves: 5, halfLife: 5 },
  { id: "tight-budget", title: "Tight budget", goal: "Only three lead bricks for four lanes. Use the cheapest shield that works.", lanes: [{ source: "polonium", distance: 2, rate: 2 }, { source: "caesium", distance: 30, rate: 2 }, { source: "strontium", distance: 20, rate: 2 }, { source: "americium", distance: 3, rate: 2 }], stock: { paper: 2, aluminium: 1, lead: 3 }, leaves: 4, halfLife: 6 },
  { id: "grand-greenhouse", title: "Grand greenhouse", goal: "Four sources at once! Protect the prize tomatoes.", lanes: [{ source: "cobalt", distance: 40, rate: 2 }, { source: "strontium", distance: 20, rate: 2 }, { source: "americium", distance: 3, rate: 3 }, { source: "caesium", distance: 30, rate: 2 }], stock: { paper: 1, aluminium: 1, lead: 6 }, leaves: 6, halfLife: 6 },
]);

export const greenhouseOf = (level: number): Greenhouse => GREENHOUSES[Math.min(GREENHOUSES.length - 1, Math.max(0, level))] as Greenhouse;
/** The wave lasts five half-lives; by then the sources are down to 3 %. */
export const waveSeconds = (house: Greenhouse) => 5 * house.halfLife;
export const SLOTS_PER_LANE = 3;
const RAY_SPEED = 260;

// Stage geometry.
const SOURCE_X = 70;
export const SLOT_X: readonly number[] = Object.freeze([250, 340, 430]);
const PLANTS_X = 590;
export const laneY = (house: Greenhouse, lane: number) => {
  const count = house.lanes.length;
  const spacing = count >= 4 ? 92 : 110;
  return 270 - ((count - 1) * spacing) / 2 + lane * spacing;
};
export const TRAY = Object.freeze({ x: 800, y0: 110, step: 80 });

export interface FlyingRay {
  readonly lane: number;
  readonly x: number;
  /** Index of the next shield slot it will meet. */
  readonly next: number;
  readonly id: number;
}

export interface GoalieState {
  readonly phase: "building" | "wave" | "over";
  readonly shields: readonly (readonly (ShieldMaterialId | null)[])[];
  readonly selected: ShieldMaterialId;
  readonly lane: number;
  readonly dragging: boolean;
  readonly time: number;
  readonly waveTime: number;
  /** Rays still owed by each source (emission accumulators). */
  readonly owed: readonly number[];
  readonly rays: readonly FlyingRay[];
  readonly fired: number;
  readonly stopped: Readonly<Record<string, number>>;
  readonly hits: number;
  readonly seed: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createGreenhouse(level: number): GoalieState {
  const house = greenhouseOf(level);
  return {
    phase: "building",
    shields: house.lanes.map(() => Array.from({ length: SLOTS_PER_LANE }, () => null)),
    selected: SHIELD_ORDER.find((id) => house.stock[id] > 0) ?? "paper",
    lane: 0,
    dragging: false,
    time: 0,
    waveTime: 0,
    owed: house.lanes.map(() => 0),
    rays: [],
    fired: 0,
    stopped: {},
    hits: 0,
    seed: 7121 * (level + 3),
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: GoalieState["events"], effect: SoundEffect): GoalieState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export function stockLeft(state: GoalieState, level: number, id: ShieldMaterialId): number {
  return greenhouseOf(level).stock[id] - state.shields.flat().filter((shield) => shield === id).length;
}

/** Where an alpha runs out of energy in the air, as a fraction of the lane (null: it reaches the plants). */
export function alphaFizzle(lane: Lane): number | null {
  const ray = SOURCES[lane.source].ray;
  if (ray.kind !== "alpha") return null;
  const range = calculateAlphaRangeInAir(ray.energyMeV);
  return range < lane.distance ? range / lane.distance : null;
}

/** Fraction of rays that get through the first `count` slots of a lane's shields. */
export function throughSlots(lane: Lane, shields: readonly (ShieldMaterialId | null)[], count: number): number {
  const layers = shields.slice(0, count).flatMap((id) => (id ? [{ material: SHIELD_MATERIALS[id], thicknessCm: SHIELDS[id].thickness }] : []));
  return calculateStackTransmission(SOURCES[lane.source].ray, layers);
}

/** Fraction of a lane's rays that reach the plants with these shields (for hints and tests). */
export function laneLeak(lane: Lane, shields: readonly (ShieldMaterialId | null)[]): number {
  if (alphaFizzle(lane) !== null) return 0;
  return throughSlots(lane, shields, SLOTS_PER_LANE);
}

/** Rays a source sends in a whole wave: rate × half-life / ln 2 × (1 − 2^−5). */
export const raysPerWave = (lane: Lane, house: Greenhouse) => ((lane.rate * house.halfLife) / Math.LN2) * (1 - calculateRemainingFraction(house.halfLife, waveSeconds(house)));

const slotAt = (house: Greenhouse, x: number, y: number) => {
  for (let lane = 0; lane < house.lanes.length; lane += 1) {
    for (let slot = 0; slot < SLOTS_PER_LANE; slot += 1) {
      if (Math.abs(x - (SLOT_X[slot] as number)) < 36 && Math.abs(y - laneY(house, lane)) < 40) return { lane, slot };
    }
  }
  return null;
};
const trayAt = (x: number, y: number) => SHIELD_ORDER.find((_, i) => Math.abs(x - TRAY.x) < 104 && Math.abs(y - (TRAY.y0 + i * TRAY.step)) < 36) ?? null;

export function stepGoalie(state: GoalieState, input: ArcadeInput, dt: number, level: number): GoalieState {
  const house = greenhouseOf(level);
  if (state.phase === "over") return state;
  let phase: GoalieState["phase"] = state.phase;
  let { shields, selected, lane, dragging, waveTime, owed, rays, fired, stopped, hits, seed, fx, emissions, events } = state;
  const pointer = input.pointer;
  const place = (target: { lane: number; slot: number }, id: ShieldMaterialId) => {
    if ((shields[target.lane] as readonly (ShieldMaterialId | null)[])[target.slot] !== null || stockLeft({ ...state, shields }, level, id) <= 0) return false;
    shields = shields.map((row, i) => (i === target.lane ? row.map((s, j) => (j === target.slot ? id : s)) : row));
    events = addEvent(events, "tap");
    return true;
  };
  const remove = (target: { lane: number; slot: number }) => {
    shields = shields.map((row, i) => (i === target.lane ? row.map((s, j) => (j === target.slot ? null : s)) : row));
    events = addEvent(events, "pop");
  };
  // Shields: pick from the tray (tap or start a drag), then tap or drop on a slot. Tap a placed shield to take it back.
  for (const id of SHIELD_ORDER) if (input.pressed.has(`pick-${id}`)) selected = id;
  if (input.pressed.has("lane-up")) lane = (lane + house.lanes.length - 1) % house.lanes.length;
  if (input.pressed.has("lane-down")) lane = (lane + 1) % house.lanes.length;
  if (input.pressed.has("place")) {
    const free = (shields[lane] as readonly (ShieldMaterialId | null)[]).indexOf(null);
    if (free >= 0) place({ lane, slot: free }, selected);
  }
  if (input.pressed.has("remove")) {
    const row = shields[lane] as readonly (ShieldMaterialId | null)[];
    const last = row.map((s, i) => (s ? i : -1)).filter((i) => i >= 0).pop();
    if (last !== undefined) remove({ lane, slot: last });
  }
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const tray = trayAt(pointer.x, pointer.y);
    const slot = slotAt(house, pointer.x, pointer.y);
    if (tray) {
      selected = tray;
      dragging = true;
    } else if (slot) {
      lane = slot.lane;
      if ((shields[slot.lane] as readonly (ShieldMaterialId | null)[])[slot.slot]) remove(slot);
      else place(slot, selected);
    }
  }
  if (input.pressed.has(POINTER_UP) && dragging && pointer) {
    const slot = slotAt(house, pointer.x, pointer.y);
    if (slot) {
      lane = slot.lane;
      place(slot, selected);
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  if (phase === "building" && input.pressed.has("start")) {
    phase = "wave";
    events = addEvent(events, "whoosh");
  }

  const time = state.time + dt;
  if (phase === "wave") {
    const random = () => {
      const [value, next] = nextRandom(seed);
      seed = next;
      return value;
    };
    // Each source fires at its decaying rate, rate × 2^(−t/T½).
    const emitting = waveTime < waveSeconds(house);
    owed = owed.map((value, i) => value + (emitting ? (house.lanes[i] as Lane).rate * calculateRemainingFraction(house.halfLife, waveTime) * dt : 0));
    const newRays: FlyingRay[] = [];
    owed = owed.map((value, i) => {
      let left = value;
      while (left >= 1) {
        left -= 1;
        fired += 1;
        newRays.push({ lane: i, x: SOURCE_X + 30, next: 0, id: fired });
      }
      return left;
    });
    waveTime += dt;
    const moved: FlyingRay[] = [];
    for (const ray of [...rays, ...newRays]) {
      const laneData = house.lanes[ray.lane] as Lane;
      const x = ray.x + RAY_SPEED * dt;
      const fizzle = alphaFizzle(laneData);
      const fizzleX = fizzle === null ? null : SOURCE_X + 30 + fizzle * (PLANTS_X - SOURCE_X - 30);
      if (fizzleX !== null && x >= fizzleX) {
        stopped = { ...stopped, air: (stopped.air ?? 0) + 1 };
        continue;
      }
      let next = ray.next;
      let absorbed = false;
      while (next < SLOTS_PER_LANE && x >= (SLOT_X[next] as number)) {
        const shield = (shields[ray.lane] as readonly (ShieldMaterialId | null)[])[next];
        next += 1;
        if (!shield) continue;
        // Chance of getting through this shield, given it got through the ones before (ranges add up across a stack).
        const before = throughSlots(laneData, shields[ray.lane] as readonly (ShieldMaterialId | null)[], next - 1);
        const after = throughSlots(laneData, shields[ray.lane] as readonly (ShieldMaterialId | null)[], next);
        if (before <= 0 || random() >= after / before) {
          absorbed = true;
          stopped = { ...stopped, [shield]: (stopped[shield] ?? 0) + 1 };
          emissions += 1;
          fx = emitParticles(fx, { x: SLOT_X[next - 1] as number, y: laneY(house, ray.lane), count: 5, speed: 80, spread: Math.PI * 2, life: 0.35, size: 4, colours: ["#ffd23f", "#ffffff"], shape: "spark" }, createRandom(emissions * 7919 + level));
          break;
        }
      }
      if (absorbed) continue;
      if (x >= PLANTS_X) {
        hits += 1;
        events = addEvent(events, "lose");
        emissions += 1;
        fx = emitParticles(fx, { x: PLANTS_X + 20, y: laneY(house, ray.lane), count: 10, speed: 120, spread: Math.PI * 2, life: 0.7, size: 6, colours: ["#5cc461", "#8b5a2b"], shape: "dot" }, createRandom(emissions * 104729 + level));
        continue;
      }
      moved.push({ ...ray, x, next });
    }
    rays = moved;
    if (hits >= house.leaves || (!emitting && rays.length === 0)) {
      phase = "over";
      events = addEvent(events, hits >= house.leaves ? "lose" : "win");
    }
  }
  return { phase, shields, selected, lane, dragging, time, waveTime, owed, rays, fired, stopped, hits, seed, fx: stepParticles(fx, dt, 200, 1), emissions, events };
}

function verdict(state: GoalieState, level: number) {
  const house = greenhouseOf(level);
  if (state.phase === "over") {
    if (state.hits >= house.leaves) return { status: "lost" as const, message: `The plants lost all ${house.leaves} leaves. ${hint(state, level)}` };
    return { status: "won" as const, message: state.hits === 0 ? "Not a single ray got through. The plants are perfect!" : `The plants made it, losing ${state.hits} of ${house.leaves} leaves.` };
  }
  if (state.phase === "building") return { status: "playing" as const, message: `${house.goal} Then press Start wave.` };
  return { status: "playing" as const, message: state.hits ? hint(state, level) : "Here they come!" };
}

/** A hint about the leakiest lane. */
function hint(state: GoalieState, level: number): string {
  const house = greenhouseOf(level);
  const leaks = house.lanes.map((lane, i) => laneLeak(lane, state.shields[i] as readonly (ShieldMaterialId | null)[]));
  const worst = leaks.indexOf(Math.max(...leaks));
  const lane = house.lanes[worst] as Lane;
  const kind = SOURCES[lane.source].ray.kind;
  const pct = Math.round((leaks[worst] as number) * 100);
  return kind === "alpha" ? `${pct} % of the alphas in lane ${worst + 1} get through: even paper stops them.` : kind === "beta" ? `${pct} % of the betas in lane ${worst + 1} get through: paper is too thin, try aluminium.` : `${pct} % of the gammas in lane ${worst + 1} get through: only thick lead thins them out.`;
}

// ---------- drawing ----------

const RAY_COLOURS = Object.freeze({ alpha: "#ff6b5a", beta: "#5ab4ff", gamma: "#b9ff5a" });
const SHIELD_COLOURS: Readonly<Record<ShieldMaterialId, string>> = Object.freeze({ paper: "#fff6d8", aluminium: "#c9d1e0", lead: "#5b6278" });

function drawGreenhouse(context: CanvasRenderingContext2D, state: GoalieState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const house = greenhouseOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 470, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#7fd0a0";
  context.fillRect(0, 470, STAGE_WIDTH, STAGE_HEIGHT - 470);
  // The greenhouse.
  context.fillStyle = "rgb(233 246 255 / 70%)";
  context.strokeStyle = "#3f7fd1";
  context.lineWidth = 3;
  context.beginPath();
  context.roundRect(PLANTS_X, 60, 80, 420, 14);
  context.fill();
  context.stroke();
  const leavesLeft = Math.max(0, house.leaves - state.hits);
  house.lanes.forEach((lane, index) => {
    const y = laneY(house, index);
    const ray = SOURCES[lane.source].ray;
    // Lane.
    context.fillStyle = "rgb(29 36 64 / 12%)";
    context.fillRect(SOURCE_X, y - 26, PLANTS_X - SOURCE_X, 52);
    if (index === state.lane && state.phase !== "over") {
      context.strokeStyle = "#ffd23f";
      context.lineWidth = 3;
      context.strokeRect(SOURCE_X, y - 26, PLANTS_X - SOURCE_X, 52);
    }
    // Source.
    context.fillStyle = "#3a3f5c";
    context.beginPath();
    context.roundRect(SOURCE_X - 40, y - 22, 64, 44, 10);
    context.fill();
    context.fillStyle = "#ffd23f";
    context.beginPath();
    for (let k = 0; k < 3; k += 1) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
      context.moveTo(SOURCE_X - 8, y);
      context.arc(SOURCE_X - 8, y, 15, a - 0.5, a + 0.5);
      context.closePath();
    }
    context.fill();
    drawLabel(context, `${ray.kind} · ${SOURCES[lane.source].name} · ${lane.distance} cm`, (SOURCE_X + PLANTS_X) / 2 - 20, y - 38, "day");
    // Where alphas fade out in the air.
    const fizzle = alphaFizzle(lane);
    if (fizzle !== null) {
      const x = SOURCE_X + 30 + fizzle * (PLANTS_X - SOURCE_X - 30);
      context.setLineDash([4, 6]);
      context.strokeStyle = RAY_COLOURS.alpha;
      context.beginPath();
      context.moveTo(x, y - 22);
      context.lineTo(x, y + 22);
      context.stroke();
      context.setLineDash([]);
    }
    // Shield slots.
    (state.shields[index] as readonly (ShieldMaterialId | null)[]).forEach((shield, slot) => {
      const x = SLOT_X[slot] as number;
      if (!shield) {
        context.strokeStyle = "rgb(29 36 64 / 35%)";
        context.setLineDash([4, 4]);
        context.strokeRect(x - 12, y - 24, 24, 48);
        context.setLineDash([]);
        return;
      }
      const width = shield === "paper" ? 6 : shield === "aluminium" ? 12 : 26;
      context.fillStyle = SHIELD_COLOURS[shield];
      context.strokeStyle = "#1d2440";
      context.lineWidth = 2;
      context.fillRect(x - width / 2, y - 24, width, 48);
      context.strokeRect(x - width / 2, y - 24, width, 48);
    });
    // Plants: one pot per lane, wilting as leaves are lost.
    const healthy = leavesLeft > 0;
    context.fillStyle = "#c96a3c";
    context.fillRect(PLANTS_X + 25, y + 4, 30, 22);
    context.fillStyle = healthy ? "#3ed65a" : "#a08a4a";
    context.beginPath();
    context.ellipse(PLANTS_X + 31, y - 6, 12, 7, -0.5, 0, 2 * Math.PI);
    context.ellipse(PLANTS_X + 49, y - 6, 12, 7, 0.5, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#ff4d4d";
    context.beginPath();
    context.arc(PLANTS_X + 40, y - 14, 7, 0, 2 * Math.PI);
    context.fill();
  });
  // Rays in flight.
  for (const ray of state.rays) {
    const kind = SOURCES[(house.lanes[ray.lane] as Lane).source].ray.kind;
    const y = laneY(house, ray.lane);
    context.strokeStyle = RAY_COLOURS[kind];
    context.fillStyle = RAY_COLOURS[kind];
    context.lineWidth = 3;
    if (kind === "alpha") {
      context.beginPath();
      context.arc(ray.x, y, 7, 0, 2 * Math.PI);
      context.fill();
    } else if (kind === "beta") {
      context.beginPath();
      context.arc(ray.x, y, 4, 0, 2 * Math.PI);
      context.fill();
    } else {
      context.beginPath();
      for (let i = 0; i <= 12; i += 1) context.lineTo(ray.x - 30 + i * 2.5, y + Math.sin(i * 1.6) * 6);
      context.stroke();
    }
  }
  drawParticles(context, state.fx);
  drawLabel(context, `Leaves ${leavesLeft} of ${house.leaves}`, PLANTS_X + 40, 40, "day");

  // Shield tray.
  SHIELD_ORDER.forEach((id, i) => {
    const y = TRAY.y0 + i * TRAY.step;
    const left = stockLeft(state, level, id);
    context.fillStyle = id === state.selected ? "#ffd23f" : "rgb(255 255 255 / 85%)";
    context.beginPath();
    context.roundRect(TRAY.x - 104, y - 32, 208, 64, 14);
    context.fill();
    context.fillStyle = SHIELD_COLOURS[id];
    context.strokeStyle = "#1d2440";
    context.lineWidth = 2;
    context.fillRect(TRAY.x - 96, y - 20, 22, 40);
    context.strokeRect(TRAY.x - 96, y - 20, 22, 40);
    context.fillStyle = "#1d2440";
    context.font = "700 14px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(SHIELDS[id].label, TRAY.x - 64, y - 8);
    context.fillText(`${left} left · key ${i + 1}`, TRAY.x - 64, y + 12);
  });
  if (state.phase === "wave") drawLabel(context, `Sources at ${Math.round(calculateRemainingFraction(house.halfLife, state.waveTime) * 100)} % · half-life ${house.halfLife} s`, TRAY.x, TRAY.y0 + 3 * TRAY.step - 20, "day");
  drawWrappedLabel(context, verdict(state, level).message, 330, 522, "day", 70);
  drawArt(context, characterPicture("nova", state.phase === "over" ? (state.hits >= house.leaves ? "oops" : "happy") : state.hits ? "surprised" : "idle"), 900, 400, 70);
}

/** The lane whose rays get through the most (gamma beats beta beats alpha). */
export function mostDangerousLane(level: number): number {
  const house = greenhouseOf(level);
  const score = (lane: Lane) => {
    const ray = SOURCES[lane.source].ray;
    if (alphaFizzle(lane) !== null) return 0;
    return ray.kind === "gamma" ? 100 + calculateHalfValueLayer(ray.energyMeV, SHIELD_MATERIALS.lead) : ray.kind === "beta" ? 10 + calculateBetaRange(ray.energyMeV) : 1;
  };
  const scores = house.lanes.map(score);
  return scores.indexOf(Math.max(...scores));
}

export const radiationGoalie: ArcadeGameDefinition<GoalieState> = {
  id: "radiation-goalie",
  title: "Radiation Goalie",
  worldId: "nuclear",
  host: "nova",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag a shield from the tray (or tap it, then tap a slot) into a lane. Tap a placed shield to take it back. Press Start wave. Keys: 1, 2, 3 pick paper, aluminium, lead; Up and Down pick a lane; Space places, Backspace removes, Enter starts.",
  levels: GREENHOUSES.map((house) => ({ id: house.id, title: house.title, goal: house.goal })),
  actions: [
    { id: "pick-paper", label: "Paper", keys: ["1"] },
    { id: "pick-aluminium", label: "Aluminium", keys: ["2"] },
    { id: "pick-lead", label: "Lead", keys: ["3"] },
    { id: "lane-up", label: "Lane up", keys: ["ArrowUp", "w", "W"] },
    { id: "lane-down", label: "Lane down", keys: ["ArrowDown", "s", "S"] },
    { id: "place", label: "Place shield", keys: [" "] },
    { id: "remove", label: "Remove shield", keys: ["Backspace", "Delete"] },
    { id: "start", label: "Start wave", keys: ["Enter", "g", "G"], touchButton: true },
  ],
  guess: {
    prompt: "Which lane's rays get through the most material? Tap that lane's source.",
    start: { x: SOURCE_X - 8, y: 270 },
    goodWithin: 40,
    answer: (_state, level) => ({ x: SOURCE_X - 8, y: laneY(greenhouseOf(level), mostDangerousLane(level)) }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createGreenhouse,
  step: stepGoalie,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.hits === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const house = greenhouseOf(level);
    return { lives: Math.max(0, house.leaves - state.hits), maxLives: house.leaves, meter: { label: "Sources", value: calculateRemainingFraction(house.halfLife, state.waveTime), text: `${Math.round(calculateRemainingFraction(house.halfLife, state.waveTime) * 100)} %` } };
  },
  draw: drawGreenhouse,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const house = greenhouseOf(level);
    const lanes = house.lanes
      .map((lane, i) => {
        const placed = (state.shields[i] as readonly (ShieldMaterialId | null)[]).filter(Boolean).join(", ");
        return `lane ${i + 1}: ${SOURCES[lane.source].ray.kind} rays from ${SOURCES[lane.source].name}, ${lane.distance} centimetres away, shields: ${placed || "none"}`;
      })
      .join("; ");
    return `${lanes}. Picked shield: ${state.selected}. The plants have ${Math.max(0, house.leaves - state.hits)} leaves left.`;
  },
  science: {
    idea: "Alpha rays are big and slow: a sheet of paper, or a few centimetres of air, stops them. Beta rays are fast electrons: they go through paper but a few millimetres of aluminium stop them. Gamma rays are light-like and never stop completely: every centimetre of lead lets only a fraction through. And sources decay: each half-life, they send out half as many rays.",
    formula: "Alpha range in air ≈ 0.318 E^1.5 cm.  Beta range R(g/cm²) = 0.412 E^(1.265 − 0.0954 ln E).  Gamma: I = I₀ e^(−μx).  Activity A = A₀ · 2^(−t/T½).",
    explain: (state, level) => {
      const house = greenhouseOf(level);
      const items = house.lanes.map((lane, i) => {
        const source = SOURCES[lane.source];
        const leak = laneLeak(lane, state.shields[i] as readonly (ShieldMaterialId | null)[]);
        const fizzle = alphaFizzle(lane);
        return {
          label: `Lane ${i + 1}: ${source.name} (${source.ray.kind}, ${source.ray.energyMeV} MeV)`,
          value: fizzle !== null ? `stops in ${calculateAlphaRangeInAir(source.ray.energyMeV).toFixed(1)} cm of air, before the ${lane.distance} cm to the plants` : `${(leak * 100).toFixed(leak < 0.1 ? 1 : 0)} % get through; about ${raysPerWave(lane, house).toFixed(0)} rays a wave`,
        };
      });
      items.push(
        { label: "Lead half-value layer", value: `${calculateHalfValueLayer(0.662, SHIELD_MATERIALS.lead).toFixed(2)} cm for Cs-137 gammas, ${calculateHalfValueLayer(1.25, SHIELD_MATERIALS.lead).toFixed(2)} cm for Co-60` },
        { label: "Beta range (2.28 MeV)", value: `${calculateBetaRange(2.28).toFixed(2)} g/cm², ${(calculateBetaRange(2.28) / SHIELD_MATERIALS.aluminium.density * 10).toFixed(1)} mm of aluminium` },
        { label: "Rays stopped", value: `air ${state.stopped.air ?? 0}, paper ${state.stopped.paper ?? 0}, aluminium ${state.stopped.aluminium ?? 0}, lead ${state.stopped.lead ?? 0}` },
      );
      return items;
    },
    assumptions: `The sources are real nuclides with their real ray energies, but their decay is sped up enormously: here every source halves in a few seconds (real half-lives: ${Object.values(SOURCES).map((s) => `${s.name} ${s.realHalfLife}`).join(", ")}). Each source sends one kind of ray (americium's weak gamma and caesium's beta are left out). Gamma attenuation uses narrow-beam NIST coefficients; beta absorption uses an empirical formula; X-rays made when betas stop in lead are ignored. The lanes are drawn the same length whatever their real distance.`,
  },
};
