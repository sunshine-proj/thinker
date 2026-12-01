import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeFrame, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateMainSequenceYears,
  calculateStarDeathYears,
  calculateStarLuminosity,
  calculateStarRadius,
  calculateStarTemperature,
  starEndingOf,
  starStageAt,
  type StarStage,
} from "../../physics/astronomy";

/**
 * Star Garden (ROADMAP task 197). Plant star seeds of different masses, press Grow, and the cosmic clock runs to the
 * moment of the photo. The mass alone decides each star's colour, brightness and life (src/physics/astronomy/
 * stellarLives.ts): heavy stars shine blue and blinding but burn out in a few million years, ending in a supernova
 * that leaves a neutron star or a black hole; small red stars glow for longer than the Universe has existed.
 * Fill the garden to order: the photo must show exactly what the order card asks for.
 */

export type Category = "blue" | "white" | "yellow" | "orange" | "red" | "giant" | "white-dwarf" | "neutron-star" | "black-hole";

export interface GardenLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly photoYears: number;
  readonly plots: number;
  readonly seeds: readonly number[];
  readonly want: Readonly<Partial<Record<Category, number>>>;
  /** Total brightness the photo needs, in Suns. */
  readonly minLight?: number;
  /** The seed whose lifetime the player guesses on the timeline. */
  readonly guessMass: number;
}

export const GARDEN_LEVELS: readonly GardenLevel[] = Object.freeze([
  { id: "sunny-garden", title: "Sunny garden", goal: "Three yellow stars like our Sun, for a photo at 5 billion years.", photoYears: 5e9, plots: 3, seeds: [0.3, 1, 5], want: { yellow: 3 }, guessMass: 1 },
  { id: "blue-sparkle", title: "Blue sparkle", goal: "Two blue stars and one little red one, at 10 million years.", photoYears: 1e7, plots: 3, seeds: [0.3, 1, 5, 40], want: { blue: 2, red: 1 }, guessMass: 40 },
  { id: "first-fireworks", title: "First fireworks", goal: "A neutron star (left by a supernova) and two yellow stars, at 50 million years.", photoYears: 5e7, plots: 3, seeds: [1, 5, 10, 40], want: { "neutron-star": 1, yellow: 2 }, guessMass: 10 },
  { id: "black-hole", title: "Black hole", goal: "A black hole, a neutron star and a blue star, all at 20 million years.", photoYears: 2e7, plots: 3, seeds: [3, 5, 10, 15, 25, 40], want: { "black-hole": 1, "neutron-star": 1, blue: 1 }, guessMass: 15 },
  { id: "ghost-stars", title: "Ghost stars", goal: "Two white dwarfs (the glowing cores of old stars) and one yellow star, at 2 billion years.", photoYears: 2e9, plots: 3, seeds: [0.3, 1, 2, 3], want: { "white-dwarf": 2, yellow: 1 }, guessMass: 2 },
  { id: "rainbow", title: "Star rainbow", goal: "One star of every colour (blue, white, yellow, orange, red), at 100 million years.", photoYears: 1e8, plots: 5, seeds: [0.3, 0.5, 1, 2, 5, 7, 10], want: { blue: 1, white: 1, yellow: 1, orange: 1, red: 1 }, guessMass: 7 },
  { id: "dwarf-and-blue", title: "Old and young", goal: "A white dwarf AND a blue star, at 100 million years. Careful: the mass must be just right!", photoYears: 1e8, plots: 2, seeds: [3, 5, 7, 10], want: { "white-dwarf": 1, blue: 1 }, guessMass: 7 },
  { id: "bright-night", title: "Bright night", goal: "Two blue stars giving at least 20 000 Suns of light, at 5 million years.", photoYears: 5e6, plots: 2, seeds: [5, 10, 15, 25, 40], want: { blue: 2 }, minLight: 20000, guessMass: 25 },
  { id: "cluster-age", title: "Star cluster", goal: "A white dwarf, a white star and two yellow stars, at 1 billion years.", photoYears: 1e9, plots: 4, seeds: [0.3, 1, 2, 3, 5], want: { "white-dwarf": 1, white: 1, yellow: 2 }, guessMass: 3 },
  { id: "grand-galaxy", title: "Grand galaxy", goal: "A black hole, two neutron stars, a blue, a yellow and a red star, at 30 million years.", photoYears: 3e7, plots: 6, seeds: [0.3, 1, 5, 10, 15, 25, 40], want: { "black-hole": 1, "neutron-star": 2, blue: 1, yellow: 1, red: 1 }, guessMass: 15 },
]);

