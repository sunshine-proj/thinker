import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { stageDrag, dragged, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  PAIR_THRESHOLD_GEV,
  chargeThirdsOf,
  combineQuarks,
  drawPair,
  formatCharge,
  hadronContent,
  pairChances,
  type Flavour,
  type QuarkCard,
} from "../../../physics/quantum";
import { CASES, DETECTIVE_TRIES, createDetective, describeTrial, explainCase, stepDetective, type DetectiveCase, type DetectiveState } from "./detective";

/**
 * Particle Zoo (ROADMAP task 201). Smash particles in a mini collider: every collision makes one new quark and its
 * antiquark, and heavier quarks need more energy (src/physics/quantum/quarks.ts). Then build the particles on the
 * order from your quark cards. Only three quarks, three antiquarks, or a quark with an antiquark can stick
 * together, and their charges, in thirds, always add up to a whole number. Drag up and down on the collider to set
 * the collision energy. The last three levels, from Particle Detective, name particles by their curved tracks
 * (`detective.ts`).
 */

export interface ZooLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly orders: readonly string[];
  /** Collision energy available in all (GeV); each smash uses its own energy. */
  readonly power: number;
  readonly startEnergy: number;
}

export const ZOO_LEVELS: readonly ZooLevel[] = Object.freeze<ZooLevel[]>([
  { id: "first-proton", title: "First proton", goal: "Smash to collect quark cards, then put three in the bowl to build a proton (charge +1).", orders: ["proton"], power: 6, startEnergy: 0.5 },
  { id: "atom-heart", title: "The heart of an atom", goal: "Every atom's nucleus is made of protons and neutrons. Build one of each!", orders: ["proton", "neutron"], power: 8, startEnergy: 0.5 },
  { id: "pion-pair", title: "Pion pair", goal: "Pions are a quark with an ANTIquark. Build a π+ (charge +1) and a π− (charge −1).", orders: ["π+", "π−"], power: 4, startEnergy: 0.5 },
  { id: "double-charge", title: "Double charge", goal: "Build a particle with charge +2 and one with charge −1, from three quarks each.", orders: ["Δ++", "Δ−"], power: 8, startEnergy: 0.3 },
  { id: "strange-visitors", title: "Strange visitors", goal: "These need a strange quark. Strange pairs only appear above about 1 GeV!", orders: ["K+", "Λ"], power: 14, startEnergy: 0.5 },
  { id: "strange-cascade", title: "Strange cascade", goal: "The Ξ0 has TWO strange quarks and no charge.", orders: ["Ξ0"], power: 22, startEnergy: 0.5 },
  { id: "charmed", title: "Charmed, I'm sure", goal: "Charm quarks need about 3 GeV. Build a J/ψ and a D+.", orders: ["J/ψ", "D+"], power: 26, startEnergy: 1 },
  { id: "zoo-keeper", title: "Zoo keeper", goal: "Fill the whole zoo: proton, neutron, π+ and Λ.", orders: ["proton", "neutron", "π+", "Λ"], power: 18, startEnergy: 0.5 },
]);

export const zooLevelOf = (level: number): ZooLevel => ZOO_LEVELS[Math.min(ZOO_LEVELS.length - 1, Math.max(0, level))] as ZooLevel;

export const MIN_ENERGY = 0.1;
export const MAX_ENERGY = 12;
/** The energy gauge (log scale): it only shows the energy, which is set by dragging on the collider. */
export const DIAL = Object.freeze({ x: 44, top: 110, bottom: 330 });
export const dialY = (energy: number) => DIAL.bottom - (Math.log(energy / MIN_ENERGY) / Math.log(MAX_ENERGY / MIN_ENERGY)) * (DIAL.bottom - DIAL.top);
export const RING = Object.freeze({ x: 200, y: 215, r: 92 });
export const BOWL = Object.freeze({ x: 480, y: 220 });
export const bowlSpot = (index: number) => ({ x: BOWL.x + (index - 1) * 70, y: BOWL.y });
/** The ten card stacks: quarks, then antiquarks, each in a fixed place. */
export const STACKS: readonly QuarkCard[] = Object.freeze([...(["u", "d", "s", "c", "b"] as const).map((flavour) => ({ flavour, anti: false })), ...(["u", "d", "s", "c", "b"] as const).map((flavour) => ({ flavour, anti: true }))]);
export const stackSpot = (index: number) => ({ x: 62 + index * 64, y: 418 });
const sameCard = (a: QuarkCard, b: QuarkCard) => a.flavour === b.flavour && a.anti === b.anti;
/** How many of a card the player holds. */
export const countOf = (hand: readonly QuarkCard[], card: QuarkCard) => hand.filter((candidate) => sameCard(candidate, card)).length;
const CARD = Object.freeze({ w: 48, h: 60 });

