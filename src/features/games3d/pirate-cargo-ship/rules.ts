import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { FLOAT_CASES, type FloatCase } from "./floating";
import { BARGE, SHIP, hullCondition, type Hull, type Load } from "./hulls";

/**
 * Pirate Cargo Ship (ROADMAP tasks 308, 309). Drag along the deck to choose where the next piece goes and load it:
 * every piece makes the ship sit deeper, and one off the middle tips it. Levels 11–20 are Ship Designer's river barge,
 * where you also choose the crates; the last three are Floating Challenge's.
 */
export const CAPSIZE = 15;
export const MIN_FREEBOARD = 0.3;
export const BARGE_HEEL = 5;

type Item = Omit<Load, "offset">;
const GOLD: Item = { name: "Gold chest", tonnes: 6, colour: "#f2b705" };
const CANNON: Item = { name: "Cannon", tonnes: 4, colour: "#495057" };
const BARREL: Item = { name: "Rum barrel", tonnes: 2, colour: "#a0522d" };
const BIG_GOLD: Item = { name: "Royal treasure", tonnes: 12, colour: "#ffd43b" };
export const CRATES: readonly Item[] = Object.freeze([
  { name: "Small crate", tonnes: 5, colour: "#e8a24a" },
  { name: "Big crate", tonnes: 10, colour: "#d0702a" },
  { name: "Huge crate", tonnes: 15, colour: "#a85b2a" },
]);

export interface Voyage {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hull: Hull;
  /** The cargo in order, or none where you pick crates up to a target. */
  readonly cargo: readonly Item[] | null;
  readonly targetTonnes: number;
  readonly maxHeel: number;
  readonly storm: boolean;
}

const sail = (n: number, title: string, goal: string, cargo: readonly Item[], maxHeel: number, storm = false): Voyage => ({ id: `voyage-${n}`, title, goal, hull: SHIP, cargo, targetTonnes: cargo.reduce((sum, item) => sum + item.tonnes, 0), maxHeel, storm });
const barge = (n: number, title: string, goal: string, targetTonnes: number): Voyage => ({ id: `cargo-${n}`, title, goal, hull: BARGE, cargo: null, targetTonnes, maxHeel: BARGE_HEEL, storm: false });

export const VOYAGES: readonly Voyage[] = Object.freeze([
  sail(1, "Calm harbour", "Load all the cargo and keep the ship within 5° of upright.", [GOLD, GOLD, BARREL, BARREL], 5),
  sail(2, "Cannon day", "Load one at a time. The ship must never tip past 15°, and end within 4°.", [CANNON, GOLD, CANNON, BARREL, BARREL, GOLD], 4),
  sail(3, "Storm coming!", "The royal treasure is heavy and the ship must end within 2° of upright.", [BIG_GOLD, GOLD, GOLD, CANNON, CANNON, BARREL], 2, true),
  sail(4, "Barrel run", "Six rum barrels. Spread them so the ship ends within 3° of upright.", [BARREL, BARREL, BARREL, BARREL, BARREL, BARREL], 3),
  sail(5, "Golden hold", "The royal treasure and three gold chests. End within 3°.", [BIG_GOLD, GOLD, GOLD, GOLD], 3),
  sail(6, "Cannon balance", "A heavy cannon far out tips the ship a lot! End within 3°.", [CANNON, CANNON, BARREL, GOLD, BARREL], 3),
  sail(7, "Squall", "A squall is coming! End within 2° of upright.", [GOLD, CANNON, BARREL, GOLD, CANNON], 2, true),
  sail(8, "Heavy load", "Two royal treasures and two cannons: the heaviest cargo yet.", [BIG_GOLD, BIG_GOLD, CANNON, CANNON], 3),
  sail(9, "Long voyage", "Eight pieces of cargo for a long voyage. End within 2°.", [GOLD, BARREL, CANNON, GOLD, BARREL, CANNON, GOLD, BARREL], 2),
  sail(10, "Treasure storm", "Two royal treasures in a storm. End within 1.5° of upright!", [BIG_GOLD, CANNON, GOLD, BIG_GOLD, CANNON, GOLD], 1.5, true),
  barge(1, "First cargo", "River barge: load 30 t of crates, within 5° of upright.", 30),
  barge(2, "A full deck", "Load 80 t. Spread the crates so the barge stays level.", 80),
  barge(3, "Heavy and high", "Load 120 t. Crates on deck raise the centre of gravity, so stability shrinks.", 120),
  barge(4, "Light load", "Load 20 t without tipping more than 5°.", 20),
  barge(5, "Half full", "Load 50 t, keeping the barge level.", 50),
  barge(6, "Sixty tonnes", "Load 60 t. Spread the crates out.", 60),
  barge(7, "Getting heavy", "Load 100 t. The barge sits lower and lower.", 100),
  barge(8, "Ninety tonnes", "Load 90 t, with as few crates as you can.", 90),
  barge(9, "Big order", "Load 110 t. Keep watching the lean.", 110),
  barge(10, "Maximum load", "Load 130 t: nearly all the barge can carry with its deck above water.", 130),
]);

