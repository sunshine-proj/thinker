import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { solveHangingSeparation } from "../../../physics/electromagnetism";

/**
 * Balloon Static Party (ROADMAP task 285): rub two hanging balloons to charge them and watch them push apart or pull
 * together. The player taps what to rub on; Coulomb's force against gravity decides where the balloons hang.
 * The parties and their order are those of the 2D game this replaces.
 */

/** Charge moved by one good rub, in coulombs (a rubbed balloon carries tens to hundreds of nC). */
export const CHARGE_PER_RUB = 20e-9;
const BALLOON_KG = 0.003;
const STRING = 0.5;

interface Party {
  readonly title: string;
  readonly goal: string;
  /** Target gap between the balloon centres, in metres; [0, 0] means "touching". */
  readonly gap: readonly [number, number];
  readonly startA: number;
  readonly startB: number;
  readonly rubLimit: number;
}

export const PARTIES: readonly Party[] = [
  { title: "Push apart", goal: "Rub both balloons on your hair so they push each other 10–14 cm apart.", gap: [0.1, 0.14], startA: 0, startB: 0, rubLimit: 20 },
  { title: "Opposites attract", goal: "Make the balloons pull together until they touch. Hair and a plastic bag charge a balloon differently.", gap: [0, 0], startA: 0, startB: 0, rubLimit: 10 },
  { title: "Party trick", goal: "Balloon B already has 2 rubs. Rub what you need for a gap of 15–17 cm, in at most 12 rubs.", gap: [0.15, 0.17], startA: 0, startB: -2, rubLimit: 12 },
  { title: "Close dance", goal: "Just a little charge: make the balloons hang 6–8 cm apart.", gap: [0.06, 0.08], startA: 0, startB: 0, rubLimit: 10 },
  { title: "Wide push", goal: "Lots of charge: push them 19–21 cm apart, in at most 20 rubs.", gap: [0.19, 0.21], startA: 0, startB: 0, rubLimit: 20 },
  { title: "Already charged", goal: "Both balloons already have 3 rubs each. Get them 12–13 cm apart in at most 4 more rubs.", gap: [0.12, 0.13], startA: -3, startB: -3, rubLimit: 4 },
  { title: "Make them meet", goal: "Both balloons are charged from hair and push apart. Make them touch, in at most 6 rubs!", gap: [0, 0], startA: -4, startB: -4, rubLimit: 6 },
  { title: "Lopsided", goal: "Balloon A has 6 rubs and B none, so they cling together. Push them 12–15 cm apart in at most 8 rubs.", gap: [0.12, 0.15], startA: -6, startB: 0, rubLimit: 8 },
  { title: "Precise push", goal: "A narrow target: 14–15 cm apart, in at most 12 rubs.", gap: [0.14, 0.15], startA: 0, startB: 0, rubLimit: 12 },
  { title: "Party finale", goal: "A is from hair and B from a bag, so they stick. Get them 16–17 cm apart in at most 16 rubs.", gap: [0.16, 0.17], startA: -2, startB: 3, rubLimit: 16 },
];

