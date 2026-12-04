import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { Vector2 } from "../../../physics/core";
import { calculateElectricField } from "../../../physics/electromagnetism";
import { BALL_RADIUS, CHARGE_RADIUS, DEFENDER_RADIUS, GOAL, MATCHES, PITCH, PX_PER_M, kickVelocity, sourcesFor, type SoccerState } from "./rules";

const FIELD_SPOTS = Array.from({ length: 15 }, (_, i) => 1 + i * 1.5).flatMap((x) => Array.from({ length: 9 }, (_, j) => ({ x, y: 1 + j * 1.5 })));

/** A charge: a coloured puck with its sign written on it. Fixed ones stand on a dark base. */
function makeCharge(kit: Kit, fixed: boolean) {
  const holder = kit.group();
  const plus = kit.can("#e2463b", CHARGE_RADIUS * PX_PER_M, 14, holder);
  const minus = kit.can("#3f7fd1", CHARGE_RADIUS * PX_PER_M, 14, holder);
  if (fixed) kit.can("#1d2440", CHARGE_RADIUS * PX_PER_M + 5, 5, holder).position.y = kit.u(-6);
  const sign = kit.label("", 22, "#ffffff", "rgb(29 36 64 / 85%)", holder);
  sign.sprite.position.y = kit.u(26);
  return {
    show(charge: { x: number; y: number; sign: 1 | -1 } | undefined) {
      holder.visible = charge !== undefined;
      if (!charge) return;
      kit.place(holder, charge.x * PX_PER_M, charge.y * PX_PER_M, 9);
      plus.visible = charge.sign > 0;
      minus.visible = charge.sign < 0;
      sign.set(charge.sign > 0 ? "+" : "−");
    },
  };
}

function build(kit: Kit, level: number) {
  const match = MATCHES[level]!;
  kit.field("#3f9c4f");
  for (let i = 1; i < 12; i += 2) kit.place(kit.box("#4aa95a", 80, 80 * 6.75, 2), i * 80 + 40, 270, 1);
  const line = (a: [number, number], b: [number, number]) => kit.rod(kit.flat("#ffffff", 0.7), 3).span({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, 4);
  line([6, 6], [954, 6]);
  line([6, 534], [954, 534]);
  line([6, 6], [6, 534]);
  line([480, 6], [480, 534]);
  kit.place(kit.ring(kit.flat("#ffffff", 0.7), 70, 1.5), 480, 270, 4);
  const goalX = GOAL.x * PX_PER_M;
  kit.place(kit.box(kit.flat("#ffffff", 0.45), 960 - goalX, (GOAL.high - GOAL.low) * PX_PER_M, 3), (goalX + 960) / 2, ((GOAL.low + GOAL.high) / 2) * PX_PER_M, 3);
  for (const y of [GOAL.low, GOAL.high]) kit.rod("#ffffff", 7).span({ x: goalX, y: y * PX_PER_M }, { x: goalX, y: y * PX_PER_M }, 0, 44);
  kit.rod("#ffffff", 7).span({ x: goalX, y: GOAL.low * PX_PER_M }, { x: goalX, y: GOAL.high * PX_PER_M }, 44);
  kit.label("GOAL", 18).at(goalX - 26, GOAL.low * PX_PER_M - 14, 30);
  for (const defender of match.defenders) {
    const body = kit.group();
    kit.place(body, defender.x * PX_PER_M, defender.y * PX_PER_M);
    kit.can("#7048e8", DEFENDER_RADIUS * PX_PER_M, 34, body).position.y = kit.u(17);
    kit.critter("#ffd8a8", 14, body).position.y = kit.u(46);
  }
  for (const charge of match.fixed) makeCharge(kit, true).show(charge);
  const placed = Array.from({ length: match.charges }, () => makeCharge(kit, false));
  const ball = kit.group();
  kit.ball("#ffffff", BALL_RADIUS * PX_PER_M + 3, ball);
  kit.label("+", 18, "#e2463b", "rgb(255 255 255 / 0%)", ball).sprite.position.y = kit.u(20);
  const cursor = kit.ring(kit.flat("#ffd23f"), 22, 2.5);
  const aim = kit.arrow("#ffd23f", 5);
  const trail = kit.dots("#ffffff", 2.5, 40);
  // Field arrows: which way a plus ball would be pushed, longer where the field is stronger.
  const arrows = FIELD_SPOTS.map(() => kit.arrow("#d3f9d8", 2));
  const goalText = kit.label("", 64, "#1d2440", "rgb(255 210 63 / 95%)");
  goalText.at(480, 220, 80);
  const fx = kit.bits();
  let shownFor = "";

  return ({ current: state, reducedMotion }: { current: SoccerState; reducedMotion: boolean }) => {
    placed.forEach((charge, i) => charge.show(state.placed[i]));
    const key = state.placed.map((c) => `${c.x},${c.y},${c.sign}`).join(";");
    if (key !== shownFor || shownFor === "") {
      shownFor = key;
      const sources = sourcesFor(match, state.placed);
      arrows.forEach((arrow, i) => {
        const spot = FIELD_SPOTS[i]!;
        const near = spot.x >= PITCH.width || spot.y >= PITCH.height || sources.some((s) => s.position.distanceTo(new Vector2(spot.x, spot.y)) < 0.7);
        const field = near || sources.length === 0 ? null : calculateElectricField(sources, new Vector2(spot.x, spot.y));
        const strength = field?.magnitude ?? 0;
        const length = Math.min(30, Math.log10(1 + strength / 2e3) * 14);
        arrow.object.visible = length > 6;
        if (!field || length <= 6) return;
        const from = { x: spot.x * PX_PER_M, y: spot.y * PX_PER_M };
        arrow.span(from, { x: from.x + (field.x / strength) * length, y: from.y + (field.y / strength) * length }, 6);
      });
    }
    const at = state.ball ?? { ...match.start, vx: 0, vy: 0 };
    kit.place(ball, at.x * PX_PER_M, at.y * PX_PER_M, 12);
    const setup = state.phase === "setup";
    cursor.visible = setup;
    kit.place(cursor, state.cursor.x * PX_PER_M, state.cursor.y * PX_PER_M, 8);
    const velocity = kickVelocity(match);
    const start = { x: match.start.x * PX_PER_M, y: match.start.y * PX_PER_M };
    aim.span(start, setup ? { x: start.x + (velocity.vx / match.speed) * 60, y: start.y + (velocity.vy / match.speed) * 60 } : start, 12);
    trail.set(state.trail.filter((_, i) => i % 3 === 0).map((p) => ({ x: p.x * PX_PER_M, y: p.y * PX_PER_M })), undefined, 8);
    goalText.set(state.message === "GOAL!" && !reducedMotion ? "GOAL!" : "");
    fx(state.fx, 30);
  };
}

export const createSoccerView = (options: ViewOptions) => createPlaneView<SoccerState>(options, { plane: "floor", theme: "day", build, events: (state) => state.events });