export const voyageOf = (level: number): Voyage => VOYAGES[Math.min(VOYAGES.length - 1, Math.max(0, level))] as Voyage;
export const caseOf = (level: number): FloatCase | null => FLOAT_CASES[level - VOYAGES.length] ?? null;

/** Stage layout: metres across the deck become pixels around the middle. */
export const DECK = Object.freeze({ x: 480, pixelsPerMetre: 70, waterY: 360 });
export const CRATE_SPOTS = Object.freeze(CRATES.map((_, index) => ({ x: 110 + index * 100, y: 480 })));
export const reachOf = (hull: Hull) => Math.floor((hull.beam / 2) * 10 - 2) / 10;

export interface PirateState {
  readonly lab: CaseState | null;
  readonly placed: readonly Load[];
  /** Where the next piece goes, m. */
  readonly aim: number;
  readonly crate: number;
  readonly dragging: boolean;
  readonly holdFor: number;
  /** Drawn lean, easing toward the balance angle. */
  readonly shownHeel: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createPirate(level: number): PirateState {
  const found = caseOf(level);
  return { lab: found && createCase(found), placed: [], aim: 0, crate: 0, dragging: false, holdFor: 0, shownHeel: 0, time: 0, fx: [], events: [] };
}

export const nextItem = (voyage: Voyage, state: PirateState): Item | null => (voyage.cargo ? (voyage.cargo[state.placed.length] ?? null) : CRATES[state.crate]!);

export function stepPirate(state: PirateState, input: ArcadeInput, dt: number, level: number): PirateState {
  const time = state.time + dt;
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "load");
    return { ...state, lab: next, time, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "splash") : state.events };
  }
  const voyage = voyageOf(level);
  if (verdict(state, level).status !== "playing") return { ...state, time, fx: stepParticles(state.fx, dt, 300, 0.5) };
  let { placed, aim, crate, dragging, holdFor, events, fx } = state;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const pile = voyage.cargo ? -1 : CRATE_SPOTS.findIndex((spot) => Math.hypot(pointer.x - spot.x, pointer.y - spot.y) < 48);
    if (pile >= 0) crate = pile;
    else dragging = true;
  }
  if (!pointer?.down) dragging = false;
  const reach = reachOf(voyage.hull);
  const clamp = (value: number) => Math.round(Math.min(reach, Math.max(-reach, value)) * 10) / 10;
  if (dragging && pointer) aim = clamp((pointer.x - DECK.x) / DECK.pixelsPerMetre);
  const nudge = (input.held.has("more") ? 1 : 0) - (input.held.has("less") ? 1 : 0);
  if (nudge) aim = clamp(aim + nudge * holdSteps(holdFor, dt, 3) * 0.1);
  holdFor = nudge ? holdFor + dt : 0;
  if (!voyage.cargo && input.pressed.has("up")) crate = Math.min(CRATES.length - 1, crate + 1);
  if (!voyage.cargo && input.pressed.has("down")) crate = Math.max(0, crate - 1);
  const item = nextItem(voyage, { ...state, placed, crate });
  if (input.pressed.has("load") && item) {
    placed = [...placed, { ...item, offset: aim }];
    events = addSound(events, "bounce");
    fx = emitParticles(fx, { x: DECK.x + aim * DECK.pixelsPerMetre, y: DECK.waterY - 60, count: 8, speed: 90, life: 0.5, size: 5, colours: [item.colour, "#ffffff"], shape: "spark" }, createRandom(placed.length * 7919 + level));
  }
  if (input.pressed.has("unload") && placed.length) {
    placed = placed.slice(0, -1);
    events = addSound(events, "tap");
  }
  const heel = hullCondition(voyage.hull, placed).heel;
  const shownHeel = state.shownHeel + (Math.max(-40, Math.min(40, heel)) - state.shownHeel) * Math.min(1, dt * 3);
  const next = { lab: null, placed, aim, crate, dragging, holdFor, shownHeel, time, fx: stepParticles(fx, dt, 300, 0.5), events };
  const status = verdict(next, level).status;
  return status === "playing" || placed === state.placed ? next : { ...next, events: addSound(next.events, status === "won" ? "win" : "splash") };
}

