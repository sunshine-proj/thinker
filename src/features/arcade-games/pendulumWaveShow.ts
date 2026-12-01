import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../physics/core";
import { calculatePendulumPeriod, stepPendulum, type PendulumState } from "../../physics/mechanics";
import { calculateLengthForSwings, calculatePatternPosition } from "../../physics/waves";

/**
 * Pendulum Wave Show (ROADMAP task 194). Set the string of each pendulum in a row, release them together, and
 * make the balls form the pictured pattern at the picture moments. A pendulum's period depends only on its length,
 * T = 2π√(L/g), so each string notch is the length that makes a whole number of swings in the 30-second show
 * (src/physics/waves/pendulumWave.ts). The show itself runs the full pendulum equation (stepPendulum).
 */

export const SHOW_SECONDS = 30;
export const MIN_SWINGS = 12;
export const MAX_SWINGS = 24;
/** Release angle, rad (8°): small enough for T = 2π√(L/g) to hold well. */
export const RELEASE_ANGLE = (8 * Math.PI) / 180;
/** The show runs this many times faster than real time. */
export const SHOW_SPEED = 4;
const SUBSTEPS = 4;
/** Real seconds the show pauses at each picture moment. */
const SNAP_PAUSE = 1.2;
/** A ball matches the picture when it is within this fraction of its swing of the pictured spot. */
export const MATCH_TOLERANCE = 0.25;
export const SHOWS = 4;

export interface ShowLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Swings per show of each pendulum in the pictured design. */
  readonly design: readonly number[];
  /** Picture moments, as fractions of the show. */
  readonly moments: readonly number[];
  readonly start: readonly number[];
}

const run = (from: number, count: number) => Array.from({ length: count }, (_, index) => from + index);
const same = (value: number, count: number) => Array.from({ length: count }, () => value);

export const SHOW_LEVELS: readonly ShowLevel[] = Object.freeze([
  { id: "two-rows", title: "Two rows", goal: "At half-time, every other ball should be on the far side. Make two rows!", design: run(16, 4), moments: [1 / 2], start: same(16, 4) },
  { id: "zigzag", title: "Zigzag", goal: "Make a zigzag of six balls at half-time.", design: run(15, 6), moments: [1 / 2], start: same(18, 6) },
  { id: "snake", title: "Snake", goal: "At a quarter of the show, make a wiggly snake.", design: run(16, 6), moments: [1 / 4], start: same(16, 6) },
  { id: "three-rows", title: "Three rows", goal: "At a third of the show, make three rows.", design: run(15, 6), moments: [1 / 3], start: same(20, 6) },
  { id: "big-zigzag", title: "Big zigzag", goal: "Eight balls in a zigzag at half-time.", design: run(12, 8), moments: [1 / 2], start: [14, 14, 18, 18, 22, 22, 13, 13] },
  { id: "big-snake", title: "Big snake", goal: "Eight balls in a snake at a quarter.", design: run(14, 8), moments: [1 / 4], start: same(18, 8) },
  { id: "six-rows", title: "Ripples", goal: "At a sixth of the show the balls should ripple like a wave.", design: run(16, 8), moments: [1 / 6], start: same(20, 8) },
  { id: "snake-zigzag", title: "Snake, then zigzag", goal: "Two pictures: a snake at a quarter, then a zigzag at half-time.", design: run(16, 8), moments: [1 / 4, 1 / 2], start: same(16, 8) },
  { id: "rows-zigzag", title: "Rows, then zigzag", goal: "Three rows at a third, then a zigzag at half-time. Ten balls!", design: run(13, 10), moments: [1 / 3, 1 / 2], start: same(18, 10) },
  { id: "grand-wave", title: "The grand pendulum wave", goal: "Twelve balls: snake, three rows and zigzag. Each ball one swing more than its neighbour makes them all!", design: run(12, 12), moments: [1 / 4, 1 / 3, 1 / 2], start: same(18, 12) },
]);