export interface BalloonState {
  readonly level: number;
  /** Charges in units of one rub (negative: rubbed on hair). */
  readonly a: number;
  readonly b: number;
  readonly rubs: number;
  readonly grounds: number;
  readonly shown: number;
  readonly settledFor: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function balloonGap(a: number, b: number): number {
  return solveHangingSeparation(a * CHARGE_PER_RUB, b * CHARGE_PER_RUB, BALLOON_KG, STRING);
}

const SETTLE_SECONDS = 1;


export const HOOK = Object.freeze({ x: 480, y: 90 });
export const PX_PER_M = 560;
/** What can be tapped, in stage pixels. */
export const SPOTS = Object.freeze([
  { action: "hairA", label: "Rub A on hair (H)", x: 150, y: 330 },
  { action: "hairB", label: "Rub B on hair (J)", x: 810, y: 330 },
  { action: "bagB", label: "Rub B on bag (B)", x: 810, y: 170 },
  { action: "ground", label: "Ground both (G)", x: 150, y: 170 },
] as const);
export const SPOT_RADIUS = 70;

/** Where a balloon's knot is on the stage when the balloons hang `gap` metres apart. */
export function balloonSpot(side: -1 | 1, gap: number) {
  const angle = Math.asin(Math.min(1, Math.max(0, gap / 2) / STRING));
  return { x: HOOK.x + side * Math.sin(angle) * STRING * PX_PER_M, y: HOOK.y + Math.cos(angle) * STRING * PX_PER_M };
}

export function createParty(level: number): BalloonState {
  const party = PARTIES[level] as Party;
  return { level, a: party.startA, b: party.startB, rubs: 0, grounds: 0, shown: balloonGap(party.startA, party.startB), settledFor: 0, events: [] };
}

export function stepParty(state: BalloonState, input: ArcadeInput, dt: number, level: number): BalloonState {
  const party = PARTIES[level] as Party;
  const pointer = input.pointer;
  const tapped = input.pressed.has(POINTER_DOWN) && pointer ? SPOTS.find((spot) => Math.hypot(spot.x - pointer.x, spot.y - pointer.y) < SPOT_RADIUS)?.action : undefined;
  const did = (action: (typeof SPOTS)[number]["action"]) => input.pressed.has(action) || tapped === action;
  let { a, b, rubs, grounds, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  if (did("hairA")) { a -= 1; rubs += 1; sound("whoosh"); }
  if (did("hairB")) { b -= 1; rubs += 1; sound("whoosh"); }
  if (did("bagB")) { b += 1; rubs += 1; sound("pop"); }
  if (did("ground")) { a = party.startA; b = party.startB; grounds += 1; sound("tap"); }
  const changed = a !== state.a || b !== state.b;
  const shown = state.shown + (balloonGap(a, b) - state.shown) * Math.min(1, dt * 4);
  const next = { ...state, a, b, rubs, grounds, shown, settledFor: changed ? 0 : state.settledFor + dt };
  const was = partyVerdict(state, level).status;
  const now = partyVerdict(next, level).status;
  if (was === "playing" && now !== "playing") sound(now === "won" ? "star" : "lose");
  return { ...next, events };
}

export function partyVerdict(state: BalloonState, level: number) {
  const party = PARTIES[level] as Party;
  if (state.rubs > party.rubLimit) return { status: "lost" as const, message: `Your arm is tired: that was more than ${party.rubLimit} rubs.` };
  const gap = balloonGap(state.a, state.b);
  const settled = state.settledFor >= SETTLE_SECONDS && (state.rubs > 0 || state.grounds > 0);
  if (!settled) return { status: "playing" as const, message: state.rubs === 0 ? party.goal : "Let the balloons settle…" };
  if (party.gap[1] === 0) {
    return state.a * state.b < 0
      ? { status: "won" as const, message: "Snap! A negative and a positive balloon pull together and touch." }
      : { status: "playing" as const, message: state.a * state.b > 0 ? "Both balloons have the same kind of charge, so they push apart." : "One balloon has no charge yet." };
  }
  if (gap >= party.gap[0] && gap <= party.gap[1]) return { status: "won" as const, message: `The balloons hang ${(gap * 100).toFixed(1)} cm apart. Party perfect!` };
  return { status: "playing" as const, message: gap < party.gap[0] ? `Gap ${(gap * 100).toFixed(1)} cm: they need a stronger push.` : `Gap ${(gap * 100).toFixed(1)} cm: too far. Ground them and try again.` };
}

export const balloonStaticParty: ArcadeRules<BalloonState> = {
  id: "balloon-static-party",
  title: "Balloon Static Party",
  worldId: "electromagnetism",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a head of hair or the plastic bag to rub a balloon on it, or tap the ground wire to take the charge off both. Keys: H and J rub on hair, B on the bag, G grounds.",
  levels: PARTIES.map((party, index) => ({ id: `party-${index + 1}`, title: party.title, goal: party.goal })),
  actions: SPOTS.map((spot) => ({ id: spot.action, label: spot.label, keys: [spot.action === "hairA" ? "h" : spot.action === "hairB" ? "j" : spot.action === "bagB" ? "b" : "g"] })),
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createParty,
  step: stepParty,
  verdict: partyVerdict,
  stars: (state, level) => {
    const party = PARTIES[level] as Party;
    const spare = party.rubLimit - state.rubs;
    return state.grounds === 0 && spare >= party.rubLimit / 3 ? 3 : state.grounds <= 1 ? 2 : 1;
  },
  hud: (state, level) => {
    const limit = (PARTIES[level] as Party).rubLimit;
    return { meter: { label: "Rubs left", value: Math.max(0, limit - state.rubs) / limit, text: String(Math.max(0, limit - state.rubs)) } };
  },
  sounds: (state) => state.events,
  describe: (state) => `Balloon A has ${state.a * 20} nanocoulombs, balloon B has ${state.b * 20} nanocoulombs. They hang ${(balloonGap(state.a, state.b) * 100).toFixed(1)} centimetres apart after ${state.rubs} rubs.`,
  science: {
    idea: "Rubbing moves tiny electrons. A balloon rubbed on hair takes electrons and becomes negative; one rubbed on a plastic bag gives electrons away and becomes positive. Like charges push apart and opposite charges pull together, harder with more charge and weaker with distance.",
    formula: "Coulomb's law: F = k q₁ q₂ / r².  The balloons settle where the push, gravity and the string balance.",
    explain: (state) => [
      { label: "Balloon A", value: `${(state.a * CHARGE_PER_RUB * 1e9).toFixed(0)} nC` },
      { label: "Balloon B", value: `${(state.b * CHARGE_PER_RUB * 1e9).toFixed(0)} nC` },
      { label: "Gap", value: `${(balloonGap(state.a, state.b) * 100).toFixed(1)} cm` },
      { label: "Rubs", value: String(state.rubs) },
    ],
    assumptions: "Point charges at the balloon centres, 3 g balloons on 50 cm strings from one hook, each rub moving 20 nC, no charge leaking away, no air currents, and balloons small compared with their gap. Balloons touching do not share charge (rubber is an insulator).",
  },
};
