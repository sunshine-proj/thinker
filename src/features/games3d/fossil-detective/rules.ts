import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { CLOCKS, DECAY_CASES, DIGS, MEASURABLE, dateFind, formatYears, remainingIn, type DatingResult, type DecayCase, type Dig, type Find } from "./decay";

/**
 * Fossil Detective (ROADMAP task 313). Drag the time marker along the decay curve until the curve meets what is left
 * of the find's radioactive clock, then date it.
 */
export const GRAPH = Object.freeze({ left: 230, right: 750, top: 150, bottom: 400 });
export const CLOCK_SPOTS = Object.freeze([{ x: 855, y: 210 }, { x: 855, y: 300 }]);
/** Wrong datings a dig forgives. */
export const SPARE_TRIES = 4;

/**
 * The time axis shows u = √(half-lives), 0 to 2.5: it spreads out the young finds, where a small slip is a large
 * share of the age.
 */
export const MAX_U = 2.5;
export const halfLivesAt = (u: number) => u * u;
const KNOBS: Knobs<"u"> = {
  u: { minimum: 0, maximum: MAX_U, step: 0.005, drag: { x: MAX_U / (GRAPH.right - GRAPH.left) }, keys: [["less", "more", 0.005], ["down", "up", 0.1]] },
};

export interface FossilState {
  readonly tune: Tuning<"u">;
  readonly clock: number;
  readonly dated: number;
  readonly tries: number;
  readonly last: DatingResult | null;
  readonly dating: boolean;
  readonly lab: CaseState | null;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const digOf = (level: number): Dig => DIGS[Math.min(DIGS.length - 1, Math.max(0, level))] as Dig;
export const caseOf = (level: number): DecayCase | null => DECAY_CASES[level - DIGS.length] ?? null;
export const findNow = (level: number, state: FossilState): Find => {
  const dig = digOf(level);
  return dig.finds[Math.min(state.dated, dig.finds.length - 1)] as Find;
};
export const triesFor = (level: number) => digOf(level).finds.length + SPARE_TRIES;

const MESSAGES: Readonly<Record<Exclude<DatingResult, "right">, string>> = Object.freeze({
  "wrong-age": "Not quite. How many halvings give the fraction that is left?",
  "all-gone": "Almost none of that clock is left: it ran out long ago. Try a slower clock.",
  "barely-changed": "That clock has hardly ticked: almost all of it is still there. Try a faster clock.",
});

function verdict(state: FossilState, level: number) {
  if (state.lab) return caseVerdict(caseOf(level)!, state.lab);
  const dig = digOf(level);
  if (state.dated >= dig.finds.length) return { status: "won" as const, message: `Case closed! All ${dig.finds.length} finds dated in ${state.tries} tries.` };
  const find = findNow(level, state);
  const hint = state.last && state.last !== "right" ? MESSAGES[state.last] : null;
  if (state.tries >= triesFor(level)) return { status: "lost" as const, message: `The museum closed with ${state.dated} of ${dig.finds.length} finds dated. ${hint ?? ""}`.trim() };
  return { status: "playing" as const, message: hint ?? (state.last === "right" ? `Correct! Next: the ${find.name.toLowerCase()}.` : `Date the ${find.name.toLowerCase()}.`) };
}

export const fossilDetective: ArcadeRules<FossilState> = {
  id: "fossil-detective",
  title: "Fossil Detective",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Drag the time marker until the decay curve meets the green line (what is left of the clock), then press Date it! Tap a clock to change it. Keys: Left and Right move the marker finely, Up and Down faster, F changes the clock, Space or Enter dates the find.",
  levels: [
    ...DIGS.map((dig, index) => ({ id: `case-${index + 1}`, title: dig.title, goal: dig.goal })),
    ...DECAY_CASES.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  ],
  actions: [
    { id: "less", label: "Younger", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "more", label: "Older", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "down", label: "Much younger", keys: ["ArrowDown"], hold: true },
    { id: "up", label: "Much older", keys: ["ArrowUp"], hold: true },
    { id: "clock", label: "Change clock", keys: ["f", "F"] },
    { id: "date", label: "Date it!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create(level) {
    const found = caseOf(level);
    return { tune: createTuning({ u: 1 }), clock: 0, dated: 0, tries: 0, last: null, dating: false, lab: found && createCase(found), fx: [], events: [] };
  },
  step(state, input, dt, level) {
    let { events, fx, clock, dated, tries, last, tune } = state;
    const found = caseOf(level);
    if (found) {
      const { next, tested } = stepCase(found, state.lab!, input, dt, "date");
      if (tested) events = addSound(events, next.judged!.ok ? "win" : "lose");
      return { ...state, lab: next, events };
    }
    const dig = digOf(level);
    const dating = input.pressed.has("date") || input.held.has("date");
    if (dated >= dig.finds.length || tries >= triesFor(level)) return { ...state, dating, fx: stepParticles(fx, dt, 100, 1) };
    const pointer = input.pointer;
    const spot = input.pressed.has(POINTER_DOWN) && pointer ? CLOCK_SPOTS.findIndex((c) => Math.hypot(pointer.x - c.x, pointer.y - c.y) < 48) : -1;
    if (dig.chooseClock && (spot >= 0 || input.pressed.has("clock"))) {
      clock = spot >= 0 ? spot : 1 - clock;
      events = addSound(events, "tap");
    }
    // A press on a clock is not also the start of a drag.
    tune = stepTuning(KNOBS, tune, spot >= 0 ? { ...input, pointer: null } : input, dt);
    if (dating && !state.dating) {
      last = dateFind(findNow(level, state), clock, halfLivesAt(tune.values.u));
      tries += 1;
      if (last === "right") {
        dated += 1;
        fx = emitParticles(fx, { x: 480, y: 200, count: 20, speed: 160, spread: Math.PI * 2, life: 0.9, size: 6, colours: ["#ffd23f", "#2bd98a"], shape: "star" }, createRandom(tries * 7919 + level));
      }
      events = addSound(events, last === "right" ? "catch" : "lose");
    }
    return { tune, clock, dated, tries, last, dating, lab: null, fx: stepParticles(fx, dt, 100, 1), events };
  },
  verdict,
  stars: (state, level) => {
    if (state.lab) return caseStars(state.lab);
    const extra = state.tries - digOf(level).finds.length;
    return extra <= 0 ? 3 : extra <= 2 ? 2 : 1;
  },
  hud: (state, level) => (state.lab ? { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES } : { lives: triesFor(level) - state.tries, maxLives: triesFor(level) }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const find = findNow(level, state);
    const clock = CLOCKS[state.clock]!;
    const fraction = remainingIn(find, state.clock);
    const left = fraction < MEASURABLE.minimum ? "too little to measure" : fraction > MEASURABLE.maximum ? "almost all, too little change to measure" : `${(fraction * 100).toFixed(2)} percent`;
    const halfLives = halfLivesAt(state.tune.values.u);
    return `${find.name}. ${clock.name} left: ${left}. Your marker is at ${halfLives.toFixed(3)} half-lives, ${formatYears(halfLives * clock.halfLifeYears)}.`;
  },
  science: {
    idea: "Radioactive atoms decay at random, but in a big crowd of them half decay every half-life. Living things take in carbon-14; after death it is no longer replaced, so what is left tells you when they died. Carbon-14 is used up after about 50 000 years, so rocks and dinosaurs need slow clocks such as potassium-40.",
    formula: "N = N₀ (½)^(t / T½).  Carbon-14 T½ = 5730 years; potassium-40 T½ = 1.25 billion years.",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.tune.values.value);
      const clock = CLOCKS[state.clock]!;
      const halfLives = halfLivesAt(state.tune.values.u);
      return [
        { label: "Clock", value: `${clock.name}, half-life ${formatYears(clock.halfLifeYears)}` },
        { label: "Your marker", value: `${halfLives.toFixed(3)} half-lives = ${formatYears(halfLives * clock.halfLifeYears)}` },
        { label: "Would leave", value: `${(100 * 0.5 ** halfLives).toFixed(2)} %` },
      ];
    },
    assumptions: "The object started with as much carbon-14 as living things have today and nothing was added or lost since; the potassium-40 clock starts when volcanic rock sets; measurements are perfect between 0.1 % and 99.9 % remaining; an age within 10 % counts. The time axis is stretched at the young end (it is even in the square root of the time).",
  },
};
