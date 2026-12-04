import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { cellKey, type GridPiece } from "../../../physics/quantum";
import type { DialCase } from "./dials";
import { CELL, COLS, FLIGHT, ORIGIN, PIECE_OPTIONS, ROWS, cellCentre, dialOf, doorSpot, ghostLevelOf, type GhostState } from "./rules";

const percent = (p: number) => `${Math.round(p * 100)}%`;
const key = (piece: GridPiece | null | undefined) => (!piece ? "" : "slant" in piece ? `${piece.kind}${piece.slant}` : piece.kind);

/** The model of one piece, standing in a room. */
function makePiece(kit: Kit, piece: GridPiece, x: number, y: number) {
  const made = kit.group();
  const h = CELL * 0.36;
  if (piece.kind === "splitter" || piece.kind === "mirror") {
    const up = piece.slant === "/" ? -1 : 1;
    const skin = piece.kind === "splitter" ? kit.flat("#7fd0ff", 0.75) : kit.flat("#ffffff");
    kit.rod(skin, 8, made).span({ x: x - h, y: y - up * h }, { x: x + h, y: y + up * h }, 14);
    if (piece.kind === "mirror") kit.rod(kit.flat("#6b7aa8"), 4, made).span({ x: x - h + 4, y: y - up * h - 4 * up }, { x: x + h + 4, y: y + up * h - 4 * up }, 10);
  } else if (piece.kind === "phase") {
    kit.place(kit.box("#b9a7ff", 18, 2 * h, 14, made), x, y, 12);
    kit.label("½", 17, "#1d2440", "rgb(255 255 255 / 70%)", made).at(x, y, 30);
  } else if (piece.kind === "eye") {
    const white = kit.place(kit.ball("#ffffff", 17, made), x, y, 10);
    white.scale.set(1.3, 0.75, 0.6);
    kit.place(kit.ball("#3f7fd1", 8, made), x, y, 24);
  } else {
    const body = kit.place(kit.ball("#ffb347", 17, made), x, y + 8, 10);
    body.scale.set(1.3, 0.85, 0.8);
    for (const side of [-1, 1]) kit.place(kit.cone("#ffb347", 7, 14, made), x + side * 13, y - 10, 12);
    kit.label("zzz", 13, "#1d2440", "rgb(255 255 255 / 70%)", made).at(x + 20, y - 24, 30);
  }
  return made;
}

function buildHouse(kit: Kit, level: number) {
  const entry = ghostLevelOf(level);
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) kit.place(kit.box((col + row) % 2 === 0 ? "#3a3280" : "#322b70", CELL - 2, CELL - 2, 6), ORIGIN.x + (col + 0.5) * CELL, ORIGIN.y + (row + 0.5) * CELL, -20);
  }
  const source = cellCentre(cellKey(0, entry.sourceRow));
  kit.place(kit.ball(kit.flat("#ffd23f"), 16), ORIGIN.x - 34, source.y, 0);
  kit.label("lantern", 13).at(ORIGIN.x - 34, source.y + 30, 20);
  for (const slot of entry.slots) {
    const c = cellCentre(slot);
    const h = CELL / 2 - 5;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h]] as const;
    corners.forEach(([x, y], i) => {
      const [nx, ny] = corners[(i + 1) % 4]!;
      kit.rod(kit.flat("#d9cf8f", 0.6), 2).span({ x: c.x + x, y: c.y + y }, { x: c.x + nx, y: c.y + ny }, -12);
    });
  }
  const cursor = kit.ring(kit.flat("#ffd23f"), CELL * 0.44, 2.5);
  const placed = entry.slots.map((slot) => {
    const c = cellCentre(slot);
    return PIECE_OPTIONS.filter((piece): piece is GridPiece => piece !== null).map((piece) => ({ id: key(piece), model: makePiece(kit, piece, c.x, c.y) }));
  });
  for (const [spot, piece] of Object.entries(entry.fixed)) makePiece(kit, piece, cellCentre(spot).x, cellCentre(spot).y);
  for (const door of entry.doors) {
    const spot = doorSpot(door);
    const gold = entry.gold.includes(door.id);
    kit.place(kit.disc(kit.flat(gold ? "#ffd23f" : "#aebbe8"), 17), spot.x, spot.y, 0);
    kit.label(gold ? `${door.id}★` : door.id, 17).at(spot.x, spot.y, 30);
  }
  const cloud = kit.dots("#e9e1ff", 13, COLS * ROWS);
  const ghost = kit.critter("#f4f1ff", 19);
  const hand = Object.keys(entry.inventory) as (keyof typeof entry.inventory)[];
  const names = { splitter: "Splitter", mirror: "Mirror", phase: "Half-wave", eye: "Eye" } as const;
  const pieces = hand.map(() => kit.label("", 16));
  const chances = entry.doors.map(() => kit.label("", 17));
  const say = kit.caption(842, 308, 28, 14);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GhostState>) => {
    const building = state.phase === "build";
    const at = cellCentre(entry.slots[state.cursor]!);
    cursor.visible = building;
    kit.place(cursor, at.x, at.y, -8);
    entry.slots.forEach((slot, index) => {
      const here = key(state.placed[slot]);
      for (const piece of placed[index]!) piece.model.visible = piece.id === here;
    });
    hand.forEach((kind, index) => {
      const used = Object.values(state.placed).filter((piece) => piece?.kind === kind).length;
      pieces[index]!.set(`${names[kind]} ${entry.inventory[kind]! - used} of ${entry.inventory[kind]}`);
      pieces[index]!.at(842, 108 + index * 28, 20);
    });
    const flight = state.phase === "flying" && state.judged ? state.time - state.flightAt : null;
    // The ghost's cloud: how much of it passes through each room.
    const cells = flight === null || flight > FLIGHT ? [] : state.judged!.result.branches.filter((branch) => branch.eye === null).flatMap((branch) => Object.entries(branch.pass.cells));
    cloud.set(cells.map(([spot]) => cellCentre(spot)), (i) => Math.sqrt(Math.min(1, cells[i]![1])) * Math.min(1, (flight ?? 0) / 0.8) * (reducedMotion ? 1 : 1 + 0.12 * Math.sin(time * 5 + i)), -4);
    const shown = flight !== null && flight >= FLIGHT ? state.judged!.outcome : null;
    const door = shown && entry.doors.find((candidate) => candidate.id === shown.id);
    const spot = door ? doorSpot(door) : shown?.kind === "absorbed" ? cellCentre(shown.id) : null;
    ghost.visible = building || spot !== null;
    if (spot) kit.place(ghost, spot.x, spot.y - 30, 30);
    else kit.place(ghost, ORIGIN.x - 34, source.y - 34, 10);
    entry.doors.forEach((candidate, index) => {
      chances[index]!.set(flight === null ? "" : `Door ${candidate.id}: ${percent(state.judged!.result.doors[candidate.id] ?? 0)}`);
      chances[index]!.at(842, 200 + index * 30, 20);
    });
    say(state.message);
    sparks(state.fx, 50);
  };
}