/** The cards the remaining orders need that the player doesn't have yet. */
export function missingCards(orders: readonly string[], have: readonly QuarkCard[]): QuarkCard[] {
  const pool = [...have];
  const missing: QuarkCard[] = [];
  for (const order of orders) {
    for (const card of hadronContent(order)) {
      const index = pool.findIndex((candidate) => candidate.flavour === card.flavour && candidate.anti === card.anti);
      if (index >= 0) pool.splice(index, 1);
      else missing.push(card);
    }
  }
  return missing;
}

export interface ZooState {
  readonly energy: number;
  readonly powerUsed: number;
  readonly smashes: number;
  /** Cards held (shown as stacks). */
  readonly hand: readonly QuarkCard[];
  readonly bowl: readonly QuarkCard[];
  /** Selected stack (keyboard). */
  readonly selected: number;
  readonly done: readonly string[];
  readonly mistakes: number;
  readonly grip: StageGrip<number> | null;
  /** The case on a detective level, else null. */
  readonly detective: DetectiveState | null;
  readonly flash: { readonly at: number; readonly flavour: Flavour | null } | null;
  readonly time: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** The detective case at this level, or null on the collider levels. */
export const caseOf = (level: number): DetectiveCase | null => CASES[level - ZOO_LEVELS.length] ?? null;
export const ZOO_COUNT = ZOO_LEVELS.length + CASES.length;

function stepCase(state: ZooState, found: DetectiveCase, input: ArcadeInput, dt: number): ZooState {
  const step = stepDetective(found, state.detective!, input, dt);
  const time = state.time + dt;
  let { message, events, fx } = state;
  if (step.named) {
    const judged = step.detective.judged!;
    message = judged.message;
    events = addEvent(events, judged.ok ? "win" : "lose");
    if (judged.ok) fx = emitParticles(fx, { x: BOWL.x, y: BOWL.y, count: 30, speed: 180, life: 1.2, size: 7, colours: ["#3ed6a5", "#ffd23f", "#ffffff"], shape: "star" }, createRandom(step.detective.tries * 31));
  }
  return { ...state, detective: step.detective, time, message, events, fx: stepParticles(fx, dt, 0, 1.2) };
}

export function createZoo(level: number): ZooState {
  const entry = zooLevelOf(level);
  const found = caseOf(level);
  return { energy: entry.startEnergy, powerUsed: 0, smashes: 0, hand: [], bowl: [], selected: 0, done: [], mistakes: 0, grip: null, detective: found && createDetective(found), flash: null, time: 0, message: found ? found.goal : entry.goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: ZooState["events"], effect: SoundEffect): ZooState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const inBox = (box: { x: number; y: number; w: number; h: number }, x: number, y: number) => Math.abs(x - box.x) <= box.w / 2 && Math.abs(y - box.y) <= box.h / 2;
const cardText = (card: QuarkCard) => `${card.anti ? "anti-" : ""}${card.flavour} (${formatCharge(chargeThirdsOf(card))})`;
export const remainingOrders = (level: number, done: readonly string[]): string[] => {
  const left = [...zooLevelOf(level).orders];
  for (const name of done) left.splice(left.indexOf(name), 1);
  return left;
};

export function stepZoo(state: ZooState, input: ArcadeInput, dt: number, level: number): ZooState {
  const found = caseOf(level);
  if (found) return stepCase(state, found, input, dt);
  const entry = zooLevelOf(level);
  let { energy, powerUsed, smashes, hand, bowl, selected, done, mistakes, flash, message, events, fx, emissions } = state;
  const time = state.time + dt;
  const left = remainingOrders(level, done);
  if (left.length === 0) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.2) };
  const pointer = input.pointer;
  const smash = input.pressed.has("smash");
  const combine = input.pressed.has("combine");
  const onCollider = pointer !== null && Math.hypot(pointer.x - RING.x, pointer.y - RING.y) <= RING.r + 36;
  if (input.pressed.has(POINTER_DOWN) && pointer && !onCollider) {
    const stack = STACKS.findIndex((_card, index) => inBox({ ...stackSpot(index), ...CARD }, pointer.x, pointer.y));
    const fromBowl = bowl.findIndex((_card, index) => inBox({ ...bowlSpot(index), ...CARD }, pointer.x, pointer.y));
    if (stack >= 0) selected = stack;
    if (stack >= 0 && bowl.length < 3 && countOf(hand, STACKS[stack] as QuarkCard) > 0) {
      const card = STACKS[stack] as QuarkCard;
      bowl = [...bowl, card];
      const at = hand.findIndex((candidate) => sameCard(candidate, card));
      hand = hand.filter((_card, index) => index !== at);
      events = addEvent(events, "tap");
    } else if (fromBowl >= 0) {
      hand = [...hand, bowl[fromBowl] as QuarkCard];
      bowl = bowl.filter((_card, index) => index !== fromBowl);
      events = addEvent(events, "tap");
    }
  }
  // Dragging up or down on the collider raises or lowers the energy, by equal factors for equal distances.
  const drag = stageDrag(onCollider || state.grip ? state.grip : null, energy, onCollider || state.grip ? input : { ...input, pressed: new Set() });
  if (drag.axis === "y") energy = Math.min(MAX_ENERGY, Math.max(MIN_ENERGY, dragged(drag.from, drag.pixels, 0.012)));
  const turn = (input.held.has("energy-up") ? 1 : 0) - (input.held.has("energy-down") ? 1 : 0);
  if (turn !== 0) energy = Math.min(MAX_ENERGY, Math.max(MIN_ENERGY, energy * Math.exp(turn * 0.8 * dt)));
  energy = Math.round(energy * 1000) / 1000;
  // Keyboard: choose a stack, put one of its cards in the bowl.
  if (input.pressed.has("next")) selected = (selected + 1) % STACKS.length;
  if (input.pressed.has("previous")) selected = (selected + STACKS.length - 1) % STACKS.length;
  const chosen = STACKS[selected] as QuarkCard;
  if (input.pressed.has("add") && bowl.length < 3 && countOf(hand, chosen) > 0) {
    bowl = [...bowl, chosen];
    const at = hand.findIndex((candidate) => sameCard(candidate, chosen));
    hand = hand.filter((_card, index) => index !== at);
  }
  if (input.pressed.has("back") && bowl.length) {
    hand = [...hand, bowl[bowl.length - 1] as QuarkCard];
    bowl = bowl.slice(0, -1);
  }

