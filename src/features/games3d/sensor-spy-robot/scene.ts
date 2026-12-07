import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateEchoDelay } from "../../../physics/waves/echo";
import { GYRO_RATE, GYRO_TIME, TILT_READING } from "./cases";
import { BLOCKS, CELL, DARK_LUX, GRID, PALETTE_Y, PROGRAM, SOUND, SPOTTED_LUX, TURN_SECONDS, actionPosition, caseOf, cellAt, exitOf, lampIsOn, lightAt, museumOf, paintingOf, paletteX, programY, spyVerdict, startOf, tileCentre, tileSlope, wallDistance, type BlockId, type SpyState } from "./rules";

/** The three phone cases, drawn as a diagram on the table. */
function buildCase(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  kit.field("#2b2f45");
  const phone = kit.group();
  kit.box("#1d2440", 130, 70, 16, phone);
  kit.box(kit.flat("#74c0fc"), 108, 54, 18, phone);
  const value = kit.label("", 28);
  const note = kit.caption(480, 90, 60);
  const ramp = entry.id === "the-tilted-phone" ? kit.rod("#ff9f43", 16) : null;
  const turned = entry.id === "the-turning-phone" ? kit.rod("#ffd23f", 8) : null;
  const lamp = entry.id === "the-lamp-distance" ? kit.place(kit.ball(kit.flat("#ffd23f"), 34), 150, 300, 30) : null;
  const beam = lamp ? kit.rod(kit.flat("#ffe066", 0.7), 6) : null;
  if (ramp) {
    kit.rod("#868e96", 8).span({ x: 200, y: 420 }, { x: 760, y: 420 });
    kit.label(`reads ${TILT_READING} m/s² along the phone`, 22).at(480, 460, 20);
  }
  if (turned) {
    kit.label(`gyroscope: ${GYRO_RATE}°/s for ${GYRO_TIME} s`, 22).at(480, 450, 20);
    kit.rod("#868e96", 5).span({ x: 480, y: 290 }, { x: 680, y: 290 });
  }
  if (lamp) for (let metres = 1; metres <= 5; metres += 1) kit.label(`${metres} m`, 16).at(150 + metres * 140, 390, 10);

  return ({ current: state }: FrameView<SpyState>) => {
    const set = state.lab!.tune.values.value;
    value.set(entry.text(set));
    value.at(480, 160, 60);
    note(state.lab!.judged?.message ?? "");
    const angle = (set * Math.PI) / 180;
    if (ramp) {
      const top = { x: 240 + 380 * Math.cos(angle), y: 420 - 220 * Math.sin(angle) };
      ramp.span({ x: 240, y: 420 }, top);
      kit.place(phone, 240 + (top.x - 240) * 0.55 - 20 * Math.sin(angle), 420 + (top.y - 420) * 0.55 - 36 * Math.cos(angle), 24);
      kit.turn(phone, Math.atan2(top.y - 420, top.x - 240));
    } else if (turned) {
      kit.place(phone, 480, 290, 20);
      // Turning anticlockwise from the grey start line.
      kit.turn(phone, -angle);
      turned.span({ x: 480, y: 290 }, { x: 480 + 150 * Math.cos(angle), y: 290 - 150 * Math.sin(angle) }, 40);
    } else {
      kit.place(phone, 150 + set * 140, 300, 20);
      beam!.span({ x: 186, y: 300 }, { x: 150 + set * 140 - 66, y: 300 }, 20);
    }
  };
}