export const gardenLevelOf = (level: number): GardenLevel => GARDEN_LEVELS[Math.min(GARDEN_LEVELS.length - 1, Math.max(0, level))] as GardenLevel;

export const CATEGORY_WORDS: Readonly<Record<Category, [string, string]>> = Object.freeze({
  blue: ["blue star", "blue stars"],
  white: ["white star", "white stars"],
  yellow: ["yellow star", "yellow stars"],
  orange: ["orange star", "orange stars"],
  red: ["red star", "red stars"],
  giant: ["red giant", "red giants"],
  "white-dwarf": ["white dwarf", "white dwarfs"],
  "neutron-star": ["neutron star", "neutron stars"],
  "black-hole": ["black hole", "black holes"],
});
const words = (category: Category, count: number) => `${count} ${CATEGORY_WORDS[category][count === 1 ? 0 : 1]}`;

export const categoryOf = (stage: StarStage): Category => (stage.kind === "main-sequence" ? stage.colour : stage.kind === "giant" ? "giant" : stage.ending);

/** "1.0 million years", "5 billion years". */
export function formatYears(years: number): string {
  if (years >= 1e9) return `${Number((years / 1e9).toPrecision(2))} billion years`;
  if (years >= 9.5e5) return `${Number((years / 1e6).toPrecision(2))} million years`;
  return `${Math.round(years / 1000)} thousand years`;
}

export const START_LOG_YEARS = 5;
/** Decades of cosmic time per second while growing, and the fast-forward factor. */
const CLOCK_RATE = 0.55;
const FAST = 4;
const PHOTO_SECONDS = 2.2;
export const PHOTOS = 3;

export interface PhotoResult {
  readonly ok: boolean;
  readonly message: string;
  readonly got: Readonly<Partial<Record<Category, number>>>;
  readonly light: number;
}

/** Judges a garden (starting masses, null for an empty plot) at the level's photo time. */
export function judgeGarden(level: number, plots: readonly (number | null)[]): PhotoResult {
  const entry = gardenLevelOf(level);
  const got: Partial<Record<Category, number>> = {};
  let light = 0;
  for (const mass of plots) {
    if (mass === null) continue;
    const stage = starStageAt(mass, entry.photoYears);
    const category = categoryOf(stage);
    got[category] = (got[category] ?? 0) + 1;
    if (stage.kind === "main-sequence") light += stage.luminosity;
  }
  const empty = plots.filter((mass) => mass === null).length;
  if (empty > 0) return { ok: false, got, light, message: `Plant every plot first: ${empty} still empty.` };
  const problems: string[] = [];
  const categories = new Set<Category>([...(Object.keys(entry.want) as Category[]), ...(Object.keys(got) as Category[])]);
  for (const category of categories) {
    const want = entry.want[category] ?? 0;
    const have = got[category] ?? 0;
    if (have !== want) problems.push(want === 0 ? `${words(category, have)} that we didn't order` : `${have} of ${want} ${CATEGORY_WORDS[category][1]}`);
  }
  if (problems.length === 0 && entry.minLight !== undefined && light < entry.minLight) {
    return { ok: false, got, light, message: `Only ${Math.round(light).toLocaleString("en-GB")} Suns of light; the order wants ${entry.minLight.toLocaleString("en-GB")}. Heavier stars shine far brighter, but don't let them burn out!` };
  }
  if (problems.length === 0) return { ok: true, got, light, message: `Perfect photo at ${formatYears(entry.photoYears)}!` };
  // A tip about one star that went wrong: how long it lives.
  const wrong = plots.find((mass) => mass !== null && (got[categoryOf(starStageAt(mass, entry.photoYears))] ?? 0) > (entry.want[categoryOf(starStageAt(mass, entry.photoYears))] ?? 0)) ?? null;
  const tip = wrong === null ? "" : ` Your ${wrong}× Sun star ${starStageAt(wrong, entry.photoYears).kind === "main-sequence" ? `shines for ${formatYears(calculateMainSequenceYears(wrong))}` : `burned out after ${formatYears(calculateMainSequenceYears(wrong))}`}.`;
  return { ok: false, got, light, message: `The photo shows ${problems.join(", ")}.${tip}` };
}