  if (smash) {
    if (powerUsed + energy > entry.power + 1e-9) message = `Not enough power left for a ${energy.toFixed(2)} GeV smash. Turn the energy down!`;
    else {
      smashes += 1;
      powerUsed += energy;
      const flavour = drawPair(energy, createRandom(level * 7919 + smashes * 104729)());
      flash = { at: time, flavour };
      emissions += 1;
      fx = emitParticles(fx, { x: RING.x, y: RING.y, count: 24, speed: 180, life: 0.9, size: 6, colours: ["#ffd23f", "#ff8fb1", "#7fd0ff"], shape: "spark" }, createRandom(emissions * 31 + level));
      events = addEvent(events, flavour ? "pop" : "bounce");
      if (flavour) {
        hand = [...hand, { flavour, anti: false }, { flavour, anti: true }];
        message = `Smash! A ${flavour} quark and an anti-${flavour} were made (charges ${formatCharge(chargeThirdsOf({ flavour, anti: false }))} and ${formatCharge(chargeThirdsOf({ flavour, anti: true }))}: still zero in total).`;
      } else message = "Fizz… not enough energy to make anything.";
    }
  }

  if (combine && bowl.length) {
    const result = combineQuarks(bowl);
    const names = bowl.map(cardText).join(" + ");
    if (!result.allowed) {
      mistakes += 1;
      message = `${names}: charge ${formatCharge(result.chargeThirds)}. ${result.reason}`;
      events = addEvent(events, "lose");
    } else if (left.includes(result.name)) {
      done = [...done, result.name];
      bowl = [];
      emissions += 1;
      fx = emitParticles(fx, { x: BOWL.x, y: BOWL.y, count: 26, speed: 160, life: 1.1, size: 7, colours: ["#3ed6a5", "#ffd23f", "#ffffff"], shape: "star" }, createRandom(emissions * 31 + level));
      message = `A ${result.name}! ${names} = charge ${formatCharge(result.chargeThirds)}.`;
      events = addEvent(events, "star");
    } else if (result.kind === "meson" && bowl[0]!.flavour === bowl[1]!.flavour) {
      // A quark with its own antiquark: a neutral meson that soon turns into light (π0 → two photons).
      bowl = [];
      message = `A ${result.name}: a quark with its own antiquark. It soon turns into light, and the cards are gone.`;
      events = addEvent(events, "whoosh");
    } else {
      mistakes += 1;
      message = `That's a ${result.name} (charge ${formatCharge(result.chargeThirds)}), but it's not on the order.`;
      events = addEvent(events, "lose");
    }
  }
  return { energy, powerUsed, smashes, hand, bowl, selected, done, mistakes, grip: drag.grip, detective: null, flash, time, message, fx: stepParticles(fx, dt, 0, 1.2), emissions, events };
}