const CENTRE = { x: 300, y: 220 };

function buildDial(kit: Kit, entry: DialCase) {
  kit.place(kit.disc(kit.flat("#241f55"), 108), CENTRE.x, CENTRE.y, -20);
  kit.place(kit.ring(kit.flat("#8a7bd8"), 108, 4), CENTRE.x, CENTRE.y, 0);
  const needle = kit.rod(kit.flat("#ffd23f"), 10);
  // The windows of the polarizer puzzle: upright first, flat last.
  if (entry.id === "the-third-polarizer") {
    kit.rod(kit.flat("#7fd0ff", 0.7), 6).span({ x: CENTRE.x, y: CENTRE.y - 108 }, { x: CENTRE.x, y: CENTRE.y + 108 }, -8);
    kit.rod(kit.flat("#ff8fb1", 0.7), 6).span({ x: CENTRE.x - 108, y: CENTRE.y }, { x: CENTRE.x + 108, y: CENTRE.y }, -10);
  }
  const reading = kit.label("", 22);
  kit.label("← drag across →", 15).at(CENTRE.x, 352, 30);
  const bars = entry.outcomes.map((_name, index) => {
    const x = 600 + index * 150;
    const fill = kit.box(index ? "#8fa3c8" : "#b9a7ff", 70, 100, 30);
    kit.place(kit.box("#322b70", 78, 6, 40), x, 330, 0);
    return { x, fill, name: kit.label("", 17) };
  });
  const goal = kit.label(`Wanted: ${entry.outcomes[0]} ${entry.target * 100}%`, 18);
  goal.at(675, 100, 30);
  const ghost = kit.critter("#f4f1ff", 20);
  const say = kit.caption(480, 392, 68, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GhostState>) => {
    const dial = state.dial!;
    const angle = dial.tune.values.angle;
    const radians = (angle * Math.PI) / 180;
    needle.span(CENTRE, { x: CENTRE.x + 100 * Math.sin(radians), y: CENTRE.y - 100 * Math.cos(radians) }, 20);
    reading.set(`${entry.name} ${angle}°`);
    reading.at(CENTRE.x, 94, 30);
    const judged = dial.judged;
    bars.forEach((bar, index) => {
      // Nothing is known until the ghost is released.
      const p = judged ? (index ? 1 - judged.chance : judged.chance) : 0;
      bar.fill.visible = p > 0.004;
      bar.fill.scale.y = Math.max(0.01, p * 1.8);
      kit.place(bar.fill, bar.x, 327 - p * 90, 0);
      bar.name.set(`${entry.outcomes[index]} ${judged ? `${(p * 100).toFixed(1)}%` : "?"}`);
      bar.name.at(bar.x, 352, 30);
    });
    kit.place(ghost, 130, 200 + (reducedMotion ? 0 : Math.sin(time * 2) * 10), 20);
    say(state.message);
    sparks(state.fx, 50);
  };
}

export const createGhostView = (options: ViewOptions) => createPlaneView<GhostState>(options, { plane: "wall", theme: "night", build: (kit, level) => { const found = dialOf(level); return found ? buildDial(kit, found) : buildHouse(kit, level); }, events: (state) => state.events });
