import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { ATOMIC_MASS_UNIT_MEV } from "../../../physics/core";
import { calculateTotalMassU, type Particle } from "../../../physics/nuclear";
import type { EnergyCase } from "./cases";
import { PANS, SHELF, caseOf, cardX, shelfCards, stallOf, type MarketState } from "./rules";

const COLOURS: Readonly<Record<string, string>> = Object.freeze({ n: "#c9d1e0", "H-1": "#ff6b5a", "H-2": "#ff8fb1", "H-3": "#ff4d6d", "He-3": "#ffd23f", "He-4": "#ffb02e", "Li-6": "#b9a7ff", "Li-7": "#7b5cff", "C-12": "#7a88b8", "O-16": "#5ab4ff", "Kr-92": "#3ed6a5", "Ba-141": "#5cc461", "U-235": "#3ed65a" });
const MOST_ON_PAN = 8;
const MOST_CARDS = 10;

/** A nucleus that can become any kind: a ball with its name in front. */
function nucleus(kit: Kit, size: number) {
  const holder = kit.group();
  const ball = kit.ball(COLOURS.n!, size, holder);
  const label = kit.label("", size * 0.8, "#1d2440", "rgb(255 255 255 / 80%)", holder);
  label.sprite.position.z = kit.u(size + 4);
  return (particle: Particle | null, x = 0, y = 0, scale = 1, lift = 0) => {
    holder.visible = particle !== null;
    label.sprite.visible = particle !== null;
    if (particle === null) return;
    ball.material = kit.paint(COLOURS[particle] ?? "#e9f3ff");
    label.set(particle);
    holder.scale.setScalar(scale);
    kit.place(holder, x, y, lift);
  };
}