export interface GardenState {
  readonly phase: "planting" | "growing" | "photo";
  readonly plots: readonly (number | null)[];
  readonly selected: number;
  readonly carrying: number | null;
  readonly logYears: number;
  readonly photos: number;
  readonly photoAt: number;
  readonly lastPhoto: PhotoResult | null;
  readonly won: boolean;
  readonly time: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createGarden(level: number): GardenState {
  const entry = gardenLevelOf(level);
  return { phase: "planting", plots: Array(entry.plots).fill(null), selected: 0, carrying: null, logYears: START_LOG_YEARS, photos: 0, photoAt: 0, lastPhoto: null, won: false, time: 0, message: entry.goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: GardenState["events"], effect: SoundEffect): GardenState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-10);
}

// ---------- layout ----------

export const TIMELINE = Object.freeze({ x0: 60, x1: 700, y: 470, fromLog: 5, toLog: 11 });
export const timelineX = (years: number) => TIMELINE.x0 + ((Math.log10(years) - TIMELINE.fromLog) / (TIMELINE.toLog - TIMELINE.fromLog)) * (TIMELINE.x1 - TIMELINE.x0);

export function plotSpot(level: number, index: number) {
  const count = gardenLevelOf(level).plots;
  const span = 500;
  const x = 600 + (count === 1 ? 0 : -span / 2 + (span * index) / (count - 1));
  return { x, y: 150 + (index % 2 === 0 ? -24 : 24) };
}

export function seedSpot(level: number, index: number) {
  const count = gardenLevelOf(level).seeds.length;
  const span = Math.min(560, 90 * (count - 1));
  return { x: 600 + (count === 1 ? 0 : -span / 2 + (span * index) / (count - 1)), y: 305 };
}

const seedRadius = (mass: number) => 14 + 5 * Math.log2(1 + mass);