export const showLevelOf = (level: number): ShowLevel => SHOW_LEVELS[Math.min(SHOW_LEVELS.length - 1, Math.max(0, level))] as ShowLevel;
export const lengthOf = (swings: number): number => calculateLengthForSwings(SHOW_SECONDS, swings, STANDARD_GRAVITY);

/** Where each ball should be at a picture moment, as a fraction of its swing (+1 = where it was let go). */
export const pictured = (level: number, moment: number): number[] => showLevelOf(level).design.map((swings) => calculatePatternPosition(swings, moment));

/** Swing counts that put a ball in its pictured spot at every picture moment (the small-angle prediction). */
export function workingSwings(level: number, ball: number): number[] {
  const entry = showLevelOf(level);
  const working: number[] = [];
  for (let swings = MIN_SWINGS; swings <= MAX_SWINGS; swings += 1) {
    if (entry.moments.every((moment) => Math.abs(calculatePatternPosition(swings, moment) - calculatePatternPosition(entry.design[ball] as number, moment)) < MATCH_TOLERANCE)) working.push(swings);
  }
  return working;
}

export interface PendulumShowState {
  readonly swings: readonly number[];
  readonly selected: number;
  readonly dragging: number | null;
  readonly running: boolean;
  /** Simulated show seconds. */
  readonly showTime: number;
  readonly bobs: readonly PendulumState[];
  /** Index of the next picture moment, and how long the show has paused there. */
  readonly moment: number;
  readonly pause: number;
  /** Did each ball match at every moment so far in this show? */
  readonly matched: readonly boolean[];
  /** Per ball, after a show: "ok", "shorter" or "longer". */
  readonly hints: readonly ("ok" | "shorter" | "longer")[] | null;
  readonly shows: number;
  readonly won: boolean;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const released = (count: number): PendulumState[] => Array.from({ length: count }, () => ({ angle: RELEASE_ANGLE, angularVelocity: 0 }));

export function createShow(level: number): PendulumShowState {
  const entry = showLevelOf(level);
  return {
    swings: entry.start,
    selected: 0,
    dragging: null,
    running: false,
    showTime: 0,
    bobs: released(entry.start.length),
    moment: 0,
    pause: 0,
    matched: entry.start.map(() => true),
    hints: null,
    shows: 0,
    won: false,
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: PendulumShowState["events"], effect: SoundEffect): PendulumShowState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry. */
export const BAR_Y = 262;
export const PX_PER_M = 150;
export const PATTERN = Object.freeze({ y: 136, swing: 52 });
export const ballX = (level: number, ball: number): number => {
  const count = showLevelOf(level).design.length;
  const spacing = Math.min(64, 600 / count);
  return 400 - ((count - 1) * spacing) / 2 + ball * spacing;
};
export const bobY = (swings: number): number => BAR_Y + lengthOf(swings) * PX_PER_M;
const swingsAtY = (y: number): number => {
  const length = Math.max(0.05, (y - BAR_Y) / PX_PER_M);
  return Math.min(MAX_SWINGS, Math.max(MIN_SWINGS, Math.round((SHOW_SECONDS / (2 * Math.PI)) * Math.sqrt(STANDARD_GRAVITY / length))));
};

/** Hint for each ball: the nearest swing count that works, compared with the current one. */
export function hintsFor(swings: readonly number[], level: number): ("ok" | "shorter" | "longer")[] {
  return swings.map((current, ball) => {
    const working = workingSwings(level, ball);
    if (working.includes(current)) return "ok";
    const nearest = working.reduce((best, n) => (Math.abs(n - current) < Math.abs(best - current) ? n : best), working[0] ?? current);
    // More swings need a shorter string.
    return nearest > current ? "shorter" : "longer";
  });
}

export function stepShow(state: PendulumShowState, input: ArcadeInput, dt: number, level: number): PendulumShowState {
  const entry = showLevelOf(level);
  const count = entry.design.length;
  let { swings, selected, dragging, running, showTime, bobs, moment, pause, matched, hints, shows, won, events, fx, emissions } = state;
  const pointer = input.pointer;
  if (!running && !won) {
    if (input.pressed.has("left")) selected = (selected + count - 1) % count;
    if (input.pressed.has("right")) selected = (selected + 1) % count;
    const change = (input.pressed.has("shorter") ? 1 : 0) - (input.pressed.has("longer") ? 1 : 0);
    if (change !== 0) swings = swings.map((n, ball) => (ball === selected ? Math.min(MAX_SWINGS, Math.max(MIN_SWINGS, n + change)) : n));
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const ball = Array.from({ length: count }, (_, index) => index).find((index) => Math.abs(pointer.x - ballX(level, index)) < 22 && pointer.y > BAR_Y - 10 && pointer.y < STAGE_HEIGHT);
      if (ball !== undefined) {
        dragging = ball;
        selected = ball;
      }
    }
    if (dragging !== null && pointer?.down) {
      const index = dragging;
      swings = swings.map((n, ball) => (ball === index ? swingsAtY(pointer.y) : n));
    }
    if (swings.some((n, ball) => n !== state.swings[ball])) {
      events = addEvent(events, "tap");
      hints = null;
    }
    if (input.pressed.has("show")) {
      running = true;
      showTime = 0;
      bobs = released(count);
      moment = 0;
      pause = 0;
      matched = swings.map(() => true);
      hints = null;
      events = addEvent(events, "whoosh");
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;

  if (running) {
    if (pause > 0) {
      pause += dt;
      if (pause >= SNAP_PAUSE) {
        pause = 0;
        moment += 1;
        if (moment >= entry.moments.length) {
          running = false;
          shows += 1;
          if (matched.every(Boolean)) {
            won = true;
            events = addEvent(events, "catch");
            emissions += 1;
            fx = emitParticles(fx, { x: 400, y: PATTERN.y, count: 30, speed: 260, direction: 0, spread: Math.PI * 2, life: 1.4, size: 9, colours: ["#ffd23f", "#ff8fb1", "#5ab4ff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
          } else {
            hints = hintsFor(swings, level);
            events = addEvent(events, "lose");
          }
        }
      }
    } else {
      const target = (entry.moments[moment] as number) * SHOW_SECONDS;
      const advance = Math.min(dt * SHOW_SPEED, target - showTime);
      const sub = advance / SUBSTEPS;
      if (sub > 0) {
        bobs = bobs.map((bob, ball) => {
          let next = bob;
          for (let i = 0; i < SUBSTEPS; i += 1) next = stepPendulum(next, lengthOf(swings[ball] as number), STANDARD_GRAVITY, sub);
          return next;
        });
      }
      showTime += advance;
      if (showTime >= target - 1e-9) {
        // Picture moment: compare every ball with the picture.
        const wanted = pictured(level, entry.moments[moment] as number);
        matched = matched.map((ok, ball) => ok && Math.abs((bobs[ball] as PendulumState).angle / RELEASE_ANGLE - (wanted[ball] as number)) < MATCH_TOLERANCE);
        pause = 1e-6;
        events = addEvent(events, matched.every(Boolean) ? "star" : "bounce");
      }
    }
  }
  return { swings, selected, dragging, running, showTime, bobs, moment, pause, matched, hints, shows, won, time: state.time + dt, fx: stepParticles(fx, dt, 120, 0.5), emissions, events };
}

function verdict(state: PendulumShowState, _level: number) {
  if (state.won) return { status: "won" as const, message: `What a show! Every ball hit its spot${state.shows === 1 ? " on the first try" : ""}.` };
  if (state.shows >= SHOWS && !state.running) return { status: "lost" as const, message: "Out of shows. Remember: a shorter string swings faster, a longer one slower." };
  if (state.running) return { status: "playing" as const, message: state.pause > 0 ? (state.matched.every(Boolean) ? "Picture moment: it matches!" : "Picture moment: some balls are in the wrong place.") : "The show is running…" };
  if (state.hints) {
    const shorter = state.hints.filter((hint) => hint === "shorter").length;
    const longer = state.hints.filter((hint) => hint === "longer").length;
    return { status: "playing" as const, message: `Not quite. ${shorter} ball${shorter === 1 ? "" : "s"} need a shorter string (↑), ${longer} a longer one (↓).` };
  }
  return { status: "playing" as const, message: "Drag each ball up (shorter, faster) or down (longer, slower), then press Show!" };
}

// ---------- drawing ----------

const BALL_COLOURS = ["#ff6b5a", "#ff9a1f", "#ffd23f", "#3ed6a5", "#5ab4ff", "#7b5cff", "#ff8fb1", "#e9f3ff"];

function drawPendulums(context: CanvasRenderingContext2D, state: PendulumShowState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const entry = showLevelOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 540, time: frame.time, reducedMotion: frame.reducedMotion });
  // The view from above: where each ball is in its swing.
  context.fillStyle = "rgb(11 16 48 / 75%)";
  context.beginPath();
  context.roundRect(60, PATTERN.y - PATTERN.swing - 20, 680, 2 * PATTERN.swing + 56, 16);
  context.fill();
  const showMoment = state.running && state.pause > 0 ? state.moment : state.running ? state.moment : 0;
  const wanted = pictured(level, entry.moments[Math.min(showMoment, entry.moments.length - 1)] as number);
  entry.design.forEach((_, ball) => {
    const x = ballX(level, ball);
    context.strokeStyle = "rgb(255 255 255 / 20%)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, PATTERN.y - PATTERN.swing);
    context.lineTo(x, PATTERN.y + PATTERN.swing);
    context.stroke();
    // The picture: dashed rings where the balls should be.
    context.setLineDash([4, 4]);
    context.strokeStyle = "#fff2b3";
    context.beginPath();
    context.arc(x, PATTERN.y - (wanted[ball] as number) * PATTERN.swing, 14, 0, 2 * Math.PI);
    context.stroke();
    context.setLineDash([]);
    const angle = (state.bobs[ball] as PendulumState).angle / RELEASE_ANGLE;
    context.fillStyle = BALL_COLOURS[ball % BALL_COLOURS.length] as string;
    context.beginPath();
    context.arc(x, PATTERN.y - angle * PATTERN.swing, 10, 0, 2 * Math.PI);
    context.fill();
    if (state.pause > 0 || (!state.running && state.shows > 0 && !state.won)) {
      const ok = state.matched[ball];
      drawLabel(context, ok ? "✓" : "✗", x, PATTERN.y + PATTERN.swing + 14, "night");
    }
  });
  const momentText = entry.moments.map((value) => (value === 1 / 2 ? "½" : value === 1 / 4 ? "¼" : value === 1 / 3 ? "⅓" : "⅙")).join(", ");
  drawLabel(context, "Seen from above", 850, 96, "night");
  drawLabel(context, `Picture at ${momentText}`, 850, 132, "night");
  drawLabel(context, `${Math.round(state.showTime)} of ${SHOW_SECONDS} s`, 850, 168, "night");

  // The rig, from the side: strings of different lengths.
  context.fillStyle = "#8fa3c8";
  context.fillRect(ballX(level, 0) - 40, BAR_Y - 8, ballX(level, entry.design.length - 1) - ballX(level, 0) + 80, 10);
  state.swings.forEach((swings, ball) => {
    const x = ballX(level, ball);
    const y = bobY(swings);
    const sway = (state.bobs[ball] as PendulumState).angle / RELEASE_ANGLE;
    context.strokeStyle = "#e9f3ff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, BAR_Y);
    context.lineTo(x, y);
    context.stroke();
    // Swinging towards and away from you: the ball looks a little bigger and smaller.
    context.fillStyle = BALL_COLOURS[ball % BALL_COLOURS.length] as string;
    context.beginPath();
    context.arc(x, y, 12 + 3 * sway, 0, 2 * Math.PI);
    context.fill();
    if (ball === state.selected && !state.running) {
      context.strokeStyle = "#fff2b3";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, 18, 0, 2 * Math.PI);
      context.stroke();
    }
    const hint = state.hints?.[ball];
    if (hint && hint !== "ok") drawLabel(context, hint === "shorter" ? "↑" : "↓", x, y + 30, "night");
  });
  drawParticles(context, state.fx);
  drawArt(context, characterPicture("pip", state.won ? "happy" : state.hints ? "oops" : "idle"), 860, 300, 100);
}

export const pendulumWaveShow: ArcadeGameDefinition<PendulumShowState> = {
  id: "pendulum-wave-show",
  title: "Pendulum Wave Show",
  worldId: "waves",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Drag each ball up (shorter string, faster swing) or down (longer, slower). Keys: ← → choose a ball, ↑ ↓ shorter or longer. Press Show! (Space) to let them go.",
  levels: SHOW_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "left", label: "Previous ball", keys: ["ArrowLeft"] },
    { id: "right", label: "Next ball", keys: ["ArrowRight"] },
    { id: "shorter", label: "Shorter string", keys: ["ArrowUp", "+"] },
    { id: "longer", label: "Longer string", keys: ["ArrowDown", "-"] },
    { id: "show", label: "Show!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Which ball will swing fastest? Tap it on the strings.",
    start: { x: 400, y: BAR_Y + 120 },
    goodWithin: 22,
    answer: (_state, level) => {
      const start = showLevelOf(level).start;
      const fastest = start.reduce((best, n, ball) => (n > (start[best] as number) ? ball : best), 0);
      return { x: ballX(level, fastest), y: bobY(start[fastest] as number) };
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createShow,
  step: stepShow,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.shows === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ lives: SHOWS - state.shows, maxLives: SHOWS }),
  draw: drawPendulums,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const strings = state.swings.map((n, ball) => `ball ${ball + 1}: ${Math.round(lengthOf(n) * 100)} cm, ${n} swings`).join("; ");
    return `${strings}. ${state.running ? `The show is at ${Math.round(state.showTime)} seconds.` : `${SHOWS - state.shows} shows left.`} ${state.hints ? `Hints: ${state.hints.map((hint, ball) => `ball ${ball + 1} ${hint}`).join(", ")}.` : ""} Level ${level + 1}.`;
  },
  science: {
    idea: "How long a pendulum takes to swing depends only on the length of its string: a short string swings fast, a long one slowly. It doesn't matter how heavy the ball is. When each ball makes one more swing per show than its neighbour, they drift apart into snakes and zigzags and then all line up again.",
    formula: "T = 2π √(L / g).  For n swings in 30 s: L = g (30 s / 2πn)².",
    explain: (state) =>
      state.swings.slice(0, 6).map((n, ball) => ({ label: `Ball ${ball + 1}`, value: `L = ${(lengthOf(n) * 100).toFixed(1)} cm, T = ${calculatePendulumPeriod(lengthOf(n), STANDARD_GRAVITY).toFixed(3)} s, ${n} swings per show` })),
    assumptions: `The balls are let go together from ${Math.round((RELEASE_ANGLE * 180) / Math.PI)}° and the show runs the full pendulum equation, ${SHOW_SPEED} times faster than real life. The string notches come from T = 2π√(L/g), which is a tiny bit short for real swings, so after many swings the balls drift slightly; a ball counts as in place within ${MATCH_TOLERANCE * 100} % of its swing. No air drag. "Seen from above" shows each ball's place in its swing at the same size, whatever its string length.`,
  },
};
