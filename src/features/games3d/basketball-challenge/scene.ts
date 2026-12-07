import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateReboundHeight } from "../../../physics/mechanics";
import { DROP, REBOUND } from "./cases";
import { BALL_RADIUS, BOARD_OFFSET, FLOOR_Y, PX_PER_M, RELEASE_HEIGHT, RIM_HEIGHT, RIM_RADIUS, caseOf, courtOf, hoopVerdict, stageX, stageY, type HoopState } from "./rules";

const floor = (kit: Kit) => kit.ground(FLOOR_Y, "#d9a05b", 200, -40);

/** The bounce levels: a drop beside a height scale, 200 px per metre. */
function buildDrop(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  const second = entry.id === "the-second-bounce";
  floor(kit);
  const at = (metres: number) => FLOOR_Y - metres * 200;
  const mark = (metres: number, text: string, colour: string) => {
    kit.rod(kit.flat(colour), 3).span({ x: 300, y: at(metres) }, { x: 660, y: at(metres) }, -10);
    kit.label(text, 18).at(240, at(metres), 20);
  };
  mark(DROP, `drop ${DROP} m`, "#495057");
  mark(REBOUND, second ? "1st bounce" : `target ${REBOUND} m`, "#2b8a3e");
  const marker = kit.rod(kit.flat("#e8590c"), 5);
  const name = kit.label("", 18);
  const ball = kit.ball("#e8590c", 22);
  const note = kit.caption(480, 70, 60);
  let shot = 0;
  let since = 0;

  return ({ current: state, time, reducedMotion }: FrameView<HoopState>) => {
    const lab = state.lab!;
    const set = lab.tune.values.value;
    if (lab.shots !== shot) {
      shot = lab.shots;
      since = time;
    }
    // The rebound the player's ball makes: of e in the first level, the true second bounce in the other.
    const rebound = second ? calculateReboundHeight(REBOUND, Math.sqrt(REBOUND / DROP)) : calculateReboundHeight(DROP, set);
    const shown = second ? set : lab.judged ? rebound : null;
    marker.mesh.visible = shown !== null;
    if (shown !== null) marker.span({ x: 600, y: at(shown) }, { x: 740, y: at(shown) }, 10);
    name.set(shown === null ? "" : `${shown.toFixed(2)} m`);
    name.at(800, at(shown ?? 0), 20);
    let height = second ? REBOUND : DROP;
    if (lab.shots > 0) {
      const down = Math.sqrt((2 * height) / 9.81);
      const age = reducedMotion ? down * 2 : time - since;
      const up = Math.sqrt((2 * rebound) / 9.81);
      height = age < down ? height - 4.905 * age * age : age < down + up ? rebound - 4.905 * (down + up - age) ** 2 : rebound;
    }
    kit.place(ball, 480, at(Math.max(0, height)) - 22, 10);
    note(lab.judged?.message ?? "");
  };
}

function buildCourt(kit: Kit, level: number) {
  const court = courtOf(level);
  floor(kit);
  const rimX = stageX(court.distance);
  const board = stageX(court.distance + BOARD_OFFSET);
  kit.place(kit.box(kit.flat("#ffffff", 0.85), 8, 1.15 * PX_PER_M, 90), board + 4, stageY(RIM_HEIGHT + 0.475), 0);
  kit.place(kit.can("#495057", 7, RIM_HEIGHT * PX_PER_M), board + 20, stageY(RIM_HEIGHT / 2), -20);
  const rim = kit.ring("#e8590c", RIM_RADIUS * PX_PER_M, 3);
  rim.rotation.x = Math.PI / 2;
  kit.place(rim, rimX, stageY(RIM_HEIGHT), 0);
  const net = kit.can(kit.flat("#ffffff", 0.35), RIM_RADIUS * PX_PER_M * 0.6, 26, undefined, RIM_RADIUS * PX_PER_M);
  kit.place(net, rimX, stageY(RIM_HEIGHT) + 14, 0);
  if (court.defender) {
    const { x, height } = court.defender;
    kit.place(kit.box("#7048e8", 20, height * PX_PER_M - 20, 40), stageX(x), stageY(height / 2) + 10, 0);
    kit.place(kit.critter("#d0bfff", 13), stageX(x), stageY(height) + 13, 0);
    kit.label(`${height} m`, 15).at(stageX(x), stageY(height) - 16, 30);
  }
  kit.place(kit.box("#1c7ed6", 24, 90, 24), stageX(0) - 20, stageY(0.7), 0);
  kit.place(kit.critter("#ffd8a8", 18), stageX(0) - 20, stageY(1.6), 0);
  const aim = kit.arrow("#364fc7", 5);
  const ball = kit.ball("#e8590c", BALL_RADIUS * PX_PER_M + 2);
  const seam = kit.ring("#5c2b06", BALL_RADIUS * PX_PER_M + 2, 0.8);
  const trail = kit.dots("#f08c00", 3, 140);
  const note = kit.caption(480, 70, 60);

  return ({ current: state }: FrameView<HoopState>) => {
    const { angle, speed } = state.tune.values;
    const radians = (angle * Math.PI) / 180;
    const hand = { x: stageX(0), y: stageY(RELEASE_HEIGHT) };
    aim.span(hand, { x: hand.x + Math.cos(radians) * speed * 9, y: hand.y - Math.sin(radians) * speed * 9 }, 16);
    const where = state.ball ? { x: stageX(state.ball.x), y: stageY(state.ball.y) } : state.scored ? { x: rimX, y: stageY(RIM_HEIGHT - 0.5) } : hand;
    kit.place(ball, where.x, where.y, 0);
    kit.place(seam, where.x, where.y, 0);
    seam.rotation.z = -(state.ball?.x ?? 0) * 3;
    trail.set(state.trail.filter((_, i) => i % 8 === 0).map((point) => ({ x: stageX(point.x), y: stageY(point.y) })));
    note(state.shots > 0 ? hoopVerdict(state, level).message : "");
  };
}

export const createHoopView = (options: ViewOptions) => createPlaneView<HoopState>(options, { plane: "wall", theme: "lab", build: (kit, level) => (caseOf(level) ? buildDrop(kit, level) : buildCourt(kit, level)), events: (state) => state.events });