export function stepGarden(state: GardenState, input: ArcadeInput, dt: number, level: number): GardenState {
  const entry = gardenLevelOf(level);
  let { phase, plots, selected, carrying, logYears, photos, photoAt, lastPhoto, won, message, events, fx, emissions } = state;
  const time = state.time + dt;
  const pointer = input.pointer;
  const burst = (x: number, y: number, colours: readonly string[], count: number) => {
    emissions += 1;
    fx = emitParticles(fx, { x, y, count, speed: 160, life: 1.4, size: 7, colours, shape: "star" }, createRandom(emissions * 7919 + level));
  };

  if (phase === "planting" && !won && photos < PHOTOS) {
    const seeds = entry.seeds;
    if (input.pressed.has("next")) selected = (selected + 1) % seeds.length;
    if (input.pressed.has("previous")) selected = (selected + seeds.length - 1) % seeds.length;
    const nextPlots = [...plots];
    if (input.pressed.has("plant")) {
      const empty = nextPlots.indexOf(null);
      if (empty >= 0) nextPlots[empty] = seeds[selected] as number;
    }
    if (input.pressed.has("dig")) {
      for (let i = nextPlots.length - 1; i >= 0; i -= 1) {
        if (nextPlots[i] !== null) {
          nextPlots[i] = null;
          break;
        }
      }
    }
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const seed = seeds.findIndex((mass, index) => {
        const spot = seedSpot(level, index);
        return Math.hypot(pointer.x - spot.x, pointer.y - spot.y) < Math.max(28, seedRadius(mass) + 6);
      });
      const plot = nextPlots.findIndex((_mass, index) => {
        const spot = plotSpot(level, index);
        return Math.hypot(pointer.x - spot.x, pointer.y - spot.y) < 46;
      });
      if (seed >= 0) {
        carrying = seeds[seed] as number;
        selected = seed;
      } else if (plot >= 0) nextPlots[plot] = null;
    }
    if (carrying !== null && (input.pressed.has(POINTER_UP) || !pointer?.down)) {
      const plot = pointer ? nextPlots.findIndex((_mass, index) => {
        const spot = plotSpot(level, index);
        return Math.hypot(pointer.x - spot.x, pointer.y - spot.y) < 56;
      }) : -1;
      if (plot >= 0) nextPlots[plot] = carrying;
      carrying = null;
    }
    if (nextPlots.some((mass, index) => mass !== plots[index])) {
      events = addEvent(events, "tap");
      plots = nextPlots;
    }
    if (input.pressed.has("grow")) {
      if (plots.includes(null)) message = `Plant every plot first: ${plots.filter((mass) => mass === null).length} still empty.`;
      else {
        phase = "growing";
        logYears = START_LOG_YEARS;
        message = "Growing… watch them shine, swell and end their lives.";
        events = addEvent(events, "whoosh");
      }
    }
  } else if (phase === "growing") {
    const before = logYears;
    const target = Math.log10(entry.photoYears);
    // Hold Faster (F), or hold a finger anywhere on the stage, to fast-forward.
    const fast = input.held.has("faster") || input.pointer?.down === true;
    logYears = Math.min(target, logYears + CLOCK_RATE * (fast ? FAST : 1) * dt);
    // Deaths along the way: a planetary nebula puff, or a supernova.
    plots.forEach((mass, index) => {
      if (mass === null) return;
      const death = Math.log10(calculateStarDeathYears(mass));
      if (death > before && death <= logYears) {
        const spot = plotSpot(level, index);
        const supernova = starEndingOf(mass) !== "white-dwarf";
        burst(spot.x, spot.y, supernova ? ["#ffffff", "#ffd23f", "#ff6b5a", "#7fd0ff"] : ["#3ed6a5", "#7fd0ff", "#ff8fb1"], supernova ? 30 : 14);
        events = addEvent(events, supernova ? "pop" : "bounce");
      }
    });
    if (logYears >= target) {
      phase = "photo";
      photoAt = time;
      photos += 1;
      lastPhoto = judgeGarden(level, plots);
      won = lastPhoto.ok;
      message = lastPhoto.message;
      events = addEvent(events, won ? "win" : "lose");
      if (won) burst(600, 200, ["#ffd23f", "#ffffff", "#3ed6a5"], 30);
    }
  } else if (phase === "photo" && !won && photos < PHOTOS && time - photoAt >= PHOTO_SECONDS) {
    phase = "planting";
    logYears = START_LOG_YEARS;
    message = `${lastPhoto?.message ?? ""} Change the seeds and grow again.`;
  }
  return { phase, plots, selected, carrying, logYears, photos, photoAt, lastPhoto, won, time, message, fx: stepParticles(fx, dt, 0, 1.2), emissions, events };
}

