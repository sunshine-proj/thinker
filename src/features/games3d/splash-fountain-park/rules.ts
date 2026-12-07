import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import { CASE_TRIES, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { FRESH_WATER_DENSITY } from "../../../physics/core";
import { calculateGaugePressure, calculateJetReach, calculateJetRise, calculateJetSpeed } from "../../../physics/fluids";
import { PRESSURE_CASES, type PressureCase } from "./pressure";

/**
 * Splash Fountain Park (ROADMAP task 203). One water tank on a tower feeds every fountain in the park. Raise or lower
 * the tank and choose a pipe for each fountain so the jets ring the bells and splash the visitors, but not the
 * birds' nests or the picnic. The pressure at a nozzle grows with its depth below the tank's water surface, and
 * Torricelli's law gives the jet speed v = √(2 g h / (1 + K)) (src/physics/fluids/fountains.ts): a jet straight up
 * climbs back to the tank's level (less in a narrow pipe), and a 45° jet lands twice as far away.
 *
 * World units: metres, x from the tank, y above the ground.
 */

/** 30 m of park fits left of the touch button on a phone. */
const PX_PER_M = 22;
const ORIGIN_X = 40;
const GROUND_Y = 480;
export const TANK_MIN = 1;
export const TANK_MAX = 13;
export const TANK_STEP = 0.25;
const SPLASH_REACH = 0.6;
/** Rounding allowance, so a jet that reaches exactly the bell's height counts. */
const EPSILON = 1e-9;
const ANGLED = Math.PI / 4;
const FLOW_SECONDS = 1.4;
const SHOW_SECONDS = 1.6;
export const TRIES = 3;

export type PipeChoice = "cap" | "wide" | "narrow";
export const PIPE_ORDER: readonly PipeChoice[] = Object.freeze(["cap", "wide", "narrow"]);
/** Loss coefficient K of each pipe: wide pipes are treated as perfect, a narrow one wastes half the head. */
export const PIPE_LOSS: Readonly<Record<Exclude<PipeChoice, "cap">, number>> = Object.freeze({ wide: 0, narrow: 1 });

export const toStage = (x: number, y: number) => ({ x: ORIGIN_X + x * PX_PER_M, y: GROUND_Y - y * PX_PER_M });

export interface Nozzle {
  readonly x: number;
  /** Height of the ground (hill or terrace) the nozzle stands on, m. */
  readonly base: number;
  readonly aim: "up" | "right" | "left";
}

export type Target =
  | { readonly kind: "bell"; readonly nozzle: number; readonly height: number }
  | { readonly kind: "nest"; readonly nozzle: number; readonly height: number }
  | { readonly kind: "visitor"; readonly x: number; readonly base: number; readonly name: string }
  | { readonly kind: "picnic"; readonly from: number; readonly to: number };

export interface Park {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly nozzles: readonly Nozzle[];
  readonly targets: readonly Target[];
  readonly startTank: number;
  readonly startPipes: readonly PipeChoice[];
}

export const PARKS: readonly Park[] = Object.freeze([
  { id: "first-fountain", title: "First fountain", goal: "Ring the bell with the fountain. Drag the tank up or down!", nozzles: [{ x: 14, base: 0, aim: "up" }], targets: [{ kind: "bell", nozzle: 0, height: 4 }], startTank: 2, startPipes: ["wide"] },
  { id: "not-too-high", title: "Not too high", goal: "Ring the bell, but don't wash away the birds' nest above it!", nozzles: [{ x: 14, base: 0, aim: "up" }], targets: [{ kind: "bell", nozzle: 0, height: 5 }, { kind: "nest", nozzle: 0, height: 6.5 }], startTank: 9, startPipes: ["wide"] },
  {
    id: "hill-and-valley",
    title: "Hill and valley",
    goal: "Two fountains, one down low and one up on the hill. Ring both bells!",
    nozzles: [{ x: 9, base: 0, aim: "up" }, { x: 19, base: 4, aim: "up" }],
    targets: [{ kind: "bell", nozzle: 0, height: 7.5 }, { kind: "nest", nozzle: 0, height: 9 }, { kind: "bell", nozzle: 1, height: 7.5 }, { kind: "nest", nozzle: 1, height: 9 }],
    startTank: 5,
    startPipes: ["wide", "wide"],
  },
  { id: "splash-zone", title: "Splash zone", goal: "Splash Sam with the slanted spout, but don't soak the picnic!", nozzles: [{ x: 6, base: 0, aim: "right" }], targets: [{ kind: "visitor", x: 12, base: 0, name: "Sam" }, { kind: "picnic", from: 14, to: 18 }], startTank: 6, startPipes: ["wide"] },
  {
    id: "one-tank-two-jobs",
    title: "One tank, two jobs",
    goal: "Ring the bell AND splash Mia. Both fountains share one tank.",
    nozzles: [{ x: 6, base: 0, aim: "up" }, { x: 12, base: 0, aim: "right" }],
    targets: [{ kind: "bell", nozzle: 0, height: 5 }, { kind: "nest", nozzle: 0, height: 7 }, { kind: "visitor", x: 22, base: 0, name: "Mia" }],
    startTank: 3,
    startPipes: ["wide", "wide"],
  },
  {
    id: "narrow-pipe",
    title: "The narrow pipe",
    goal: "Splash Leo far away, and ring the low bell without hitting the nest. Try a narrow pipe!",
    nozzles: [{ x: 4, base: 0, aim: "right" }, { x: 23, base: 0, aim: "up" }],
    targets: [{ kind: "visitor", x: 16, base: 0, name: "Leo" }, { kind: "bell", nozzle: 1, height: 3 }, { kind: "nest", nozzle: 1, height: 4 }],
    startTank: 4,
    startPipes: ["wide", "wide"],
  },
  {
    id: "picnic-day",
    title: "Picnic day",
    goal: "Splash Ava and ring the bell, and keep the picnic dry. Maybe one spout should stay closed.",
    nozzles: [{ x: 4, base: 0, aim: "right" }, { x: 10, base: 0, aim: "right" }, { x: 26, base: 0, aim: "up" }],
    targets: [{ kind: "visitor", x: 14, base: 0, name: "Ava" }, { kind: "picnic", from: 18, to: 22 }, { kind: "bell", nozzle: 2, height: 5 }, { kind: "nest", nozzle: 2, height: 6 }],
    startTank: 3,
    startPipes: ["wide", "wide", "wide"],
  },
  {
    id: "high-terrace",
    title: "High terrace",
    goal: "The terrace fountain is high up. Ring its bell, and still splash Zoe down below.",
    nozzles: [{ x: 4, base: 0, aim: "right" }, { x: 24, base: 9, aim: "up" }],
    targets: [{ kind: "bell", nozzle: 1, height: 12.5 }, { kind: "visitor", x: 17, base: 0, name: "Zoe" }],
    startTank: 8,
    startPipes: ["wide", "wide"],
  },
  {
    id: "uphill-splash",
    title: "Uphill splash",
    goal: "Splash Kai up on the hill, ring the bell, and keep the picnic dry.",
    nozzles: [{ x: 20, base: 0, aim: "left" }, { x: 26, base: 0, aim: "up" }],
    targets: [{ kind: "visitor", x: 13, base: 2, name: "Kai" }, { kind: "picnic", from: 4, to: 8 }, { kind: "bell", nozzle: 1, height: 2.5 }, { kind: "nest", nozzle: 1, height: 3.5 }],
    startTank: 7,
    startPipes: ["wide", "wide"],
  },
  {
    id: "grand-park",
    title: "Grand opening",
    goal: "Opening day! Two bells, two visitors, one picnic and one tank.",
    nozzles: [{ x: 3, base: 0, aim: "right" }, { x: 12, base: 3, aim: "up" }, { x: 17, base: 0, aim: "right" }, { x: 27, base: 0, aim: "left" }],
    targets: [
      { kind: "visitor", x: 9, base: 0, name: "Noor" },
      { kind: "bell", nozzle: 1, height: 5.5 },
      { kind: "nest", nozzle: 1, height: 7 },
      { kind: "picnic", from: 19, to: 21.5 },
      { kind: "visitor", x: 23, base: 0, name: "Ben" },
    ],
    startTank: 8,
    startPipes: ["wide", "wide", "wide", "wide"],
  },
]);

export const parkOf = (level: number): Park => PARKS[Math.min(PARKS.length - 1, Math.max(0, level))] as Park;

export interface Jet {
  /** Head of water above the nozzle, m (negative: the nozzle is above the tank's water). */
  readonly head: number;
  readonly speed: number;
  /** Top of an upward jet, m above the ground. */
  readonly top: number | null;
}

/** The steady jet from one nozzle. */
export function jetOf(nozzle: Nozzle, pipe: PipeChoice, tank: number): Jet | null {
  if (pipe === "cap") return null;
  const head = tank - nozzle.base;
  const loss = PIPE_LOSS[pipe];
  const speed = calculateJetSpeed(head, loss);
  return { head, speed, top: nozzle.aim === "up" ? nozzle.base + calculateJetRise(head, loss) : null };
}

/** Where an angled jet comes down to height `level`, m (x from the tank), or null if it doesn't. */
export function landingAt(nozzle: Nozzle, jet: Jet, level: number): number | null {
  if (nozzle.aim === "up" || jet.speed <= 0) return null;
  const reach = calculateJetReach(jet.speed, ANGLED, nozzle.base - level);
  if (reach === null) return null;
  return nozzle.x + (nozzle.aim === "right" ? reach : -reach);
}

export interface ParkJudgement {
  readonly ok: boolean;
  /** One line per target: done or not. */
  readonly met: readonly boolean[];
  readonly problem: string | null;
}

export function judgePark(level: number, tank: number, pipes: readonly PipeChoice[]): ParkJudgement {
  const park = parkOf(level);
  const jets = park.nozzles.map((nozzle, index) => jetOf(nozzle, pipes[index] ?? "cap", tank));
  let problem: string | null = null;
  const met = park.targets.map((target) => {
    if (target.kind === "bell" || target.kind === "nest") {
      const jet = jets[target.nozzle];
      const reached = jet?.top !== null && jet?.top !== undefined && jet.speed > 0 && jet.top >= target.height - EPSILON;
      if (target.kind === "bell") {
        if (!reached) problem ??= jet && jet.speed > 0 ? `The jet stopped at ${(jet.top ?? 0).toFixed(1)} m: the bell is at ${target.height} m.` : jet ? "No water comes out: that nozzle is higher than the tank's water!" : "That fountain is capped. Give it a pipe!";
        return reached;
      }
      if (reached) problem ??= `Oh no, the nest at ${target.height} m got soaked! The jet reached ${(jet?.top ?? 0).toFixed(1)} m.`;
      return !reached;
    }
    if (target.kind === "visitor") {
      const landings = park.nozzles.map((nozzle, index) => (jets[index] ? landingAt(nozzle, jets[index] as Jet, target.base) : null));
      const hit = landings.some((x) => x !== null && Math.abs(x - target.x) <= SPLASH_REACH + EPSILON);
      if (!hit) {
        const near = landings.filter((x): x is number => x !== null).sort((a, b) => Math.abs(a - target.x) - Math.abs(b - target.x))[0];
        problem ??= near === undefined ? `No spout is splashing ${target.name}.` : `The water landed ${Math.abs(near - target.x).toFixed(1)} m ${near < target.x ? "before" : "past"} ${target.name}.`;
      }
      return hit;
    }
    const wet = park.nozzles.some((nozzle, index) => {
      const jet = jets[index];
      const x = jet ? landingAt(nozzle, jet, 0) : null;
      return x !== null && x >= target.from && x <= target.to;
    });
    if (wet) problem ??= "Splash! The picnic got soaked. Close that spout, or give it less push.";
    return !wet;
  });
  return { ok: met.every(Boolean), met, problem };
}

/** Every winning tank height (with any pipes), for the guess and the hints. */
export function winningTanks(level: number): number[] {
  const park = parkOf(level);
  const heights: number[] = [];
  const combos = PIPE_ORDER.length ** park.nozzles.length;
  for (let tank = TANK_MIN; tank <= TANK_MAX + 1e-9; tank += TANK_STEP) {
    for (let code = 0; code < combos; code += 1) {
      const pipes = park.nozzles.map((_, index) => PIPE_ORDER[Math.floor(code / PIPE_ORDER.length ** index) % PIPE_ORDER.length] as PipeChoice);
      if (judgePark(level, tank, pipes).ok) {
        heights.push(tank);
        break;
      }
    }
  }
  return heights;
}

export interface ParkState {
  /** The pressure case on the last levels, else null. */
  readonly lab: CaseState | null;
  readonly tank: number;
  readonly pipes: readonly PipeChoice[];
  readonly selected: number;
  readonly dragging: boolean;
  readonly phase: "editing" | "flowing" | "showing";
  readonly timer: number;
  readonly tries: number;
  readonly judgement: ParkJudgement | null;
  readonly won: boolean;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** The pressure case at this level, or null on the fountain levels. */
export const caseOf = (level: number): PressureCase | null => PRESSURE_CASES[level - PARKS.length] ?? null;

export function createPark(level: number): ParkState {
  const park = parkOf(level);
  const found = caseOf(level);
  return { lab: found && createCase(found), tank: park.startTank, pipes: [...park.startPipes], selected: 0, dragging: false, phase: "editing", timer: 0, tries: 0, judgement: null, won: false, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: ParkState["events"], effect: SoundEffect): ParkState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const TANK_X = 1;
export const tankY = (tank: number) => toStage(0, tank).y;
export const tankAtY = (y: number) => Math.min(TANK_MAX, Math.max(TANK_MIN, Math.round((GROUND_Y - y) / PX_PER_M / TANK_STEP) * TANK_STEP));
export const nozzleSpot = (nozzle: Nozzle) => toStage(nozzle.x, nozzle.base);
export const nextPipe = (pipe: PipeChoice): PipeChoice => PIPE_ORDER[(PIPE_ORDER.indexOf(pipe) + 1) % PIPE_ORDER.length] as PipeChoice;

export function stepPark(state: ParkState, input: ArcadeInput, dt: number, level: number): ParkState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "open");
    const events = tested ? addEvent(state.events, next.judged!.ok ? "win" : "splash") : state.events;
    return { ...state, lab: next, events, time: state.time + dt, fx: stepParticles(state.fx, dt, 400, 0.5) };
  }
  const park = parkOf(level);
  let { tank, pipes, selected, dragging, phase, timer, tries, judgement, won, events, fx, emissions } = state;
  const time = state.time + dt;
  const pointer = input.pointer;
  if (phase === "editing") {
    const before = { tank, pipes };
    if (input.pressed.has("raise")) tank = Math.min(TANK_MAX, tank + TANK_STEP);
    if (input.pressed.has("lower")) tank = Math.max(TANK_MIN, tank - TANK_STEP);
    if (input.pressed.has("next")) selected = (selected + 1) % park.nozzles.length;
    if (input.pressed.has("cycle")) pipes = pipes.map((pipe, index) => (index === selected ? nextPipe(pipe) : pipe));
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const tankSpot = toStage(TANK_X, tank);
      if (Math.abs(pointer.x - tankSpot.x) < 70 && pointer.y > tankSpot.y - 60 && pointer.y < GROUND_Y) dragging = true;
      const hit = park.nozzles.findIndex((nozzle) => Math.hypot(pointer.x - nozzleSpot(nozzle).x, pointer.y - nozzleSpot(nozzle).y + 10) < 40);
      if (hit >= 0 && !dragging) {
        selected = hit;
        pipes = pipes.map((pipe, index) => (index === hit ? nextPipe(pipe) : pipe));
      }
    }
    if (dragging && pointer?.down) tank = tankAtY(pointer.y);
    if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
    if (tank !== before.tank || pipes !== before.pipes) {
      events = addEvent(events, "tap");
      judgement = null;
    }
    if (input.pressed.has("open") && tries < TRIES) {
      phase = "flowing";
      timer = 0;
      tries += 1;
      dragging = false;
      events = addEvent(events, "whoosh");
    }
  } else if (phase === "flowing") {
    timer += dt;
    if (timer >= FLOW_SECONDS) {
      judgement = judgePark(level, tank, pipes);
      won = judgement.ok;
      phase = "showing";
      timer = 0;
      events = addEvent(events, won ? "catch" : "splash");
      if (won) {
        emissions += 1;
        fx = emitParticles(fx, { x: 480, y: 200, count: 26, speed: 240, spread: Math.PI * 2, life: 1.4, size: 8, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
      }
    }
  } else if (phase === "showing" && !won) {
    timer += dt;
    if (timer >= SHOW_SECONDS) {
      phase = "editing";
      timer = 0;
    }
  }
  // Spray where the jets end.
  if (phase !== "editing" && Math.floor(time * 12) !== Math.floor(state.time * 12)) {
    park.nozzles.forEach((nozzle, index) => {
      const jet = jetOf(nozzle, pipes[index] ?? "cap", tank);
      if (!jet || jet.speed <= 0) return;
      const end = nozzle.aim === "up" ? toStage(nozzle.x, jet.top ?? nozzle.base) : toStage(landingAt(nozzle, jet, 0) ?? nozzle.x, 0);
      emissions += 1;
      fx = emitParticles(fx, { x: end.x, y: end.y, count: 4, speed: 90, direction: -Math.PI / 2, spread: 2.4, life: 0.6, size: 4, colours: ["#bfe9ff", "#ffffff"], shape: "bubble" }, createRandom(emissions * 31 + index));
    });
  }
  return { lab: null, tank, pipes, selected, dragging, phase, timer, tries, judgement, won, time, fx: stepParticles(fx, dt, 400, 0.5), emissions, events };
}

function verdict(state: ParkState, level: number) {
  if (state.lab) return caseVerdict(caseOf(level)!, state.lab);
  if (state.won) return { status: "won" as const, message: `Splashtastic! Every jet did its job with the tank at ${state.tank} m.` };
  const problem = state.judgement?.problem ?? null;
  if (state.tries >= TRIES && state.phase === "editing") return { status: "lost" as const, message: `The park closed for today. ${problem ?? ""}`.trim() };
  if (state.phase === "flowing") return { status: "playing" as const, message: "Valve open… here comes the water!" };
  if (problem) return { status: "playing" as const, message: problem };
  return { status: "playing" as const, message: parkOf(level).goal };
}

export const splashFountainPark: ArcadeRules<ParkState> = {
  id: "splash-fountain-park",
  title: "Splash Fountain Park",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the tank up or down. Tap a fountain to change its pipe: capped, wide or narrow. Then press Open valve. Keys: Up and Down move the tank, N picks a fountain, F changes its pipe, Space opens the valve. On the pressure levels drag up or down (arrow keys), then test.",
  levels: [...PARKS, ...PRESSURE_CASES].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "raise", label: "Raise tank", keys: ["ArrowUp", "w", "W"] },
    { id: "lower", label: "Lower tank", keys: ["ArrowDown", "s", "S"] },
    { id: "next", label: "Next fountain", keys: ["n", "N"] },
    { id: "less", label: "A little less", keys: ["ArrowLeft"], hold: true },
    { id: "more", label: "A little more", keys: ["ArrowRight"], hold: true },
    { id: "cycle", label: "Change pipe", keys: ["f", "F"] },
    { id: "open", label: "Open valve", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    applies: (level) => !caseOf(level),
    prompt: "How high should the tank's water be? Tap that height on the tank tower.",
    start: toStage(TANK_X, 6),
    goodWithin: 30,
    answer: (_state, level) => {
      const heights = winningTanks(level);
      const middle = heights.length ? ((heights[0] as number) + (heights[heights.length - 1] as number)) / 2 : parkOf(level).startTank;
      return toStage(TANK_X, middle);
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPark,
  step: stepPark,
  verdict,
  stars: (state, _level, goodGuess) => state.lab ? caseStars(state.lab) : Math.min(3, (state.tries === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    if (state.lab) return { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES };
    const park = parkOf(level);
    return {
      lives: TRIES - state.tries,
      maxLives: TRIES,
      goal: { done: state.judgement ? state.judgement.met.filter(Boolean).length : 0, total: park.targets.length, label: "Jobs done" },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const park = parkOf(level);
    const nozzles = park.nozzles
      .map((nozzle, index) => `fountain ${index + 1} at ${nozzle.x} metres${nozzle.base ? ` on a ${nozzle.base} metre hill` : ""}, pointing ${nozzle.aim}, ${state.pipes[index]}`)
      .join("; ");
    const targets = park.targets
      .map((target) =>
        target.kind === "bell" ? `a bell ${target.height} metres up over fountain ${target.nozzle + 1}` : target.kind === "nest" ? `a nest ${target.height} metres up over fountain ${target.nozzle + 1}` : target.kind === "visitor" ? `${target.name} at ${target.x} metres` : `a picnic from ${target.from} to ${target.to} metres`,
      )
      .join(", ");
    return `Tank water ${state.tank} metres up. ${nozzles}. Targets: ${targets}. ${TRIES - state.tries} tries left.`;
  },
  science: {
    idea: "Water pressure grows the deeper you go below the surface. So the higher the tank, the harder the water pushes at each fountain, and the faster it shoots out. A perfect jet straight up climbs right back to the tank's own water level; a narrow pipe wastes some of the push.",
    formula: "Pressure P = ρ g h.  Torricelli: v = √(2 g h).  With a pipe loss K: v = √(2 g h / (1 + K)).  Jet up rises h / (1 + K); a 45° jet lands 2h / (1 + K) away on level ground.",
    explain: (state, level) => {
      if (state.lab) return caseOf(level)!.explain(state.lab.tune.values.value);
      const park = parkOf(level);
      const items = [{ label: "Tank water", value: `${state.tank} m above the ground` }];
      park.nozzles.forEach((nozzle, index) => {
        const pipe = state.pipes[index] ?? "cap";
        const head = state.tank - nozzle.base;
        if (pipe === "cap") {
          items.push({ label: `Fountain ${index + 1}`, value: "capped" });
          return;
        }
        const jet = jetOf(nozzle, pipe, state.tank) as Jet;
        const where = nozzle.aim === "up" ? `rises to ${(jet.top ?? 0).toFixed(2)} m` : `lands at ${(landingAt(nozzle, jet, 0) ?? nozzle.x).toFixed(1)} m`;
        items.push({ label: `Fountain ${index + 1} (${pipe})`, value: head > 0 ? `${head.toFixed(2)} m below the water: ${(calculateGaugePressure(head, FRESH_WATER_DENSITY) / 1000).toFixed(0)} kPa, ${jet.speed.toFixed(1)} m/s, ${where}` : "above the tank's water: no flow" });
      });
      const heights = winningTanks(level);
      if (heights.length) items.push({ label: "Tank heights that can win", value: `${heights[0]}–${heights[heights.length - 1]} m` });
      return items;
    },
    assumptions: "The tank is big, so its level hardly drops while the fountains run. Wide pipes are treated as perfect (K = 0); a narrow pipe has K = 1, so it keeps half the head (real losses depend a little on the flow speed). There is no air drag on the jets and they don't break into spray. Slanted spouts point 45° up. A visitor is splashed if the jet comes down within 0.6 m of them. 1 m in the park is 22 px. The pressure levels use still water of uniform density (sea 1025, fresh 1000 kg/m³) and take the window's force at its centre.",
  },
};
