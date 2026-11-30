import { drawBackdrop, drawLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateGasKT,
  calculateKTForHeight,
  calculateMaximumMixingEntropy,
  calculateMixingEntropy,
  calculatePistonBalanceHeight,
  createGas,
  stepHardDiskGas,
  type GasBox,
  type GasMolecule,
  type Piston,
} from "../../physics/thermodynamics";

/**
 * Molecule Mosh Pit (ROADMAP task 186). Gas molecules are bouncy critters in a box (a hard-disk gas,
 * src/physics/thermodynamics/hardDiskGas.ts). Heat the floor and they rush about faster: temperature is their average
 * kinetic energy, and their pushes on the piston are the gas pressure, so a hotter gas lifts the cake higher
 * (h = N k T / M g). Then open a door between two colours: they mix and never unmix on their own (entropy). Finally,
 * play Maxwell's demon and sort them by hand, which takes a lot of careful watching.
 *
 * Units: molecule mass 1, k = 1, lengths in box units (1 unit = 50 px). Temperatures are shown in kelvin with
 * k T = 2 shown as 300 K.
 */

export const UNIT_PX = 50;
export const KELVIN_PER_KT = 150;
const BOX = Object.freeze({ left: 260, floor: 500, width: 8 });
const RADIUS = 0.16;
const GRAVITY = 2;
const ROOM_KT = 2;
export const MIN_KT = 0.6;
export const MAX_KT = 12;
const KNOB_RATE = 1.5;
/** Seconds the cake must stay up at the shelf to slide onto it. */
export const DELIVERY_SECONDS = 2.5;
const MAX_SQUASHES = 3;

type Mode = "lift" | "mix" | "sort-colours" | "sort-speeds";

export interface Round {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly mode: Mode;
  readonly molecules: number;
  /** Piston and cake mass (lift rounds). */
  readonly cake: number;
  readonly shelf: number;
  readonly ceiling: number;
  readonly timeLimit: number;
}

export const ROUNDS: readonly Round[] = Object.freeze([
  { id: "cake-lift", title: "Cake lift", goal: "Heat the floor so the critters push the cake up to the shelf.", mode: "lift", molecules: 30, cake: 15, shelf: 4, ceiling: 7.5, timeLimit: 60 },
  { id: "top-shelf", title: "Top shelf", goal: "The shelf is higher. Hotter critters push harder!", mode: "lift", molecules: 30, cake: 15, shelf: 6, ceiling: 7.8, timeLimit: 60 },
  { id: "heavy-cake", title: "Heavy cake", goal: "A big chocolate cake. Don't squash it on the ceiling!", mode: "lift", molecules: 30, cake: 25, shelf: 4, ceiling: 5.8, timeLimit: 70 },
  { id: "crowded-box", title: "Crowded box", goal: "More critters share the work. Do you need more heat or less?", mode: "lift", molecules: 45, cake: 25, shelf: 4.5, ceiling: 6.3, timeLimit: 70 },
  { id: "open-the-door", title: "Open the door", goal: "Orange critters on the left, blue on the right. Open the door and watch them mix.", mode: "mix", molecules: 40, cake: 0, shelf: 0, ceiling: 5.5, timeLimit: 60 },
  { id: "colour-demon", title: "Colour demon", goal: "Be the demon! Hold the door open only for orange critters going left and blue going right. Sort 10 of each.", mode: "sort-colours", molecules: 24, cake: 0, shelf: 0, ceiling: 5.5, timeLimit: 150 },
  { id: "speed-demon", title: "Speed demon", goal: "Let fast critters go right and slow ones go left, until the right side is much hotter.", mode: "sort-speeds", molecules: 48, cake: 0, shelf: 0, ceiling: 5.5, timeLimit: 150 },
  { id: "gentle-delivery", title: "Gentle delivery", goal: "The ceiling is just above the shelf. Warm up slowly!", mode: "lift", molecules: 30, cake: 15, shelf: 5, ceiling: 6.2, timeLimit: 70 },
]);

/** Colour sort target: this many of each colour on its own side. */
export const SORT_TARGET = 10;
/** Speed sort target: right side this many times hotter than the left. */
export const HOT_RATIO = 2.5;
const DOOR = Object.freeze({ low: 1.75, high: 3.75 });