function verdict(state: GardenState, level: number) {
  const entry = gardenLevelOf(level);
  if (state.won) return { status: "won" as const, message: `${state.message} Every star's life was decided by its mass.` };
  if (state.photos >= PHOTOS && state.phase === "photo" && state.time - state.photoAt >= PHOTO_SECONDS) return { status: "lost" as const, message: `Out of photos. ${state.lastPhoto?.message ?? ""}` };
  if (state.phase === "growing") return { status: "playing" as const, message: `${formatYears(10 ** state.logYears)} of ${formatYears(entry.photoYears)}…` };
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

const COLOURS: Readonly<Record<Category, string>> = Object.freeze({
  blue: "#9fc3ff",
  white: "#f4f6ff",
  yellow: "#ffe36b",
  orange: "#ffa94d",
  red: "#ff6b4a",
  giant: "#ff7a4a",
  "white-dwarf": "#ffffff",
  "neutron-star": "#bfe9ff",
  "black-hole": "#05061a",
});

function drawStar(context: CanvasRenderingContext2D, mass: number, years: number, x: number, y: number, time: number, reducedMotion: boolean, deathAge: number): Category {
  const stage = starStageAt(mass, years);
  const category = categoryOf(stage);
  const colour = COLOURS[category];
  const glow = (radius: number, alpha: number) => {
    const gradient = context.createRadialGradient(x, y, radius * 0.3, x, y, radius);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, `rgb(255 255 255 / 0%)`);
    context.globalAlpha = alpha;
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
    context.globalAlpha = 1;
  };
  if (stage.kind === "main-sequence") {
    const r = 9 + 8 * stage.radius ** 0.35;
    glow(r + 8 + 5 * Math.max(0, Math.log10(stage.luminosity) + 2), 0.55);
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, r, 0, 2 * Math.PI);
    context.fill();
  } else if (stage.kind === "giant") {
    const pulse = reducedMotion ? 0 : Math.sin(time * 3) * 2;
    const r = (stage.supergiant ? 46 : 38) + pulse;
    glow(r + 14, 0.5);
    context.fillStyle = stage.supergiant ? "#e2463b" : colour;
    context.beginPath();
    context.arc(x, y, r, 0, 2 * Math.PI);
    context.fill();
  } else {
    // A fading nebula or supernova cloud for a little while after the death.
    if (deathAge >= 0 && deathAge < 3) {
      context.strokeStyle = stage.ending === "white-dwarf" ? "rgb(62 214 165 / 60%)" : "rgb(255 143 177 / 60%)";
      context.lineWidth = 6 * (1 - deathAge / 3);
      context.beginPath();
      context.arc(x, y, 14 + (reducedMotion ? 20 : deathAge * 22), 0, 2 * Math.PI);
      context.stroke();
    }
    if (stage.ending === "white-dwarf") {
      glow(14, 0.6);
      context.fillStyle = colour;
      context.beginPath();
      context.arc(x, y, 5, 0, 2 * Math.PI);
      context.fill();
    } else if (stage.ending === "neutron-star") {
      const spin = reducedMotion ? 0.6 : time * 4;
      context.strokeStyle = "rgb(191 233 255 / 70%)";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x - 26 * Math.cos(spin), y - 26 * Math.sin(spin));
      context.lineTo(x + 26 * Math.cos(spin), y + 26 * Math.sin(spin));
      context.stroke();
      context.fillStyle = colour;
      context.beginPath();
      context.arc(x, y, 4, 0, 2 * Math.PI);
      context.fill();
    } else {
      context.strokeStyle = "#ff9a1f";
      context.lineWidth = 4;
      context.beginPath();
      context.ellipse(x, y, 26, 8, -0.3, 0, 2 * Math.PI);
      context.stroke();
      context.fillStyle = colour;
      context.strokeStyle = "#ffe08a";
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, 12, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
    }
  }
  return category;
}

