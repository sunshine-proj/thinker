import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateMixedActivityFraction, calculateRemainingFraction } from "../../../physics/nuclear";
import { CLOCKS, MEASURABLE, MIXTURE, MIXTURE_TARGET, READING_END, READING_HOURS, READING_START, formatYears, remainingIn, type DecayCase } from "./decay";
import { CLOCK_SPOTS, GRAPH, MAX_U, caseOf, digOf, findNow, halfLivesAt, type FossilState } from "./rules";

const { left, right, top, bottom } = GRAPH;
const heightOf = (fraction: number) => bottom - fraction * (bottom - top);
const COUNT = 120;

function axes(kit: Kit) {
  kit.rod("#e9f0ff", 4).span({ x: left, y: bottom }, { x: right + 10, y: bottom });
  kit.rod("#e9f0ff", 4).span({ x: left, y: bottom }, { x: left, y: top - 10 });
}

function buildDig(kit: Kit, level: number) {
  const dig = digOf(level);
  axes(kit);
  kit.dots("#9aa9c9", 3, COUNT).set(Array.from({ length: COUNT }, (_, i) => {
    const u = (i / (COUNT - 1)) * MAX_U;
    return { x: left + (u / MAX_U) * (right - left), y: heightOf(0.5 ** halfLivesAt(u)) };
  }));
  kit.label("all left", 15).at(left - 46, top, 20);
  kit.label("none", 15).at(left - 34, bottom, 20);
  const now = kit.rod("#2bd98a", 4);
  const nowText = kit.label("", 17);
  const marker = kit.rod("#ffd23f", 4);
  const knot = kit.ball("#ffd23f", 11);
  const age = kit.label("", 17);
  const clocks = dig.chooseClock
    ? CLOCK_SPOTS.map((spot, i) => {
        kit.place(kit.disc(kit.flat(i ? "#c98a3c" : "#5ab4ff"), 34), spot.x, spot.y, 0);
        kit.label(CLOCKS[i]!.name, 15).at(spot.x, spot.y + 46, 20);
        const ring = kit.ring(kit.flat("#ffd23f"), 40, 4);
        kit.place(ring, spot.x, spot.y, 4);
        return ring;
      })
    : [];
  const name = kit.label("", 22);
  name.at(480, 114, 30);
  const say = kit.caption(480, 74, 64, 17);
  const sparks = kit.bits();

  return ({ current: state }: FrameView<FossilState>) => {
    const find = findNow(level, state);
    const fraction = remainingIn(find, state.clock);
    const y = heightOf(fraction);
    now.span({ x: left, y }, { x: right, y }, 6);
    nowText.set(fraction < MEASURABLE.minimum ? "left: too little to measure" : fraction > MEASURABLE.maximum ? "left: almost all" : `left: ${(fraction * 100).toFixed(1)} %`);
    nowText.at(right - 80, y - 18, 30);
    const u = state.tune.values.u;
    const x = left + (u / MAX_U) * (right - left);
    marker.span({ x, y: bottom }, { x, y: top }, 10);
    kit.place(knot, x, heightOf(0.5 ** halfLivesAt(u)), 14);
    age.set(formatYears(halfLivesAt(u) * CLOCKS[state.clock]!.halfLifeYears));
    age.at(x, bottom + 26, 40);
    clocks.forEach((ring, i) => (ring.visible = i === state.clock));
    name.set(`${find.name} · find ${Math.min(state.dated + 1, dig.finds.length)} of ${dig.finds.length}`);
    say(state.last && state.last !== "right" ? "Look again at where the curve meets the green line." : dig.goal);
    sparks(state.fx, 40);
  };
}

function buildCase(kit: Kit, entry: DecayCase) {
  const { minimum, maximum } = entry.knobs.value;
  axes(kit);
  const dots = kit.dots("#9aa9c9", 3, COUNT);
  const marker = kit.rod("#ffd23f", 4);
  const knot = kit.ball("#ffd23f", 11);
  const goal = kit.rod("#2bd98a", 4);
  const flasks = entry.kind === "chain" ? [kit.ball("#5ab4ff", 44), kit.ball("#ff8fb1", 22)] : [];
  if (flasks.length) {
    kit.place(flasks[0]!, 420, 270, 0);
    kit.place(flasks[1]!, 560, 290, 0);
    kit.label("Mo-99 (parent)", 16).at(420, 340, 30);
    kit.label("Tc-99m (daughter)", 16).at(570, 340, 30);
  }
  if (entry.kind === "readings") {
    const x = left + (READING_HOURS / 20) * (right - left);
    kit.place(kit.ball("#2bd98a", 10), x, heightOf(READING_END / READING_START), 20);
    kit.place(kit.ball("#2bd98a", 10), left, top, 20);
    kit.label(`${READING_START} Bq at the start`, 15).at(left + 100, top - 14, 20);
    kit.label(`${READING_END} Bq at ${READING_HOURS} h`, 15).at(x, heightOf(READING_END / READING_START) - 24, 40);
  }
  if (entry.kind === "mixture") {
    goal.span({ x: left, y: heightOf(MIXTURE_TARGET) }, { x: right, y: heightOf(MIXTURE_TARGET) });
    kit.label(`${MIXTURE_TARGET * 100} %`, 15).at(left - 34, heightOf(MIXTURE_TARGET), 20);
  }
  goal.mesh.visible = entry.kind === "mixture";
  const text = kit.label("", 18);
  const say = kit.caption(480, 74, 68, 17);

  return ({ current: state }: FrameView<FossilState>) => {
    const value = state.lab!.tune.values.value;
    const tested = state.lab!.judged?.value === value;
    const x = left + ((value - minimum) / (maximum - minimum)) * (right - left);
    marker.mesh.visible = knot.visible = entry.kind !== "readings";
    marker.span({ x, y: bottom }, { x, y: top }, -4);
    // The curve the setting stands for: the chosen half-life, or (only after testing) the mixture's decay.
    if (entry.kind === "readings") {
      dots.set(Array.from({ length: COUNT }, (_, i) => {
        const hours = (i / (COUNT - 1)) * 20;
        return { x: left + (hours / 20) * (right - left), y: heightOf(calculateRemainingFraction(value, hours)) };
      }));
    } else if (entry.kind === "mixture" && tested) {
      dots.set(Array.from({ length: COUNT }, (_, i) => {
        const days = (i / (COUNT - 1)) * value;
        return { x: left + (days / maximum) * (right - left), y: heightOf(calculateMixedActivityFraction(MIXTURE, days)) };
      }));
    } else dots.set([]);
    kit.place(knot, x, entry.kind === "mixture" && tested ? heightOf(calculateMixedActivityFraction(MIXTURE, value)) : bottom, 14);
    text.set(entry.text(value));
    text.at(480, bottom + 28, 40);
    say(state.lab!.judged?.message ?? entry.goal);
  };
}

export const createFossilView = (options: ViewOptions) =>
  createPlaneView<FossilState>(options, { plane: "wall", theme: "night", build: (kit, level) => { const found = caseOf(level); return found ? buildCase(kit, found) : buildDig(kit, level); }, events: (state) => state.events });