function buildMuseum(kit: Kit, level: number) {
  const museum = museumOf(level);
  kit.field("#1b2040");
  const floor: { col: number; row: number; mesh: ReturnType<Kit["box"]>; dark: ReturnType<Kit["flat"]> }[] = [];
  museum.map.forEach((line, row) => {
    for (let col = 0; col < line.length; col += 1) {
      const ch = cellAt(museum, col, row);
      const at = tileCentre(museum, col, row);
      if (museum.lamps.some((lamp) => lamp.col === col && lamp.row === row)) continue;
      if (ch === "#") {
        kit.place(kit.box("#6b4f8a", CELL - 2, CELL - 2, 26), at.x, at.y, 13);
        continue;
      }
      const dark = kit.flat("#3a4060");
      const mesh = kit.place(kit.box(dark, CELL - 3, CELL - 3, 4), at.x, at.y, 2);
      floor.push({ col, row, mesh, dark });
      const slope = tileSlope(ch);
      if (slope) {
        for (let step = 0; step < 4; step += 1) kit.place(kit.box(slope > 20 ? "#e03131" : "#ff9f43", 10, CELL - 10, 4), at.x - 18 + step * 12, at.y, 5 + step * (slope > 20 ? 7 : 3));
        kit.label(`${slope}°`, 14).at(at.x, at.y - 14, 36);
      }
    }
  });
  const lamps = museum.lamps.map((lamp) => {
    const at = tileCentre(museum, lamp.col, lamp.row);
    kit.place(kit.can("#868e96", 8, 40), at.x, at.y, 20);
    const bright = kit.place(kit.ball(kit.flat("#ffd23f"), 18), at.x, at.y, 46);
    const off = kit.place(kit.ball("#4a5578", 18), at.x, at.y, 46);
    return { lamp, bright, off };
  });
  const exit = tileCentre(museum, exitOf(museum).col, exitOf(museum).row);
  for (const [dx, dy, w, h] of [[0, -22, 48, 5], [0, 22, 48, 5], [-22, 0, 5, 48], [22, 0, 5, 48]] as const) kit.place(kit.box(kit.flat("#3ed6a5"), w, h, 4), exit.x + dx, exit.y + dy, 6);
  const painting = kit.group();
  kit.box("#c98a3c", 36, 28, 6, painting);
  kit.box(kit.flat("#74c0fc"), 26, 18, 8, painting);
  const robot = kit.group();
  kit.can("#e9ecef", 18, 18, robot).position.y = kit.u(12);
  kit.critter("#3ed6a5", 14, robot).position.y = kit.u(30);
  // The nose shows which way Pip faces.
  const nose = kit.box("#ff6b5a", 18, 6, 6, robot);
  nose.position.set(kit.u(24), kit.u(14), 0);

  const rows = Array.from({ length: museum.slots }, (_, i) => {
    kit.place(kit.box(kit.flat("#2f3860"), 192, 27, 4), PROGRAM.x, programY(i), 1);
    return { label: kit.label("", 19, "#1d2440", "rgb(255 255 255 / 95%)"), bar: kit.place(kit.box(kit.flat("#ffffff"), 8, 26, 8), PROGRAM.x - 104, programY(i), 6) };
  });
  const width = Math.min(100, 660 / museum.blocks.length) - 6;
  museum.blocks.forEach((block, i) => {
    kit.place(kit.box(BLOCKS[block].colour, width, 46, 14), paletteX(museum, i), PALETTE_Y, 7);
    const words = BLOCKS[block].label.split(" ");
    kit.label(words.slice(0, 2).join(" "), 15).at(paletteX(museum, i), PALETTE_Y - 8, 34);
    kit.label(`${words.slice(2).join(" ")} [${BLOCKS[block].key}]`.trim(), 15).at(paletteX(museum, i), PALETTE_Y + 11, 34);
  });
  const first = startOf(museum);
  const pip = tileCentre(museum, first.col, first.row);
  const echo = kit.label(`Echo ${(calculateEchoDelay(wallDistance(museum, first.col, first.row, 0), SOUND) * 1000).toFixed(2)} ms`, 17);
  echo.at(pip.x + 60, pip.y - 30, 60);
  const note = kit.caption(430, 458, 84, 17, 30);
  const bits = kit.bits();
  const short = (block: BlockId) => BLOCKS[block].label.replace("Wait till lamp goes off", "Wait for dark");

  return ({ current: state }: FrameView<SpyState>) => {
    const clock = state.phase === "coding" ? 0 : state.clock;
    for (const tile of floor) {
      const light = lightAt(museum, tile.col, tile.row, clock);
      tile.dark.color.set(light > SPOTTED_LUX ? "#c9a83a" : light > DARK_LUX ? "#6b6b80" : "#3a4060");
    }
    for (const { lamp, bright, off } of lamps) {
      bright.visible = lampIsOn(lamp, clock);
      off.visible = !bright.visible;
    }
    const at = actionPosition(state.robot, state.action);
    const centre = { x: GRID.x + (at.col + 0.5) * CELL, y: GRID.y + (at.row + 0.5) * CELL };
    kit.place(robot, centre.x, centre.y, 0);
    const turning = state.action?.kind === "turn" ? Math.min(1, state.action.t / TURN_SECONDS) : 1;
    const from = state.action?.kind === "turn" ? state.action.from.dir : state.robot.dir;
    let delta = state.robot.dir - from;
    if (delta > 2) delta -= 4;
    if (delta < -2) delta += 4;
    kit.turn(robot, ((from + delta * turning) * Math.PI) / 2);
    const spot = tileCentre(museum, paintingOf(museum).col, paintingOf(museum).row);
    if (state.carrying) kit.place(painting, centre.x, centre.y, 56);
    else kit.place(painting, spot.x, spot.y, 10);
    echo.sprite.visible = state.phase === "coding";
    rows.forEach((row, i) => {
      const block = state.program[i];
      row.label.set(block ? `${i + 1}. ${short(block)}` : "");
      row.label.at(PROGRAM.x, programY(i), 14);
      row.bar.visible = Boolean(block) && state.phase === "running" && i === state.pc;
    });
    note(state.phase === "coding" && !state.failure ? "" : spyVerdict(state, level).message);
    bits(state.fx);
  };
}

export const createSpyView = (options: ViewOptions) => createPlaneView<SpyState>(options, { plane: "floor", theme: "night", build: (kit, level) => (caseOf(level) ? buildCase(kit, level) : buildMuseum(kit, level)), events: (state) => state.events });