function drawGarden(context: CanvasRenderingContext2D, state: GardenState, input: ArcadeInput, frame: ArcadeFrame, level: number): void {
  const entry = gardenLevelOf(level);
  drawBackdrop(context, "space", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  const years = 10 ** state.logYears;
  const shownYears = state.phase === "planting" ? 0 : years;

  // The order card.
  context.fillStyle = "rgb(233 243 255 / 92%)";
  context.beginPath();
  context.roundRect(18, 62, 250, 64 + 30 * Object.keys(entry.want).length + (entry.minLight ? 30 : 0), 16);
  context.fill();
  context.fillStyle = "#05061a";
  context.font = "800 16px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText("Order", 34, 84);
  context.font = "700 14px 'DM Sans', 'Segoe UI', sans-serif";
  context.fillText(`Photo at ${formatYears(entry.photoYears)}`, 34, 108);
  (Object.entries(entry.want) as [Category, number][]).forEach(([category, count], index) => {
    const y = 138 + 30 * index;
    context.fillStyle = category === "black-hole" ? "#3a3f5c" : COLOURS[category];
    context.beginPath();
    context.arc(44, y, 9, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = "#05061a";
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = "#05061a";
    const have = state.phase === "photo" ? state.lastPhoto?.got[category] ?? 0 : null;
    context.fillText(`${words(category, count)}${have === null ? "" : have === count ? "  ✓" : `  (${have})`}`, 62, y);
  });
  if (entry.minLight) context.fillText(`Light: at least ${entry.minLight.toLocaleString("en-GB")} Suns`, 34, 138 + 30 * Object.keys(entry.want).length);

  // The plots and their stars.
  state.plots.forEach((mass, index) => {
    const spot = plotSpot(level, index);
    context.strokeStyle = "rgb(127 208 255 / 45%)";
    context.lineWidth = 2;
    context.setLineDash([5, 5]);
    context.beginPath();
    context.arc(spot.x, spot.y, 44, 0, 2 * Math.PI);
    context.stroke();
    context.setLineDash([]);
    if (mass === null) {
      drawLabel(context, "empty", spot.x, spot.y + 58, "space");
      return;
    }
    if (state.phase === "planting") {
      context.fillStyle = "#c9a27a";
      context.beginPath();
      context.arc(spot.x, spot.y, seedRadius(mass) * 0.7, 0, 2 * Math.PI);
      context.fill();
      drawLabel(context, `${mass}× Sun`, spot.x, spot.y + 58, "space");
      return;
    }
    const deathYears = calculateStarDeathYears(mass);
    const deathAge = state.logYears >= Math.log10(deathYears) ? (state.logYears - Math.log10(deathYears)) / CLOCK_RATE : -1;
    const category = drawStar(context, mass, shownYears, spot.x, spot.y, frame.time, frame.reducedMotion, deathAge);
    drawLabel(context, `${mass}× Sun · ${CATEGORY_WORDS[category][0]}`, spot.x, spot.y + 58, "space");
  });

  // The seed tray.
  if (state.phase === "planting") {
    entry.seeds.forEach((mass, index) => {
      const spot = seedSpot(level, index);
      const r = seedRadius(mass);
      context.fillStyle = index === state.selected ? "#ffd23f" : "#c9a27a";
      context.beginPath();
      context.ellipse(spot.x, spot.y, r * 0.8, r, 0, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "#05061a";
      context.font = "800 14px 'DM Sans', 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(`${mass}`, spot.x, spot.y);
    });
    drawLabel(context, "Star seeds (× the Sun's mass): drag one to a plot", 600, 258, "space");
    if (state.carrying !== null && input.pointer) {
      context.fillStyle = "#ffd23f";
      context.beginPath();
      context.arc(input.pointer.x, input.pointer.y, seedRadius(state.carrying) * 0.7, 0, 2 * Math.PI);
      context.fill();
    }
  }

  // The cosmic clock (log scale) with the photo moment.
  context.strokeStyle = "#e9f3ff";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(TIMELINE.x0, TIMELINE.y);
  context.lineTo(TIMELINE.x1, TIMELINE.y);
  context.stroke();
  context.fillStyle = "#e9f3ff";
  context.font = "700 12px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "top";
  for (const [tick, label] of [[1e6, "1 million"], [1e7, "10 million"], [1e8, "100 million"], [1e9, "1 billion"], [1e10, "10 billion"]] as const) {
    context.fillRect(timelineX(tick) - 1, TIMELINE.y - 8, 2, 16);
    context.fillText(label, timelineX(tick), TIMELINE.y + 12);
  }
  context.fillText("years", TIMELINE.x1 + 26, TIMELINE.y - 6);
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.moveTo(timelineX(entry.photoYears), TIMELINE.y - 10);
  context.lineTo(timelineX(entry.photoYears) - 8, TIMELINE.y - 24);
  context.lineTo(timelineX(entry.photoYears) + 8, TIMELINE.y - 24);
  context.closePath();
  context.fill();
  drawLabel(context, "Photo", timelineX(entry.photoYears), TIMELINE.y + 46, "space");
  if (state.phase !== "planting") {
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.arc(timelineX(years), TIMELINE.y, 9, 0, 2 * Math.PI);
    context.fill();
  }
  drawParticles(context, state.fx);
  if (state.phase === "photo") {
    context.fillStyle = `rgb(255 255 255 / ${Math.round(Math.max(0, 1 - (state.time - state.photoAt) * 3) * 70)}%)`;
    context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  }
  drawWrappedLabel(context, state.phase === "growing" ? `${formatYears(years)}… hold the stage (or F) to speed up` : state.message, 600, 412, "space", 74);
  // Before the first move (the guess screen), name the seed to guess about.
  if (state.time === 0) drawLabel(context, `Guess: when does a ${entry.guessMass}× Sun star run out of fuel? Tap the clock.`, 380, 436, "space");
  drawArt(context, characterPicture("nova", state.won ? "happy" : state.phase === "photo" ? "oops" : "idle"), 140, 380, 90);
}

export const starGarden: ArcadeGameDefinition<GardenState> = {
  id: "star-garden",
  title: "Star Garden",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag star seeds into the plots (or choose with ← → and press ↓ to plant, Backspace to dig up). Press Grow! (Space), then hold the stage (or F) to speed up time. Fill the order for the photo!",
  levels: GARDEN_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Previous seed", keys: ["ArrowLeft", "a"] },
    { id: "next", label: "Next seed", keys: ["ArrowRight", "d"] },
    { id: "plant", label: "Plant", keys: ["ArrowDown", "Enter", "s"] },
    { id: "dig", label: "Dig up", keys: ["Backspace", "Delete", "ArrowUp", "w"] },
    { id: "faster", label: "Faster", keys: ["f", "F"], hold: true },
    { id: "grow", label: "Grow!", keys: [" ", "g", "G"], touchButton: true },
  ],
  guess: {
    prompt: "When will the star named on the stage run out of fuel? Tap that moment on the cosmic clock at the bottom.",
    start: { x: timelineX(1e8), y: TIMELINE.y },
    goodWithin: 30,
    answer: (_state, level) => ({ x: timelineX(calculateMainSequenceYears(gardenLevelOf(level).guessMass)), y: TIMELINE.y }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createGarden,
  step: stepGarden,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.photos === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  // Only the photos left, so the HUD stays on one row on a phone; the cosmic clock is on the stage.
  hud: (state) => ({ lives: PHOTOS - state.photos, maxLives: PHOTOS }),
  draw: drawGarden,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = gardenLevelOf(level);
    const years = 10 ** state.logYears;
    const plots = state.plots.map((mass, index) => (mass === null ? `plot ${index + 1} empty` : `plot ${index + 1}: ${mass} times the Sun's mass${state.phase === "planting" ? "" : `, now a ${CATEGORY_WORDS[categoryOf(starStageAt(mass, years))][0]}`}`)).join("; ");
    const order = (Object.entries(entry.want) as [Category, number][]).map(([category, count]) => words(category, count)).join(", ");
    return `Order for a photo at ${formatYears(entry.photoYears)}: ${order}${entry.minLight ? `, at least ${entry.minLight} Suns of light` : ""}. ${plots}. Selected seed: ${entry.seeds[state.selected]} times the Sun. ${state.phase === "growing" ? `Clock: ${formatYears(years)}.` : state.message}`;
  },
  science: {
    idea: "A star's mass decides almost everything about it. Heavy stars squeeze their cores so hard that they burn their fuel ferociously: they shine blue-white and blindingly bright, but run out in a few million years and explode as supernovae, leaving a neutron star or a black hole. Small stars sip their fuel, glow red or orange, and last for billions of years. Middle-sized stars like the Sun swell into red giants and then shrink into white dwarfs.",
    formula: "Brightness L ≈ M^3.5.  Lifetime t ≈ 10 billion years × M / L = 10 billion years × M^−2.5.  Surface temperature T ≈ 5772 K × M^0.475 (from L = R² T⁴ with R ≈ M^0.8).",
    explain: (state, level) => {
      const entry = gardenLevelOf(level);
      const masses = [...new Set(state.plots.filter((mass): mass is number => mass !== null))].sort((a, b) => a - b);
      const items = masses.map((mass) => ({
        label: `${mass}× Sun`,
        value: `${Math.round(calculateStarTemperature(mass)).toLocaleString("en-GB")} K, ${Number(calculateStarLuminosity(mass).toPrecision(2)).toLocaleString("en-GB")} Suns bright, ${Number(calculateStarRadius(mass).toPrecision(2))}× as wide; shines for ${formatYears(calculateMainSequenceYears(mass))}, then ${starEndingOf(mass).replace("-", " ")}`,
      }));
      items.push({ label: "Photo", value: formatYears(entry.photoYears) });
      return items;
    },
    assumptions: "These are rough rules (good to about a factor of two from 0.3 to 40 Suns): real stars don't follow one power law, so the heaviest really live a few million years, not one million. The giant phase is taken as a tenth of a star's main life. The mass limits for the endings (8 and 25 Suns) are approximate and depend on how fast a star spins and how much mass it loses. All the stars are born at the same moment, and the clock runs on a stretched scale (each step is ten times longer than the one before).",
  },
};