export interface MoshState {
  readonly molecules: readonly GasMolecule[];
  readonly piston: Piston | null;
  readonly floorKT: number;
  readonly doorOpen: boolean;
  readonly doorOpenings: number;
  readonly aboveShelf: number;
  readonly delivered: boolean;
  readonly squashes: number;
  readonly squashCooldown: number;
  readonly crossings: number;
  readonly hottest: number;
  readonly time: number;
  readonly tick: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const roundOf = (level: number): Round => ROUNDS[Math.min(ROUNDS.length - 1, Math.max(0, level))] as Round;

function boxOf(state: Pick<MoshState, "floorKT" | "doorOpen">, round: Round): GasBox {
  const lift = round.mode === "lift";
  return {
    width: BOX.width,
    height: round.ceiling,
    radius: RADIUS,
    mass: 1,
    floorKT: lift ? state.floorKT : null,
    partition: lift ? null : { x: BOX.width / 2, gapLow: DOOR.low, gapHigh: DOOR.high, open: state.doorOpen },
  };
}

/**
 * The piston starts where it balances at room temperature: the ideal-gas height, raised by about a fifth because the
 * critters take up room, plus the critters' radius at top and bottom.
 */
const startHeight = (round: Round) => Math.max(1.2, 1.2 * calculatePistonBalanceHeight(round.molecules, ROOM_KT, round.cake, GRAVITY) + 2 * RADIUS);

/** Scales each half's speeds so both start at exactly room temperature (a few dozen random speeds can be lopsided). */
function atRoomTemperature(molecules: readonly GasMolecule[]): GasMolecule[] {
  const middle = BOX.width / 2;
  const kt = sideKT(molecules);
  return molecules.map((molecule) => {
    const sideKt = molecule.x < middle ? kt.left : kt.right;
    const scale = sideKt > 0 ? Math.sqrt(ROOM_KT / sideKt) : 1;
    return { ...molecule, vx: molecule.vx * scale, vy: molecule.vy * scale };
  });
}

export function createRound(level: number): MoshState {
  const round = roundOf(level);
  const random = createRandom(level * 104729 + 3);
  let molecules: GasMolecule[];
  if (round.mode === "lift") {
    molecules = createGas(round.molecules, { left: RADIUS, right: BOX.width - RADIUS, bottom: RADIUS, top: startHeight(round) - RADIUS }, ROOM_KT, 1, random);
  } else if (round.mode === "mix") {
    const half = round.molecules / 2;
    molecules = [
      ...createGas(half, { left: RADIUS, right: BOX.width / 2 - RADIUS, bottom: RADIUS, top: round.ceiling - RADIUS }, ROOM_KT, 1, random, () => 0),
      ...createGas(half, { left: BOX.width / 2 + RADIUS, right: BOX.width - RADIUS, bottom: RADIUS, top: round.ceiling - RADIUS }, ROOM_KT, 1, random, () => 1),
    ];
  } else {
    // Already mixed: alternate colours across the whole box.
    molecules = createGas(round.molecules, { left: RADIUS, right: BOX.width - RADIUS, bottom: RADIUS, top: round.ceiling - RADIUS }, ROOM_KT, 1, random, (index) => (round.mode === "sort-colours" ? (index + Math.floor(index / 6)) % 2 : 0)).map((molecule) =>
      Math.abs(molecule.x - BOX.width / 2) < 0.2 ? { ...molecule, x: molecule.x + 0.3 } : molecule,
    );
  }
  molecules = atRoomTemperature(molecules);
  const piston: Piston | null = round.mode === "lift" ? { y: startHeight(round), v: 0, mass: round.cake, gravity: GRAVITY, minY: 1.2, maxY: round.ceiling } : null;
  return { molecules, piston, floorKT: ROOM_KT, doorOpen: false, doorOpenings: 0, aboveShelf: 0, delivered: false, squashes: 0, squashCooldown: 0, crossings: 0, hottest: ROOM_KT, time: 0, tick: 0, events: [] };
}

function addEvent(events: MoshState["events"], effect: SoundEffect): MoshState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-6);
}

