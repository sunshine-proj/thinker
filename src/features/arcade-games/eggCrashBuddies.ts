import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { calculateCrash, kmhToMs, type CrashResult, type Restraints } from "../../physics/mechanics";

/**
 * Egg Crash Buddies (ROADMAP task 210). Fit the test car with a crumple zone, seatbelts and an airbag, then crash it
 * into the wall. Every egg must lose all its momentum (the impulse m v is fixed); the parts only make that happen over
 * a longer distance and time, so the force F = m v / Δt = m v² / (2 d) is smaller (src/physics/mechanics/crashSafety.ts).
 * An egg cracks when the force is bigger than it can take.
 */

export interface EggKind {
  readonly name: string;
  readonly mass: number;
  /** Average force the shell can take, N. */
  readonly strength: number;
  readonly size: number;
}

export const EGGS = Object.freeze({
  quail: { name: "Quail egg", mass: 0.012, strength: 12, size: 14 },
  chicken: { name: "Chicken egg", mass: 0.06, strength: 30, size: 20 },
  goose: { name: "Goose egg", mass: 0.15, strength: 60, size: 26 },
  ostrich: { name: "Ostrich egg", mass: 1.4, strength: 400, size: 36 },
} satisfies Record<string, EggKind>);
export type EggId = keyof typeof EGGS;

export type CrumpleId = "none" | "short" | "medium" | "long";
export const CRUMPLE: Readonly<Record<CrumpleId, { readonly label: string; readonly length: number; readonly cost: number }>> = Object.freeze({
  none: { label: "Stiff bumper", length: 0.02, cost: 0 },
  short: { label: "Short crumple zone", length: 0.25, cost: 1 },
  medium: { label: "Medium crumple zone", length: 0.45, cost: 2 },
  long: { label: "Long crumple zone", length: 0.7, cost: 3 },
});
export const CRUMPLE_ORDER: readonly CrumpleId[] = Object.freeze(["none", "short", "medium", "long"]);
export const BELT_COST = 1;
export const AIRBAG_COST = 2;

export interface CarSetup {
  readonly crumple: CrumpleId;
  readonly seatbelt: boolean;
  readonly airbag: boolean;
}

export interface CrashTest {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly speedKmh: number;
  readonly eggs: readonly EggId[];
  readonly budget: number;
  /** Longest crumple zone this car has room for. */
  readonly maxCrumple: CrumpleId;
  readonly start: CarSetup;
}

const BARE: CarSetup = Object.freeze({ crumple: "none", seatbelt: false, airbag: false });

export const CRASH_TESTS: readonly CrashTest[] = Object.freeze([
  { id: "gentle-bump", title: "Gentle bump", goal: "Even a slow bump cracks an egg that hits the dashboard. Give it a seatbelt!", speedKmh: 20, eggs: ["chicken"], budget: 3, maxCrumple: "long", start: BARE },
  { id: "city-crash", title: "City crash", goal: "50 km/h. A seatbelt alone isn't enough now.", speedKmh: 50, eggs: ["chicken"], budget: 3, maxCrumple: "long", start: { crumple: "none", seatbelt: true, airbag: false } },
  { id: "tiny-car", title: "Tiny car", goal: "A tiny car with room for only a short crumple zone, and two eggs.", speedKmh: 50, eggs: ["chicken", "quail"], budget: 2, maxCrumple: "short", start: BARE },
  { id: "highway", title: "Highway", goal: "80 km/h! Choose parts that spread the stop over a longer distance.", speedKmh: 80, eggs: ["chicken"], budget: 3, maxCrumple: "long", start: { crumple: "short", seatbelt: true, airbag: false } },
  { id: "goose-on-board", title: "Goose on board", goal: "A heavy goose egg: more mass means more momentum to stop.", speedKmh: 60, eggs: ["goose"], budget: 2, maxCrumple: "long", start: { crumple: "none", seatbelt: false, airbag: true } },
  { id: "ostrich-express", title: "Ostrich express", goal: "An ostrich egg is strong, but it's a whopping 1.4 kg.", speedKmh: 70, eggs: ["ostrich"], budget: 4, maxCrumple: "long", start: { crumple: "medium", seatbelt: true, airbag: false } },
  { id: "full-car", title: "Full car", goal: "Three passengers at 90 km/h. Every egg must survive!", speedKmh: 90, eggs: ["chicken", "quail", "goose"], budget: 6, maxCrumple: "long", start: { crumple: "medium", seatbelt: true, airbag: false } },
  { id: "champion", title: "Crash-test champion", goal: "110 km/h, the hardest test. Is there any way to save the egg?", speedKmh: 110, eggs: ["chicken"], budget: 6, maxCrumple: "long", start: { crumple: "medium", seatbelt: true, airbag: true } },
]);