/** True when the orders can no longer be built: cards are missing and there's no power for the smash they need. */
export function isStuck(state: ZooState, level: number): boolean {
  const entry = zooLevelOf(level);
  const missing = missingCards(remainingOrders(level, state.done), [...state.hand, ...state.bowl]);
  if (missing.length === 0) return false;
  const cheapest = Math.min(...missing.map((card) => PAIR_THRESHOLD_GEV[card.flavour]));
  return entry.power - state.powerUsed < cheapest - 1e-9;
}

function verdict(state: ZooState, level: number) {
  if (state.detective) {
    if (state.detective.judged?.ok) return { status: "won" as const, message: state.message };
    if (state.detective.tries >= DETECTIVE_TRIES) return { status: "lost" as const, message: `Out of guesses. ${state.message}` };
    return { status: "playing" as const, message: state.message };
  }
  const entry = zooLevelOf(level);
  if (state.done.length === entry.orders.length) return { status: "won" as const, message: `The zoo is full: ${entry.orders.join(", ")}! Every one has a whole-number charge.` };
  if (isStuck(state, level)) return { status: "lost" as const, message: `Out of power before every card was found. Smaller smashes, just above the energy you need, go further.` };
  return { status: "playing" as const, message: state.message };
}

export const FLAVOUR_COLOURS: Readonly<Record<Flavour, string>> = Object.freeze({ u: "#ff6b5a", d: "#5ab4ff", s: "#3ed6a5", c: "#b9a7ff", b: "#ffb347" });