function verdict(state: PirateState, level: number) {
  if (state.lab) return caseVerdict(caseOf(level)!, state.lab);
  const voyage = voyageOf(level);
  const condition = hullCondition(voyage.hull, state.placed);
  const lean = Math.abs(condition.heel);
  if (condition.freeboard < 0) return { status: "lost" as const, message: "Glug glug! Water poured over the deck." };
  if (condition.gm <= 0 || lean > CAPSIZE) return { status: "lost" as const, message: `It rolled past ${CAPSIZE}° and capsized! Balance the load as you go.` };
  const loaded = voyage.cargo ? state.placed.length >= voyage.cargo.length : condition.cargoTonnes >= voyage.targetTonnes;
  if (loaded && lean <= voyage.maxHeel && condition.freeboard >= MIN_FREEBOARD) return { status: "won" as const, message: `All aboard and upright (${lean.toFixed(1)}°)! Set sail!` };
  if (loaded) return { status: "playing" as const, message: `Everything is aboard, but it leans ${lean.toFixed(1)}°. Unload and rebalance to within ${voyage.maxHeel}°.` };
  const item = nextItem(voyage, state)!;
  return { status: "playing" as const, message: `Next: ${item.name}, ${item.tonnes} t. Lean ${condition.heel.toFixed(1)}°.` };
}

export const pirateCargoShip: ArcadeRules<PirateState> = {
  id: "pirate-cargo-ship",
  title: "Pirate Cargo Ship",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag along the deck to choose a spot, then press Load. On the river barge, tap a crate pile to choose its size. Keys: ← → move the spot, ↑ ↓ crate size, Space loads, U unloads. On the floating levels drag (arrow keys), then Load drops it in.",
  levels: [...VOYAGES, ...FLOAT_CASES].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "less", label: "Left", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "more", label: "Right", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "down", label: "Smaller crate", keys: ["ArrowDown"] },
    { id: "up", label: "Bigger crate", keys: ["ArrowUp"] },
    { id: "unload", label: "Unload", keys: ["u", "U"], touchButton: true },
    { id: "load", label: "Load", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPirate,
  step: stepPirate,
  verdict,
  stars: (state, level) => {
    if (state.lab) return caseStars(state.lab);
    const lean = Math.abs(hullCondition(voyageOf(level).hull, state.placed).heel);
    return lean <= (voyageOf(level).cargo ? 0.5 : 1) ? 3 : lean <= (voyageOf(level).cargo ? 1.5 : 3) ? 2 : 1;
  },
  hud: (state, level) => {
    if (state.lab) return { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES };
    const voyage = voyageOf(level);
    return { goal: { done: Math.min(voyage.targetTonnes, hullCondition(voyage.hull, state.placed).cargoTonnes), total: voyage.targetTonnes, label: "Tonnes" } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const voyage = voyageOf(level);
    const condition = hullCondition(voyage.hull, state.placed);
    const item = nextItem(voyage, state);
    return `${state.placed.length} pieces aboard, ${condition.cargoTonnes} tonnes. It leans ${condition.heel.toFixed(1)} degrees with ${condition.freeboard.toFixed(2)} metres of hull above the water. ${item ? `The next, a ${item.name} of ${item.tonnes} tonnes, will go ${state.aim.toFixed(1)} metres from the middle.` : ""}`;
  },
  science: {
    idea: "A ship floats because it pushes aside its own weight of water (Archimedes), so every piece of cargo makes it sit deeper. Cargo off the middle tips it towards that side until the water pushing up on the lower side balances it.",
    formula: "Draft d = m / (ρ l w).  GM = d/2 + w²/(12d) − KG.  Lean tan φ = m x / (Δ · GM).  Part under water = ρ_thing / ρ_water.",
    explain: (state, level) => {
      if (state.lab) return caseOf(level)!.explain(state.lab.tune.values.value);
      const voyage = voyageOf(level);
      const condition = hullCondition(voyage.hull, state.placed);
      return [
        { label: "Cargo", value: `${condition.cargoTonnes} t` },
        { label: "Draft (depth under water)", value: `${condition.draft.toFixed(2)} m` },
        { label: "Hull above water", value: `${condition.freeboard.toFixed(2)} m` },
        { label: "Metacentric height GM", value: `${condition.gm.toFixed(2)} m` },
        { label: "Lean", value: `${condition.heel.toFixed(1)}° (allowed ${voyage.maxHeel}°)` },
      ];
    },
    assumptions: "Box-shaped hulls in still water: the ship 24 × 5.5 × 3 m of 60 t in sea water, the barge 20 × 6 × 2.5 m of 40 t in fresh water, cargo centres 0.5 m above the deck, and the small-angle lean formula. Waves are drawn but not simulated. The floating things stay upright and surface tension is ignored.",
  },
};