export const crashTestOf = (level: number): CrashTest => CRASH_TESTS[Math.min(CRASH_TESTS.length - 1, Math.max(0, level))] as CrashTest;
export const setupCost = (setup: CarSetup) => CRUMPLE[setup.crumple].cost + (setup.seatbelt ? BELT_COST : 0) + (setup.airbag ? AIRBAG_COST : 0);
export const restraintsOf = (setup: CarSetup): Restraints => ({ crumple: CRUMPLE[setup.crumple].length, seatbelt: setup.seatbelt, airbag: setup.airbag });

export interface EggOutcome {
  readonly egg: EggId;
  readonly crash: CrashResult;
  readonly cracked: boolean;
}

export function crashOutcome(level: number, setup: CarSetup): EggOutcome[] {
  const test = crashTestOf(level);
  const speed = kmhToMs(test.speedKmh);
  return test.eggs.map((egg) => {
    const crash = calculateCrash(EGGS[egg].mass, speed, restraintsOf(setup));
    return { egg, crash, cracked: crash.averageForce > EGGS[egg].strength };
  });
}

export const TRIES = 3;
const DRIVE_SECONDS = 1.2;
const CRUNCH_SECONDS = 1.6;

export interface EggState {
  readonly setup: CarSetup;
  readonly phase: "building" | "driving" | "crunch" | "done";
  readonly timer: number;
  readonly tries: number;
  readonly outcome: readonly EggOutcome[] | null;
  readonly won: boolean;
  readonly message: string | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createCrashTest(level: number): EggState {
  return { setup: { ...crashTestOf(level).start }, phase: "building", timer: 0, tries: 0, outcome: null, won: false, message: null, fx: [], emissions: 0, events: [] };
}

function addEvent(events: EggState["events"], effect: SoundEffect): EggState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

// Stage geometry.
const WALL_X = 740;
/** How far the car starts from the wall, px. */
const RUN_UP = 260;
const ROAD_Y = 440;
// Part buttons sit on the parked car: crumple zone at the front, seatbelt by the eggs, airbag at the dashboard.
export const SLOTS = Object.freeze({ crumple: { x: WALL_X - RUN_UP - 40, y: 370 }, seatbelt: { x: WALL_X - RUN_UP - 220, y: 240 }, airbag: { x: WALL_X - RUN_UP - 100, y: 240 } });
export const METER = Object.freeze({ x: 900, top: 110, bottom: 400 });
/** Log scale from 1 N (bottom) to 1000 N (top). */
export const meterY = (force: number) => METER.bottom - (Math.log10(Math.min(1000, Math.max(1, force))) / 3) * (METER.bottom - METER.top);

export function nextCrumple(level: number, current: CrumpleId): CrumpleId {
  const max = CRUMPLE_ORDER.indexOf(crashTestOf(level).maxCrumple);
  return CRUMPLE_ORDER[(CRUMPLE_ORDER.indexOf(current) + 1) % (max + 1)] as CrumpleId;
}

export function stepCrash(state: EggState, input: ArcadeInput, dt: number, level: number): EggState {
  const test = crashTestOf(level);
  let { setup, phase, timer, tries, outcome, won, message, fx, emissions, events } = state;
  if (phase === "building") {
    const pointer = input.pointer;
    const hit = (slot: { x: number; y: number }) => input.pressed.has(POINTER_DOWN) && pointer && Math.hypot(pointer.x - slot.x, pointer.y - slot.y) < 45;
    if (input.pressed.has("crumple") || hit(SLOTS.crumple)) setup = { ...setup, crumple: nextCrumple(level, setup.crumple) };
    if (input.pressed.has("seatbelt") || hit(SLOTS.seatbelt)) setup = { ...setup, seatbelt: !setup.seatbelt };
    if (input.pressed.has("airbag") || hit(SLOTS.airbag)) setup = { ...setup, airbag: !setup.airbag };
    if (setup !== state.setup) {
      events = addEvent(events, "tap");
      message = setupCost(setup) > test.budget ? `Over budget: ${setupCost(setup)} of ${test.budget} coins.` : null;
    }
    if (input.pressed.has("crash") && tries < TRIES) {
      if (setupCost(setup) > test.budget) message = `Over budget: ${setupCost(setup)} of ${test.budget} coins. Take a part off.`;
      else {
        phase = "driving";
        timer = 0;
        tries += 1;
        outcome = crashOutcome(level, setup);
        events = addEvent(events, "whoosh");
      }
    }
  } else if (phase === "driving") {
    timer += dt;
    if (timer >= DRIVE_SECONDS) {
      phase = "crunch";
      timer = 0;
      events = addEvent(events, "bounce");
      emissions += 1;
      fx = emitParticles(fx, { x: WALL_X - 10, y: ROAD_Y - 60, count: 22, speed: 200, direction: Math.PI, spread: 2, life: 0.8, size: 6, colours: ["#c9d1e0", "#ffd23f", "#8fa3c8"], shape: "spark" }, createRandom(emissions * 7919 + level));
    }
  } else if (phase === "crunch") {
    timer += dt;
    if (timer >= CRUNCH_SECONDS && outcome) {
      won = outcome.every((o) => !o.cracked);
      phase = "done";
      timer = 0;
      const cracked = outcome.filter((o) => o.cracked);
      message = won
        ? `Every egg survived! The ${EGGS[outcome[0]!.egg].name.toLowerCase()} felt ${outcome[0]!.crash.averageForce.toFixed(1)} N over ${(outcome[0]!.crash.stoppingTime * 1000).toFixed(0)} ms.`
        : `Crack! The ${EGGS[cracked[0]!.egg].name.toLowerCase()} felt ${cracked[0]!.crash.averageForce.toFixed(0)} N: it can take ${EGGS[cracked[0]!.egg].strength} N. ${cracked[0]!.crash.stoppingDistance < 0.05 ? "It hit the hard dashboard." : "Stop it over a longer distance."}`;
      events = addEvent(events, won ? "win" : "lose");
      if (!won) {
        emissions += 1;
        fx = emitParticles(fx, { x: 470, y: 300, count: 18, speed: 160, spread: Math.PI * 2, life: 0.9, size: 6, colours: ["#ffd23f", "#fff6d8"], shape: "dot" }, createRandom(emissions * 31 + level));
      }
    }
  } else if (phase === "done" && !won) {
    timer += dt;
    if (timer >= 1.8 && tries < TRIES) {
      phase = "building";
      timer = 0;
    }
  }
  return { setup, phase, timer, tries, outcome, won, message, fx: stepParticles(fx, dt, 400, 0.5), emissions, events };
}

function verdict(state: EggState, level: number) {
  const test = crashTestOf(level);
  if (state.won) return { status: "won" as const, message: state.message ?? "All safe!" };
  if (state.phase === "done" && state.tries >= TRIES && state.timer >= 1.8) return { status: "lost" as const, message: `Out of test cars. ${state.message ?? ""}`.trim() };
  if (state.phase === "driving" || state.phase === "crunch") return { status: "playing" as const, message: `Crash test at ${test.speedKmh} km/h…` };
  return { status: "playing" as const, message: state.message ?? test.goal };
}

// ---------- drawing ----------

function drawEgg(context: CanvasRenderingContext2D, x: number, y: number, size: number, cracked: boolean): void {
  context.fillStyle = "#fff6d8";
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(x, y, size * 0.72, size, 0, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(x - size * 0.25, y - size * 0.2, 2.5, 0, 2 * Math.PI);
  context.arc(x + size * 0.25, y - size * 0.2, 2.5, 0, 2 * Math.PI);
  context.fill();
  context.beginPath();
  if (cracked) {
    context.moveTo(x - size * 0.7, y);
    context.lineTo(x - size * 0.3, y - size * 0.15);
    context.lineTo(x, y + size * 0.1);
    context.lineTo(x + size * 0.3, y - size * 0.15);
    context.lineTo(x + size * 0.7, y);
  } else context.arc(x, y + size * 0.15, size * 0.25, 0.1 * Math.PI, 0.9 * Math.PI);
  context.stroke();
}

function drawCrash(context: CanvasRenderingContext2D, state: EggState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const test = crashTestOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: ROAD_Y, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#5b6278";
  context.fillRect(0, ROAD_Y, STAGE_WIDTH, STAGE_HEIGHT - ROAD_Y);
  context.fillStyle = "#ffd23f";
  for (let x = 20; x < WALL_X; x += 80) context.fillRect(x, ROAD_Y + 40, 40, 6);
  // Concrete test wall.
  context.fillStyle = "#c9d1e0";
  context.fillRect(WALL_X, 180, 50, ROAD_Y - 180);
  context.strokeStyle = "#8fa3c8";
  context.lineWidth = 2;
  for (let y = 200; y < ROAD_Y; y += 30) {
    context.beginPath();
    context.moveTo(WALL_X, y);
    context.lineTo(WALL_X + 50, y);
    context.stroke();
  }
  // Car: drives in, then its front crumples by the crumple length (drawn 200 px per metre).
  const crumplePx = state.phase === "crunch" || state.phase === "done" ? Math.min(1, state.phase === "done" ? 1 : state.timer / 0.25) * CRUMPLE[state.setup.crumple].length * 200 : 0;
  const front = state.phase === "building" ? WALL_X - RUN_UP : state.phase === "driving" ? WALL_X - RUN_UP * (1 - state.timer / DRIVE_SECONDS) : WALL_X;
  const carBack = front - 330 + crumplePx;
  context.fillStyle = "#3f7fd1";
  context.beginPath();
  context.roundRect(carBack, ROAD_Y - 110, front - carBack, 80, 16);
  context.fill();
  context.fillStyle = "#bfe9ff";
  context.beginPath();
  context.roundRect(carBack + 60, ROAD_Y - 160, 150, 56, 14);
  context.fill();
  context.fillStyle = "#1d2440";
  for (const wx of [carBack + 60, front - 70]) {
    context.beginPath();
    context.arc(wx, ROAD_Y - 26, 24, 0, 2 * Math.PI);
    context.fill();
  }
  // Crumple zone at the front, drawn as a concertina.
  const zone = CRUMPLE[state.setup.crumple].length * 200 - crumplePx;
  if (state.setup.crumple !== "none") {
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 3;
    context.beginPath();
    const z0 = front - Math.max(8, zone);
    for (let i = 0; i <= 8; i += 1) context.lineTo(z0 + (i / 8) * Math.max(8, zone), ROAD_Y - 100 + (i % 2) * 60);
    context.stroke();
  }
  // Eggs in their seats.
  const shake = state.phase === "crunch" && !frame.reducedMotion ? Math.sin(state.timer * 60) * 4 * Math.exp(-state.timer * 4) : 0;
  test.eggs.forEach((egg, i) => {
    const x = carBack + 110 + i * 46 + shake;
    const y = ROAD_Y - 130;
    const cracked = (state.phase === "done" || (state.phase === "crunch" && state.timer > 0.3)) && Boolean(state.outcome?.[i]?.cracked);
    drawEgg(context, x, y, EGGS[egg].size * 0.8, cracked);
    if (state.setup.seatbelt) {
      context.strokeStyle = "#ff6b5a";
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(x - 16, y - 18);
      context.lineTo(x + 14, y + 16);
      context.stroke();
    }
  });
  if (state.setup.airbag && (state.phase === "crunch" || state.phase === "done")) {
    context.fillStyle = "rgb(255 255 255 / 90%)";
    context.beginPath();
    context.ellipse(carBack + 230, ROAD_Y - 130, 34, 30, 0, 0, 2 * Math.PI);
    context.fill();
  }

  // Part slots (while building): tap to change.
  if (state.phase === "building") {
    const slot = (spot: { x: number; y: number }, text: string, on: boolean) => {
      context.fillStyle = on ? "#ffd23f" : "rgb(255 255 255 / 85%)";
      context.strokeStyle = "#1d2440";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(spot.x, spot.y, 26, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
      drawLabel(context, text, spot.x, spot.y - 42, "day");
    };
    slot(SLOTS.crumple, `${CRUMPLE[state.setup.crumple].label} (${CRUMPLE[state.setup.crumple].cost})`, state.setup.crumple !== "none");
    slot(SLOTS.seatbelt, state.setup.seatbelt ? `Seatbelt on (${BELT_COST})` : "No seatbelt", state.setup.seatbelt);
    slot(SLOTS.airbag, state.setup.airbag ? `Airbag (${AIRBAG_COST})` : "No airbag", state.setup.airbag);
  }
  drawLabel(context, `Budget ${setupCost(state.setup)} of ${test.budget} coins · ${test.speedKmh} km/h`, 250, 120, "day");

  // Force meter (log scale) with each egg's strength.
  context.fillStyle = "rgb(255 255 255 / 75%)";
  context.fillRect(METER.x - 18, METER.top, 36, METER.bottom - METER.top);
  context.fillStyle = "#1d2440";
  context.font = "700 11px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (const n of [1, 10, 100, 1000]) context.fillText(`${n} N`, METER.x - 22, meterY(n));
  test.eggs.forEach((egg, i) => {
    const y = meterY(EGGS[egg].strength);
    context.strokeStyle = "#e2463b";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(METER.x - 18, y);
    context.lineTo(METER.x + 18, y);
    context.stroke();
    if (i === 0) drawLabel(context, "cracks", METER.x, y - 16, "day");
  });
  if (state.outcome && state.phase !== "driving") {
    const fill = state.phase === "crunch" ? Math.min(1, state.timer / 0.6) : 1;
    state.outcome.forEach((o, i) => {
      const y = meterY(1 + (o.crash.averageForce - 1) * fill);
      context.fillStyle = o.cracked ? "#ff6b5a" : "#3ed6a5";
      context.fillRect(METER.x - 14 + i * 9, y, 8, METER.bottom - y);
    });
  }
  drawLabel(context, "Force on the egg", METER.x - 10, METER.bottom + 26, "day");
  drawParticles(context, state.fx);
  drawWrappedLabel(context, verdict(state, level).message, 440, 520, "day", 76);
  drawArt(context, characterPicture("pip", state.won ? "happy" : state.phase === "done" ? "oops" : "idle"), 70, 390, 70);
}

export const eggCrashBuddies: ArcadeGameDefinition<EggState> = {
  id: "egg-crash-buddies",
  title: "Egg Crash Buddies",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap the round part buttons on the car to change the crumple zone, seatbelt and airbag (watch the budget), then press Crash! Keys: 1 crumple zone, 2 seatbelt, 3 airbag, Space crashes.",
  levels: CRASH_TESTS.map((test) => ({ id: test.id, title: test.title, goal: test.goal })),
  actions: [
    { id: "crumple", label: "Crumple zone", keys: ["1"] },
    { id: "seatbelt", label: "Seatbelt", keys: ["2"] },
    { id: "airbag", label: "Airbag", keys: ["3"] },
    { id: "crash", label: "Crash!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "With the parts the car has now, how big a force will the first egg feel? Tap that height on the force meter.",
    start: { x: METER.x, y: (METER.top + METER.bottom) / 2 },
    goodWithin: 30,
    answer: (_state, level) => ({ x: METER.x, y: meterY((crashOutcome(level, crashTestOf(level).start)[0] as EggOutcome).crash.averageForce) }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createCrashTest,
  step: stepCrash,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.tries === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => ({ lives: TRIES - state.tries, maxLives: TRIES, meter: { label: "Budget", value: setupCost(state.setup) / crashTestOf(level).budget, text: `${setupCost(state.setup)} of ${crashTestOf(level).budget}` } }),
  draw: drawCrash,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const test = crashTestOf(level);
    return `Crash test at ${test.speedKmh} kilometres per hour with ${test.eggs.map((e) => EGGS[e].name.toLowerCase()).join(", ")}. ${CRUMPLE[state.setup.crumple].label}, ${state.setup.seatbelt ? "seatbelt on" : "no seatbelt"}, ${state.setup.airbag ? "airbag" : "no airbag"}. Cost ${setupCost(state.setup)} of ${test.budget} coins. ${TRIES - state.tries} test cars left.`;
  },
  science: {
    idea: "In a crash every egg has to lose all its momentum, whatever you do. Safety parts can't change that, but they make the stop happen over a longer distance and a longer time, so the force on the egg is much smaller. A seatbelt lets the egg slow down with the car's crumple zone instead of flying into the dashboard.",
    formula: "Impulse: F × Δt = m × Δv.  Stopping over distance d: Δt = 2d / v,  F = m v² / (2d).",
    explain: (state, level) => {
      const test = crashTestOf(level);
      const outcome = state.outcome ?? crashOutcome(level, state.setup);
      return [
        { label: "Speed", value: `${test.speedKmh} km/h = ${kmhToMs(test.speedKmh).toFixed(1)} m/s` },
        ...outcome.map((o) => ({
          label: EGGS[o.egg].name,
          value: `${EGGS[o.egg].mass * 1000} g; momentum ${o.crash.impulse.toFixed(2)} kg·m/s; stops over ${(o.crash.stoppingDistance * 100).toFixed(1)} cm in ${(o.crash.stoppingTime * 1000).toFixed(1)} ms; force ${o.crash.averageForce.toFixed(1)} N (cracks above ${EGGS[o.egg].strength} N)`,
        })),
      ];
    },
    assumptions: "Average forces at a steady deceleration (real crashes have short peaks that are higher). A belted egg stops over the crumple length plus 15 cm of belt stretch (plus 10 cm more with an airbag); an unbelted egg flies on until it hits the dashboard (5 mm of give) or the airbag (25 cm). The egg strengths are rough values for a shell squeezed end-on.",
  },
};