export const particleZoo: ArcadeRules<ZooState> = {
  id: "particle-zoo",
  title: "Particle Zoo",
  worldId: "modern-physics",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag up or down on the collider to set the energy and press Smash! to make quark cards. Tap a stack of cards to put one in the bowl, then Combine! Keys: ↑ ↓ energy, Space smash, ← → choose a stack, Enter to the bowl, Backspace back, B combine. On the detective levels drag (or use the arrow keys) until your track matches, then press Space.",
  levels: [...ZOO_LEVELS, ...CASES].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "energy-up", label: "More energy", keys: ["ArrowUp", "w"], hold: true },
    { id: "energy-down", label: "Less energy", keys: ["ArrowDown", "s"], hold: true },
    { id: "previous", label: "Previous card", keys: ["ArrowLeft", "a"] },
    { id: "next", label: "Next card", keys: ["ArrowRight", "d"] },
    { id: "add", label: "Card to bowl", keys: ["Enter"] },
    { id: "back", label: "Card back", keys: ["Backspace", "Delete"] },
    { id: "combine", label: "Combine!", keys: ["b", "B"], touchButton: true },
    { id: "smash", label: "Smash!", keys: [" "], touchButton: true },
  ],
  guess: {
    applies: (level) => !caseOf(level),
    prompt: "What is the lowest collision energy that can make every quark this order needs? Tap that spot on the energy dial.",
    start: { x: DIAL.x, y: dialY(1) },
    goodWithin: 18,
    answer: (_state, level) => {
      const flavours = new Set(zooLevelOf(level).orders.flatMap((name) => hadronContent(name).map((card) => card.flavour)));
      return { x: DIAL.x, y: dialY(Math.max(...[...flavours].map((flavour) => PAIR_THRESHOLD_GEV[flavour]))) };
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createZoo,
  step: stepZoo,
  verdict,
  stars: (state, _level, goodGuess) => (state.detective ? (state.detective.tries <= 1 ? 3 : state.detective.tries <= 2 ? 2 : 1) : (Math.min(3, (state.mistakes === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3)),
  hud: (state, level) => {
    if (state.detective) return { lives: DETECTIVE_TRIES - state.detective.tries, maxLives: DETECTIVE_TRIES };
    const entry = zooLevelOf(level);
    return { goal: { done: state.done.length, total: entry.orders.length, label: "Built" } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Your particle: ${describeTrial(found, state.detective!.tune.values)}. ${DETECTIVE_TRIES - state.detective!.tries} guesses left. ${state.message}`;
    const entry = zooLevelOf(level);
    return `Collision energy ${state.energy.toFixed(2)} GeV; power left ${(entry.power - state.powerUsed).toFixed(1)} GeV. Still to build: ${remainingOrders(level, state.done).join(", ") || "nothing"}. Cards: ${STACKS.filter((card) => countOf(state.hand, card) > 0).map((card) => `${countOf(state.hand, card)} ${cardText(card)}`).join(", ") || "none"}; selected stack: ${cardText(STACKS[state.selected] as QuarkCard)}. Bowl: ${state.bowl.map(cardText).join(", ") || "empty"}. ${state.message}`;
  },
  science: {
    idea: "Protons and neutrons are made of smaller particles called quarks. Quarks have strange charges, +⅔ or −⅓ of an electron's charge, but they are never found alone: they always come in threes, or as a quark with an antiquark, and then the charges always add up to a whole number. A collider turns energy into new quark–antiquark pairs; heavier quarks need more energy.",
    formula: "u, c: +⅔.  d, s, b: −⅓.  Antiquarks: the opposite.  Baryon = 3 quarks (proton u u d = +1).  Meson = quark + antiquark (π+ = u + anti-d = +1).",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return explainCase(found, state.detective!);
      const entry = zooLevelOf(level);
      return [
        { label: "Energy per smash", value: `${state.energy.toFixed(2)} GeV` },
        { label: "Pairs it can make", value: Object.entries(pairChances(state.energy)).map(([flavour, p]) => `${flavour} ${Math.round(p * 100)}%`).join(", ") || "none" },
        { label: "Thresholds", value: "u, d 0.135 GeV · s 0.99 GeV · c 2.98 GeV · b 9.40 GeV" },
        { label: "Why u and c are more common", value: "pairs are made in proportion to charge²: (⅔)² is four times (⅓)²" },
        { label: "Power used", value: `${state.powerUsed.toFixed(1)} of ${entry.power} GeV in ${state.smashes} smashes` },
      ];
    },
    assumptions: "The collider is a small electron–positron collider: each smash makes one quark–antiquark pair, chosen at random with chances proportional to the charge squared among the pairs the energy allows. Cards stand for quarks found in the collision; real quarks never fly out alone, they leave as particles like pions and kaons. Names are for the lightest well-known particle with each set of quarks (u u d is also the Δ+); spin and the top quark are left out. On the detective levels the field is uniform and the particle loses no energy on the way, so its track is a circle (real tracks spiral inwards).",
  },
};