/** Stage geometry: box units to stage pixels. */
export const toStage = (x: number, y: number) => ({ x: BOX.left + x * UNIT_PX, y: BOX.floor - y * UNIT_PX });
export const KNOB = Object.freeze({ x: 40, y: 260, width: 180 });
const doorSpot = () => toStage(BOX.width / 2, (DOOR.low + DOOR.high) / 2);

/** Which side each molecule is on, and how many of each colour are on the left. */
export function sideCounts(molecules: readonly GasMolecule[]): { readonly left: [number, number]; readonly right: [number, number] } {
  const left: [number, number] = [0, 0];
  const right: [number, number] = [0, 0];
  for (const molecule of molecules) {
    const side = molecule.x < BOX.width / 2 ? left : right;
    side[molecule.kind === 1 ? 1 : 0] += 1;
  }
  return { left, right };
}

/** k T of the molecules on each side of the door. */
export function sideKT(molecules: readonly GasMolecule[]): { readonly left: number; readonly right: number } {
  return {
    left: calculateGasKT(molecules.filter((molecule) => molecule.x < BOX.width / 2), 1),
    right: calculateGasKT(molecules.filter((molecule) => molecule.x >= BOX.width / 2), 1),
  };
}

/** Mixing entropy as a share of its largest value (two colours over two halves). */
export function mixing(molecules: readonly GasMolecule[]): number {
  const counts = sideCounts(molecules);
  const totals: [number, number] = [counts.left[0] + counts.right[0], counts.left[1] + counts.right[1]];
  const maximum = calculateMaximumMixingEntropy(totals);
  return maximum > 0 ? calculateMixingEntropy(counts.left, totals) / maximum : 0;
}

export function stepRound(state: MoshState, input: ArcadeInput, dt: number, level: number): MoshState {
  const round = roundOf(level);
  let floorKT = state.floorKT;
  let events = state.events;
  if (round.mode === "lift") {
    if (input.held.has("hotter")) floorKT += KNOB_RATE * dt;
    if (input.held.has("cooler")) floorKT -= KNOB_RATE * dt;
    const pointer = input.pointer;
    if (pointer?.down && Math.abs(pointer.y - KNOB.y) < 45 && pointer.x > KNOB.x - 20 && pointer.x < KNOB.x + KNOB.width + 20) {
      floorKT = MIN_KT + ((pointer.x - KNOB.x) / KNOB.width) * (MAX_KT - MIN_KT);
    }
    floorKT = Math.min(MAX_KT, Math.max(MIN_KT, floorKT));
  }
  let doorOpen = state.doorOpen;
  let doorOpenings = state.doorOpenings;
  if (round.mode !== "lift") {
    const door = doorSpot();
    const pointer = input.pointer;
    const touching = pointer !== null && pointer.down && Math.abs(pointer.x - door.x) < 70 && Math.abs(pointer.y - door.y) < 90;
    const tapped = input.pressed.has(POINTER_DOWN) && pointer !== null && Math.abs(pointer.x - door.x) < 70 && Math.abs(pointer.y - door.y) < 90;
    const wantOpen = input.held.has("door") || touching || tapped;
    // In the mixing round the door stays open once opened; the demon holds it open only while pressing.
    const open = round.mode === "mix" ? state.doorOpen || wantOpen : wantOpen;
    if (open && !state.doorOpen) {
      doorOpenings += 1;
      events = addEvent(events, "tap");
    }
    doorOpen = open;
  }

  const step = stepHardDiskGas(state.molecules, boxOf({ floorKT, doorOpen }, round), state.piston, dt, createRandom(state.tick * 7919 + level * 31 + 1));
  let { squashes, aboveShelf, delivered } = state;
  let squashCooldown = Math.max(0, state.squashCooldown - dt);
  if (step.pistonHitTop && squashCooldown === 0 && !state.delivered) {
    squashes += 1;
    squashCooldown = 1;
    aboveShelf = 0;
    events = addEvent(events, "bounce");
  }
  if (step.piston && !delivered) {
    // The cake must rest at the shelf without touching the ceiling.
    aboveShelf = step.piston.y >= round.shelf && step.piston.y < round.ceiling - 0.01 && !step.pistonHitTop ? aboveShelf + dt : 0;
    if (aboveShelf >= DELIVERY_SECONDS) {
      delivered = true;
      events = addEvent(events, "win");
    }
  }
  const crossings = state.crossings + step.crossings.length;
  if (step.crossings.length > 0) events = addEvent(events, "pop");
  return {
    ...state,
    molecules: step.molecules,
    piston: step.piston,
    floorKT,
    doorOpen,
    doorOpenings,
    aboveShelf,
    delivered,
    squashes,
    squashCooldown,
    crossings,
    hottest: Math.max(state.hottest, floorKT),
    time: state.time + dt,
    tick: state.tick + 1,
    events,
  };
}

