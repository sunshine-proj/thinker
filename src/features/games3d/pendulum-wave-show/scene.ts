import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BAR_Y, PATTERN, PX_PER_M, RELEASE_ANGLE, ballX, bobY, lengthOf, pictured, showLevelOf, type PendulumShowState } from "./rules";

const COLOURS = ["#ff6b5a", "#ff9a1f", "#ffd23f", "#3ed6a5", "#5ab4ff", "#7b5cff", "#ff8fb1", "#e9f3ff"];
/** The 8° swing is drawn this many times wider, so it can be seen. */
const SWAY = 3;

function build(kit: Kit, level: number) {
  const entry = showLevelOf(level);
  const last = entry.design.length - 1;
  kit.ground(535, "#26305e", 220);
  const panelMiddle = (ballX(level, 0) + ballX(level, last)) / 2;
  const panelWide = ballX(level, last) - ballX(level, 0) + 90;
  kit.place(kit.box("#0b1030", panelWide, 2 * PATTERN.swing + 56, 6), panelMiddle, PATTERN.y + 8, -30);
  kit.label("Seen from above", 19).at(ballX(level, last) + 140, 96, 0);
  kit.place(kit.box("#8fa3c8", panelWide - 20, 10, 24), panelMiddle, BAR_Y - 5);
  for (const x of [ballX(level, 0) - 40, ballX(level, last) + 40]) kit.rod("#8fa3c8", 8).span({ x, y: BAR_Y }, { x, y: 535 }, -10);

  const balls = entry.design.map((_, ball) => {
    const colour = COLOURS[ball % COLOURS.length]!;
    const x = ballX(level, ball);
    kit.rod("#4a5578", 2).span({ x, y: PATTERN.y - PATTERN.swing }, { x, y: PATTERN.y + PATTERN.swing }, -24);
    const target = kit.ring(kit.flat("#fff2b3"), 14, 1.8);
    const above = kit.ball(colour, 10);
    const verdict = kit.label("", 18);
    const string = kit.rod("#e9f3ff", 2);
    const bob = kit.ball(colour, 13);
    const chosen = kit.ring(kit.flat("#fff2b3"), 19, 2.5);
    return { x, target, above, verdict, string, bob, chosen };
  });
  const pip = kit.group();
  kit.can("#2d6a9f", 18, 44, pip).position.y = kit.u(22);
  kit.critter("#ffcf99", 24, pip).position.y = kit.u(66);
  kit.place(pip, 880, 535, 20);
  const fx = kit.bits();

  return ({ current: state }: { current: PendulumShowState }) => {
    const moment = entry.moments[Math.min(state.running ? state.moment : 0, entry.moments.length - 1)]!;
    const wanted = pictured(level, moment);
    balls.forEach(({ x, target, above, verdict, string, bob, chosen }, ball) => {
      const angle = state.bobs[ball]!.angle;
      kit.place(target, x, PATTERN.y - wanted[ball]! * PATTERN.swing, -16);
      kit.place(above, x, PATTERN.y - (angle / RELEASE_ANGLE) * PATTERN.swing, -14);
      const judged = state.pause > 0 || (!state.running && state.shows > 0 && !state.won);
      verdict.set(judged ? (state.matched[ball] ? "✓" : "✗") : state.hints && state.hints[ball] !== "ok" ? (state.hints[ball] === "shorter" ? "↑" : "↓") : "");
      verdict.at(x, PATTERN.y + PATTERN.swing + 22, 20);
      // The strings swing towards and away from you.
      const length = lengthOf(state.swings[ball]!) * PX_PER_M;
      const y = bobY(state.swings[ball]!);
      const depth = length * Math.sin(angle) * SWAY;
      string.span({ x, y: BAR_Y }, { x, y }, 0, depth);
      kit.place(bob, x, y, depth);
      chosen.visible = ball === state.selected && !state.running;
      kit.place(chosen, x, y, depth);
    });
    fx(state.fx, 30);
  };
}

export const createPendulumShowView = (options: ViewOptions) => createPlaneView<PendulumShowState>(options, { plane: "wall", theme: "night", build, events: (state) => state.events });