function build(kit: Kit, level: number) {
  const stall = stallOf(level);
  kit.ground(500, "#3a2a4a", 200);
  const lanterns = Array.from({ length: stall.lanterns }, (_, i) => {
    const t = (i + 0.5) / stall.lanterns;
    const x = 40 + t * 880;
    const y = 30 + 4 * t * (1 - t) * 30 + 22;
    kit.rod("#8b6a3a", 2).span({ x, y: y - 30 }, { x, y: y - 14 }, -20);
    const lantern = kit.ball("#4a5578", 15);
    lantern.scale.y = 1.25;
    return kit.place(lantern, x, y, -20);
  });
  const { pivot } = PANS;
  const arm = PANS.after.x - pivot.x;
  kit.place(kit.box("#c98a3c", 16, 250, 30), pivot.x, pivot.y + 125, -30);
  kit.place(kit.box("#8b6a3a", 150, 18, 80), pivot.x, pivot.y + 255, -30);
  const beam = kit.rod("#ffd23f", 9);
  const pans = (["Before", "After"] as const).map((name) => {
    const plate = kit.can("#ffd23f", 80, 10);
    plate.scale.z = 0.6;
    return { name, plate, ties: [kit.rod("#ffd23f", 2.5), kit.rod("#ffd23f", 2.5)], contents: Array.from({ length: MOST_ON_PAN }, () => nucleus(kit, 20)), label: kit.label("", 19) };
  });
  const missing = kit.label("", 20);
  const cards = Array.from({ length: MOST_CARDS }, (_, i) => {
    const plate = kit.box(kit.flat("#e9f0ff"), 80, 74, 10);
    kit.place(plate, cardX(i), SHELF.y, 6);
    const count = kit.label("", 17);
    count.at(cardX(i), SHELF.y + 25, 40);
    return { plate, count, show: nucleus(kit, 19) };
  });
  const shades = ["#ffd23f", "#e9f0ff", "#8a90b0"].map((colour) => kit.flat(colour));
  const message = kit.label("", 17);
  const fx = kit.bits();

  return ({ current: state, reducedMotion }: { current: MarketState; reducedMotion: boolean }) => {
    const lit = Math.max(0, Math.floor((state.energy / stall.target) * stall.lanterns + 1e-9));
    lanterns.forEach((lantern, i) => (lantern.material = i < lit ? kit.flat("#ffd23f") : kit.paint("#4a5578")));
    const after = state.last ? state.last.reaction.after : null;
    const before = state.last ? state.last.reaction.before : state.pan;
    const massOf = (list: readonly Particle[]) => (list.length ? calculateTotalMassU(list) : 0);
    // The scale tips towards the heavier pan (the tilt exaggerated about a thousand times).
    const tilt = after === null ? 0 : Math.max(-0.22, Math.min(0.22, (massOf(before) - massOf(after)) * 8));
    const since = state.last ? state.time - state.last.at : 0;
    const angle = tilt + (state.last && !reducedMotion ? Math.exp(-since * 3) * Math.sin(since * 14) * 0.08 : 0);
    const ends = [
      { x: pivot.x - arm * Math.cos(angle), y: pivot.y + arm * Math.sin(angle) },
      { x: pivot.x + arm * Math.cos(angle), y: pivot.y - arm * Math.sin(angle) },
    ];
    beam.span(ends[0]!, ends[1]!);
    pans.forEach(({ name, plate, ties, contents, label }, side) => {
      const end = ends[side]!;
      const y = end.y + 110;
      kit.place(plate, end.x, y + 5);
      ties[0]!.span(end, { x: end.x - 70, y });
      ties[1]!.span(end, { x: end.x + 70, y });
      const list = side === 0 ? before : (after ?? []);
      const size = list.length > 4 ? 0.75 : 1;
      const columns = Math.min(list.length, 3);
      contents.forEach((show, i) => show(list[i] ?? null, end.x - (columns - 1) * 21 * size + (i % 3) * 42 * size, y - 20 * size - Math.floor(i / 3) * 40 * size, size));
      label.set(`${name}: ${list.length ? `${massOf(list).toFixed(4)} u` : side === 1 ? "?" : "empty"}`);
      label.at(end.x, y + 32, 50);
    });
    if (state.last) {
      const difference = (Math.abs(state.last.q) / ATOMIC_MASS_UNIT_MEV).toFixed(4);
      missing.set(state.last.q > 0 ? `Missing ${difference} u → +${state.last.q.toFixed(1)} MeV` : `Extra ${difference} u ← ${state.last.q.toFixed(1)} MeV`);
    } else {
      missing.set("");
    }
    missing.at(pivot.x, pivot.y - 36, 50);
    const shelf = shelfCards(level, state);
    cards.forEach(({ plate, count, show }, i) => {
      const particle = shelf[i] ?? null;
      const left = particle ? (state.shelf[particle] ?? 0) : 0;
      plate.visible = particle !== null;
      plate.material = shades[i === state.selected ? 0 : left > 0 ? 1 : 2]!;
      count.set(particle ? `× ${left}` : "");
      show(particle, cardX(i), SHELF.y - 8, left > 0 ? 1 : 0.7, 24);
    });
    message.set(state.message ?? "");
    message.at(480, 400, 90);
    fx(state.fx, 50);
  };
}

/** An energy case: the clues on signs and a marker on a ruler. */
function buildCase(kit: Kit, entry: EnergyCase) {
  kit.ground(500, "#3a2a4a", 200);
  entry.clues.forEach((clue, i) => {
    kit.place(kit.box("#5a4a72", 520, 46, 16), 480, 150 + i * 58, -20);
    kit.label(clue, 19).at(480, 150 + i * 58, 10);
  });
  const xOf = (value: number) => 180 + (value / entry.knobs.value.maximum) * 600;
  kit.place(kit.box("#c98a3c", 620, 12, 20), 480, 372, 0);
  for (let i = 0; i <= 10; i += 1) {
    const value = (entry.knobs.value.maximum * i) / 10;
    kit.place(kit.box("#ffd23f", 3, 22, 8), xOf(value), 372, 12);
    if (i % 2 === 0) kit.label(String(value), 14).at(xOf(value), 400, 20);
  }
  const weight = kit.ball("#ffd23f", 16);
  const reading = kit.label("", 24);
  const say = kit.caption(480, 78, 64, 17);
  return ({ current: state }: { current: MarketState }) => {
    const value = state.lab!.tune.values.value;
    kit.place(weight, xOf(value), 348, 12);
    reading.set(entry.text(value));
    reading.at(480, 440, 30);
    say(state.lab!.judged?.message ?? entry.goal);
  };
}

export const createMarketView = (options: ViewOptions) =>
  createPlaneView<MarketState>(options, {
    plane: "wall",
    theme: "night",
    build: (kit, level) => {
      const found = caseOf(level);
      return found ? buildCase(kit, found) : build(kit, level);
    },
    events: (state) => state.events,
  });