export function sortedColours(molecules: readonly GasMolecule[]): number {
  const counts = sideCounts(molecules);
  return Math.min(counts.left[0], counts.right[1]);
}

function verdict(state: MoshState, level: number) {
  const round = roundOf(level);
  if (round.mode === "lift") {
    if (state.delivered) return { status: "won" as const, message: `Cake delivered${state.squashes === 0 ? " without a single squish" : ""}! The hot critters pushed it up.` };
    if (state.squashes >= MAX_SQUASHES) return { status: "lost" as const, message: "Splat! Too hot: the gas pushed the cake into the ceiling. Heat it more gently." };
  } else if (round.mode === "mix") {
    if (mixing(state.molecules) >= 0.9 && state.time > 5) return { status: "won" as const, message: "All mixed up! They'll never unmix on their own: there are far more mixed arrangements than sorted ones." };
  } else if (round.mode === "sort-colours") {
    if (sortedColours(state.molecules) >= SORT_TARGET) return { status: "won" as const, message: `Sorted, with ${state.doorOpenings} door openings! You had to watch every critter: that's the demon's hidden cost.` };
  } else {
    const kt = sideKT(state.molecules);
    const counts = sideCounts(state.molecules);
    // With the door shut each side keeps its energy, so the difference is the demon's doing, not a passing jiggle.
    if (!state.doorOpen && state.doorOpenings > 0 && kt.right >= HOT_RATIO * kt.left && counts.left[0] >= 10 && counts.right[0] >= 10) {
      return { status: "won" as const, message: `Hot on the right, cold on the left, with ${state.doorOpenings} door openings. On their own, the speeds would even out again.` };
    }
  }
  if (state.time >= round.timeLimit) {
    return { status: "lost" as const, message: round.mode === "lift" ? "The cake never reached the shelf. Hotter critters push harder: turn up the heat." : "Out of time. Sorting critters by hand is hard work!" };
  }
  const message =
    round.mode === "lift"
      ? state.piston && state.piston.y > round.ceiling - 0.4
        ? "Careful, the cake is nearly touching the ceiling!"
        : state.piston && state.piston.y >= round.shelf
          ? "At the shelf! Hold it steady…"
          : "Turn up the heat so the critters push harder."
      : round.mode === "mix"
        ? state.doorOpen
          ? `Mixing… ${Math.round(mixing(state.molecules) * 100)} % of the most mixed`
          : "Tap the door to open it."
        : round.mode === "sort-colours"
          ? `${sortedColours(state.molecules)} of ${SORT_TARGET} sorted. Open the door only for the right critters.`
          : `Right side is ${(sideKT(state.molecules).right / Math.max(0.01, sideKT(state.molecules).left)).toFixed(2)}× as hot as the left.`;
  return { status: "playing" as const, message };
}

// ---------- drawing ----------

const speedColour = (speed: number) => {
  const t = Math.min(1, speed / 4);
  return `rgb(${Math.round(90 + 165 * t)} ${Math.round(180 - 100 * t)} ${Math.round(255 - 200 * t)})`;
};

