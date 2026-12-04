import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BALL_RACK, BLOCKS_FROM, BLOCK_SPACING, FLOOR_Y, FOOT_X, MAX_HEIGHT, PX_PER_M, ROLL_SECONDS, lastBlockX, rackSpot, rallyOf, rampTop, slid, type RallyState } from "./rules";

const radiusOf = (kg: number) => 7 + 18 * Math.cbrt(kg);
const COLOURS = ["#ff6b6b", "#4dabf7", "#51cf66"];

function build(kit: Kit, level: number) {
  const rally = rallyOf(level);
  kit.ground(FLOOR_Y, "#c98b4f");
  // Height marks beside the ramp, read-only.
  for (let h = 0.25; h <= MAX_HEIGHT; h += 0.25) kit.label(`${h.toFixed(2)} m`, 13).at(40, FLOOR_Y - h * PX_PER_M, -30);

  const slope = kit.rod("#b197fc", 14);
  const post = kit.rod("#845ef7", 10);
  const size = 14 * Math.cbrt(rally.blockKg / 0.2);
  const blocks = Array.from({ length: rally.blocks }, (_, i) => {
    const block = kit.box(COLOURS[i % 3]!, 11, size * 1.8, 40);
    kit.place(block, FOOT_X + (BLOCKS_FROM + i * BLOCK_SPACING) * PX_PER_M, FLOOR_Y - size * 0.9);
    return block;
  });
  const start = lastBlockX(level);
  const zone = (rally.bellTo - rally.bellFrom) * PX_PER_M;
  kit.place(kit.box(kit.flat("#51cf66"), zone, 6, 70), start + rally.bellFrom * PX_PER_M + zone / 2, FLOOR_Y - 3);
  const bellX = start + ((rally.bellFrom + rally.bellTo) / 2) * PX_PER_M;
  const bell = kit.group();
  kit.cone("#ffd23f", 18, 28, bell);
  kit.place(bell, bellX, FLOOR_Y - 80, -30);
  kit.rod("#4a5578", 4).span({ x: bellX, y: FLOOR_Y }, { x: bellX, y: FLOOR_Y - 70 }, -40);
  kit.label("BELL", 16, "#a67c00").at(bellX, FLOOR_Y - 112, -20);

  const rack = rally.fixedHeight
    ? BALL_RACK.map((kg, i) => {
        const spot = rackSpot(i);
        kit.place(kit.ball("#e8590c", radiusOf(kg) * 0.8), spot.x, spot.y - 6, 70);
        kit.label(`${kg} kg`, 15).at(spot.x, spot.y + 20, 90);
        const mark = kit.ring(kit.flat("#1d2440"), 26, 2.5);
        kit.place(mark, spot.x, spot.y - 6, 70);
        return mark;
      })
    : [];
  const ball = kit.group();
  const body = kit.ball("#e8590c", 20, ball);
  const weight = kit.label("", 15, "#ffffff", "rgb(29 36 64 / 85%)", ball);
  weight.sprite.position.y = kit.u(30);

  return ({ current: state, time }: { current: RallyState; time: number }) => {
    const top = rampTop(state.height);
    slope.span(top, { x: FOOT_X, y: FLOOR_Y }, 0);
    post.span(top, { x: top.x, y: FLOOR_Y }, -24);
    const radius = radiusOf(state.ball);
    body.scale.setScalar(radius / 20);
    weight.set(`${state.ball} kg`);
    // The ball runs down the ramp in the first part of the roll, then reaches the first block.
    const t = state.released ? Math.min(1, state.time / ROLL_SECONDS) : 0;
    const down = Math.min(1, (t / 0.75) ** 2);
    const flat = Math.max(0, (t - 0.75) / 0.25);
    const x = state.released ? top.x + (FOOT_X - top.x) * down + flat * (BLOCKS_FROM * PX_PER_M - radius - 6) : top.x;
    const y = state.released ? top.y + (FLOOR_Y - top.y) * down : top.y;
    kit.place(ball, x, y - radius - (down < 1 ? 5 : 0), 0);
    ball.scale.setScalar(state.dragging ? 1.2 : 1);
    const last = blocks.at(-1)!;
    kit.place(last, Math.min(1300, start + slid(state) * PX_PER_M), FLOOR_Y - size * 0.9);
    const rang = state.result !== null && state.result.slide >= rally.bellFrom && state.result.slide <= rally.bellTo && slid(state) >= state.result.slide - 0.01;
    bell.rotation.z = rang ? 0.35 * Math.sin(time * 18) : 0;
    rack.forEach((mark, i) => {
      mark.visible = BALL_RACK[i] === state.ball;
    });
  };
}

export const createRallyView = (options: ViewOptions) => createPlaneView<RallyState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