function drawCritter(context: CanvasRenderingContext2D, molecule: GasMolecule, colour: string): void {
  const spot = toStage(molecule.x, molecule.y);
  const r = RADIUS * UNIT_PX;
  context.fillStyle = colour;
  context.beginPath();
  context.arc(spot.x, spot.y, r, 0, 2 * Math.PI);
  context.fill();
  const look = Math.atan2(-molecule.vy, molecule.vx);
  context.fillStyle = "#ffffff";
  for (const dx of [-2.6, 2.6]) {
    context.beginPath();
    context.arc(spot.x + dx, spot.y - 1.5, 2.4, 0, 2 * Math.PI);
    context.fill();
  }
  context.fillStyle = "#1d2440";
  for (const dx of [-2.6, 2.6]) {
    context.beginPath();
    context.arc(spot.x + dx + Math.cos(look) * 1, spot.y - 1.5 + Math.sin(look) * 1, 1.2, 0, 2 * Math.PI);
    context.fill();
  }
}

function drawCake(context: CanvasRenderingContext2D, x: number, y: number, heavy: boolean): void {
  context.fillStyle = heavy ? "#7a4a1a" : "#ffc2d4";
  context.fillRect(x - 40, y - 34, 80, 34);
  context.fillStyle = "#ffffff";
  context.fillRect(x - 40, y - 38, 80, 8);
  context.fillStyle = "#e2463b";
  context.beginPath();
  context.arc(x, y - 44, 7, 0, 2 * Math.PI);
  context.fill();
}

function drawMosh(context: CanvasRenderingContext2D, state: MoshState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const round = roundOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 520, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  const corner = toStage(0, round.ceiling);
  const width = BOX.width * UNIT_PX;
  const height = BOX.floor - corner.y;
  context.fillStyle = "rgb(233 243 255 / 12%)";
  context.fillRect(corner.x, corner.y, width, height);
  context.strokeStyle = "#e9f3ff";
  context.lineWidth = 4;
  context.strokeRect(corner.x, corner.y, width, height);

  // Floor heater, glowing with its temperature.
  if (round.mode === "lift") {
    const heat = (state.floorKT - MIN_KT) / (MAX_KT - MIN_KT);
    context.fillStyle = `rgb(${Math.round(90 + 165 * heat)} ${Math.round(140 - 60 * heat)} ${Math.round(255 - 220 * heat)})`;
    context.fillRect(corner.x, BOX.floor, width, 14);
    // Shelf.
    const shelf = toStage(BOX.width, round.shelf);
    context.fillStyle = "#c98a3c";
    context.fillRect(shelf.x, shelf.y - 6, 120, 12);
    drawLabel(context, "Shelf", shelf.x + 60, shelf.y + 24, "night");
  }

  const fastest = Math.max(...state.molecules.map((molecule) => Math.hypot(molecule.vx, molecule.vy)), 1);
  for (const molecule of state.molecules) {
    const speed = Math.hypot(molecule.vx, molecule.vy);
    const colour = round.mode === "lift" || round.mode === "sort-speeds" ? speedColour((speed / fastest) * 4) : molecule.kind === 0 ? "#ff9f43" : "#5ab4ff";
    drawCritter(context, molecule, colour);
  }

  if (state.piston) {
    const top = toStage(0, state.piston.y);
    context.fillStyle = "#8fa3c8";
    context.fillRect(corner.x + 2, top.y - 12, width - 4, 12);
    drawCake(context, corner.x + width / 2 + (state.delivered ? width / 2 + 60 : 0), state.delivered ? toStage(0, round.shelf).y - 6 : top.y - 12, round.cake > 20);
    if (state.squashCooldown > 0.5 && !frame.reducedMotion) drawLabel(context, "Squish!", corner.x + width / 2, corner.y - 20, "night");
  }

  if (round.mode !== "lift") {
    const wallX = toStage(BOX.width / 2, 0).x;
    const low = toStage(0, DOOR.low).y;
    const high = toStage(0, DOOR.high).y;
    context.strokeStyle = "#e9f3ff";
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(wallX, BOX.floor);
    context.lineTo(wallX, low);
    context.moveTo(wallX, high);
    context.lineTo(wallX, corner.y);
    context.stroke();
    if (!state.doorOpen) {
      context.strokeStyle = "#ffd23f";
      context.beginPath();
      context.moveTo(wallX, low);
      context.lineTo(wallX, high);
      context.stroke();
    }
    drawLabel(context, state.doorOpen ? "Door open" : round.mode === "mix" ? "Tap the door" : "Hold to open", wallX, corner.y - 22, "night");
  }

  // Readouts on the right.
  const gasKT = calculateGasKT(state.molecules, 1);
  if (round.mode === "lift") {
    drawLabel(context, `Heater ${Math.round(state.floorKT * KELVIN_PER_KT)} K`, KNOB.x + KNOB.width / 2, 120, "night");
    drawLabel(context, `Critters ${Math.round(gasKT * KELVIN_PER_KT)} K`, KNOB.x + KNOB.width / 2, 160, "night");
    context.fillStyle = "rgb(233 243 255 / 25%)";
    context.beginPath();
    context.roundRect(KNOB.x - 10, KNOB.y - 10, KNOB.width + 20, 20, 10);
    context.fill();
    const knob = (state.floorKT - MIN_KT) / (MAX_KT - MIN_KT);
    context.fillStyle = "#ff7a1a";
    context.beginPath();
    context.roundRect(KNOB.x - 10, KNOB.y - 10, 20 + KNOB.width * knob, 20, 10);
    context.fill();
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(KNOB.x + KNOB.width * knob, KNOB.y, 16, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, "Heater dial", KNOB.x + KNOB.width / 2, KNOB.y - 34, "night");
  } else if (round.mode === "sort-speeds") {
    const kt = sideKT(state.molecules);
    drawLabel(context, `Left ${Math.round(kt.left * KELVIN_PER_KT)} K`, 820, 140, "night");
    drawLabel(context, `Right ${Math.round(kt.right * KELVIN_PER_KT)} K`, 820, 176, "night");
  } else {
    const counts = sideCounts(state.molecules);
    drawLabel(context, `Left: ${counts.left[0]} orange, ${counts.left[1]} blue`, 820, 120, "night");
    drawLabel(context, `Right: ${counts.right[0]} orange, ${counts.right[1]} blue`, 820, 156, "night");
    drawLabel(context, `Mixed ${Math.round(mixing(state.molecules) * 100)} %`, 820, 192, "night");
  }
  drawArt(context, characterPicture("ember", state.squashCooldown > 0 ? "surprised" : state.delivered ? "happy" : "idle"), 130, 420, 100);
}

export const moleculeMoshPit: ArcadeGameDefinition<MoshState> = {
  id: "molecule-mosh-pit",
  title: "Molecule Mosh Pit",
  worldId: "thermodynamics",
  host: "ember",
  theme: "night",
  music: "night",
  howToPlay: "Cake rounds: drag the heater dial (or hold ↑ and ↓). Door rounds: touch and hold the door (or hold Space) to open it.",
  levels: ROUNDS.map((round) => ({ id: round.id, title: round.title, goal: round.goal })),
  actions: [
    // No big touch buttons: on a phone they would cover the box. Touch players drag the heater dial and hold the door.
    { id: "hotter", label: "Hotter", keys: ["ArrowUp", "ArrowRight", "+"], hold: true },
    { id: "cooler", label: "Cooler", keys: ["ArrowDown", "ArrowLeft", "-"], hold: true },
    { id: "door", label: "Door", keys: [" ", "d"], hold: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createRound,
  step: stepRound,
  verdict,
  stars: (state, level) => {
    const round = roundOf(level);
    if (round.mode === "lift") return state.squashes === 0 ? 3 : state.squashes === 1 ? 2 : 1;
    if (round.mode === "mix") return 3;
    return state.time <= round.timeLimit / 2 ? 3 : state.time <= (3 * round.timeLimit) / 4 ? 2 : 1;
  },
  hud: (state, level) => {
    const round = roundOf(level);
    if (round.mode === "lift") {
      const height = state.piston?.y ?? 0;
      return {
        goal: { done: state.delivered ? 1 : 0, total: 1, label: "Cake delivered" },
        lives: MAX_SQUASHES - state.squashes,
        maxLives: MAX_SQUASHES,
        meter: { label: "Height", value: Math.min(1, height / round.ceiling), text: `${height.toFixed(1)} of ${round.shelf} to the shelf` },
      };
    }
    if (round.mode === "mix") return { meter: { label: "Mixed", value: mixing(state.molecules), text: `${Math.round(mixing(state.molecules) * 100)} %` } };
    if (round.mode === "sort-colours") return { goal: { done: sortedColours(state.molecules), total: SORT_TARGET, label: "Sorted" } };
    const kt = sideKT(state.molecules);
    const ratio = kt.right / Math.max(0.01, kt.left);
    return { meter: { label: "Hot ÷ cold", value: Math.min(1, ratio / HOT_RATIO), text: `${ratio.toFixed(2)}× (need ${HOT_RATIO}×)` } };
  },
  draw: drawMosh,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const round = roundOf(level);
    const kt = calculateGasKT(state.molecules, 1);
    if (round.mode === "lift") {
      return `${state.molecules.length} critters at ${Math.round(kt * KELVIN_PER_KT)} kelvin. Heater at ${Math.round(state.floorKT * KELVIN_PER_KT)} kelvin. The cake is at height ${state.piston?.y.toFixed(1)}; the shelf is at ${round.shelf} and the ceiling at ${round.ceiling}.`;
    }
    const counts = sideCounts(state.molecules);
    const sides = sideKT(state.molecules);
    return `The door is ${state.doorOpen ? "open" : "shut"}. Left: ${counts.left[0]} orange and ${counts.left[1]} blue at ${Math.round(sides.left * KELVIN_PER_KT)} kelvin. Right: ${counts.right[0]} orange and ${counts.right[1]} blue at ${Math.round(sides.right * KELVIN_PER_KT)} kelvin.`;
  },
  science: {
    idea: "A gas is lots of tiny molecules zooming about and bumping into things. Temperature is how fast they jiggle on average, and pressure is all their bumps. Left alone, they spread out and mix, because there are vastly more mixed-up ways to arrange them than tidy ones. That's entropy.",
    formula: "Temperature: average energy per molecule = k T (in 2D).  Cake height: h = N k T / (M g).  Entropy: S = k ln Ω (Ω = number of arrangements).",
    explain: (state, level) => {
      const round = roundOf(level);
      const kt = calculateGasKT(state.molecules, 1);
      if (round.mode === "lift") {
        return [
          { label: "Critters", value: `${round.molecules}` },
          { label: "Critter temperature", value: `${Math.round(kt * KELVIN_PER_KT)} K` },
          { label: "Ideal-gas cake height now", value: `${calculatePistonBalanceHeight(round.molecules, kt, round.cake, GRAVITY).toFixed(1)}` },
          { label: "Temperature for the shelf (ideal gas)", value: `${Math.round(calculateKTForHeight(round.molecules, round.shelf, round.cake, GRAVITY) * KELVIN_PER_KT)} K` },
          { label: "Cake height now", value: `${state.piston?.y.toFixed(1)}` },
          { label: "Squishes", value: `${state.squashes}` },
        ];
      }
      const counts = sideCounts(state.molecules);
      const sides = sideKT(state.molecules);
      return [
        { label: "Left side", value: `${counts.left[0]} orange, ${counts.left[1]} blue, ${Math.round(sides.left * KELVIN_PER_KT)} K` },
        { label: "Right side", value: `${counts.right[0]} orange, ${counts.right[1]} blue, ${Math.round(sides.right * KELVIN_PER_KT)} K` },
        { label: "How mixed", value: `${Math.round(mixing(state.molecules) * 100)} % of the most mixed` },
        { label: "Chance all go back to their own side", value: `1 in 2^${state.molecules.length}` },
        { label: "Door openings", value: `${state.doorOpenings}` },
        { label: "Critters through the door", value: `${state.crossings}` },
      ];
    },
    assumptions: "A two-dimensional gas of hard disks that bounce perfectly. The heater floor sends each critter that touches it off at that floor's temperature. The critters take up some room, so the cake floats a little higher than the ideal-gas formula says, and with only a few dozen critters it jiggles. The demon is you: in real life, a demon would have to measure and remember every molecule, and wiping that memory costs at least as much entropy as the sorting saves.",
  },
};
