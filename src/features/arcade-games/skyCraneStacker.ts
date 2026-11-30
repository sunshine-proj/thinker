import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../physics/core";
import { calculateCentreOfMass, calculatePendulumPeriod, findTippingSupport, stepPendulum, type PendulumState, type StackBlock } from "../../physics/mechanics";

/**
 * Sky Crane Stacker (ROADMAP task 177). A crane hook swings like a pendulum
 * (stepPendulum: θ'' = −(g/L) sin θ). Let go of the block and it keeps the hook's velocity,
 * flying as a projectile until it lands. A tower stands while the centre of mass above every
 * block sits over that block (findTippingSupport); otherwise the top part topples.
 *
 * World units: metres, ground at y = 0, the site's base centred at x = 12. Blocks are 1 m tall.
 */

const PX_PER_M = 40;
const GROUND_Y = 500;
export const BASE_X = 12;
const BASE_WIDTH = 3;
const BLOCK_HEIGHT = 1;
/** Gap between the bottom of the hanging block and the top of the tower, m. */
const CLEARANCE = 1.2;
const NEXT_BLOCK_SECONDS = 0.7;
const TOPPLE_SECONDS = 1.4;

export interface Site {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly rope: number;
  readonly swingDegrees: number;
  /** Pivot position relative to the base centre, m. */
  readonly offset: number;
  readonly blocks: readonly { readonly width: number; readonly mass: number }[];
  readonly lives: number;
}

const plain = (count: number, width: number) => Array.from({ length: count }, () => ({ width, mass: 1 }));

export const SITES: readonly Site[] = Object.freeze([
  { id: "gentle-swing", title: "Gentle swing", goal: "Stack 3 blocks into a tower.", rope: 4, swingDegrees: 20, offset: 0, blocks: plain(3, 2.4), lives: 3 },
  { id: "wider-swing", title: "Wider swing", goal: "A bigger swing. Stack 4 blocks.", rope: 4, swingDegrees: 32, offset: 0, blocks: plain(4, 2.4), lives: 3 },
  { id: "long-rope", title: "Long rope", goal: "A long rope swings slowly. Stack 4.", rope: 6, swingDegrees: 25, offset: 0, blocks: plain(4, 2.2), lives: 3 },
  { id: "off-centre", title: "Off centre", goal: "The crane hangs to one side. Stack 4.", rope: 4, swingDegrees: 25, offset: 1.6, blocks: plain(4, 2.2), lives: 3 },
  { id: "narrow-blocks", title: "Narrow blocks", goal: "Thin blocks need careful drops. Stack 5.", rope: 4.5, swingDegrees: 26, offset: 0, blocks: plain(5, 1.6), lives: 3 },
  { id: "heavy-top", title: "Heavy top", goal: "The last blocks are three times heavier. Keep them centred!", rope: 4, swingDegrees: 26, offset: 0, blocks: [...plain(3, 2), { width: 2, mass: 3 }, { width: 2, mass: 3 }], lives: 3 },
  { id: "quick-swing", title: "Quick swing", goal: "A short rope swings fast. Stack 5.", rope: 2.5, swingDegrees: 35, offset: 0, blocks: plain(5, 2), lives: 3 },
  { id: "tall-tower", title: "Tall tower", goal: "Build 7 blocks high!", rope: 4, swingDegrees: 28, offset: -1, blocks: plain(7, 2), lives: 3 },
  {
    id: "mixed-blocks",
    title: "Mixed blocks",
    goal: "Wide, thin and heavy blocks. Stack them all.",
    rope: 4.5,
    swingDegrees: 28,
    offset: 0.8,
    blocks: [{ width: 2.6, mass: 1 }, { width: 2, mass: 1 }, { width: 1.6, mass: 1 }, { width: 1.2, mass: 1 }, { width: 2.4, mass: 3 }],
    lives: 3,
  },
  { id: "skyscraper", title: "Skyscraper", goal: "Eight blocks to the sky!", rope: 5, swingDegrees: 35, offset: 0, blocks: plain(8, 2), lives: 3 },
]);

export interface PlacedBlock extends StackBlock {
  readonly y: number;
  readonly colour: string;
}

export interface FallingBlock {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly width: number;
  readonly mass: number;
  readonly colour: string;
  readonly angle: number;
  readonly spin: number;
}

export interface CraneState {
  readonly swing: PendulumState;
  /** Index of the block now on the hook, or null while waiting for the next one. */
  readonly hooked: number | null;
  readonly next: number;
  readonly wait: number;
  readonly pivotY: number;
  readonly tower: readonly PlacedBlock[];
  readonly dropping: FallingBlock | null;
  readonly toppling: readonly FallingBlock[];
  readonly topple: number;
  readonly livesLost: number;
  readonly message: string;
  readonly lastDrop: { readonly vx: number; readonly fallTime: number; readonly drift: number } | null;
  readonly dust: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly cameraY: number;
}

const COLOURS = ["#ff6b5a", "#3f7fd1", "#ffb02e", "#3ed6a5", "#7b5cff", "#ff8fb1", "#5ab4ff", "#f2b705"];

const siteOf = (level: number): Site => SITES[Math.min(SITES.length - 1, Math.max(0, level))] as Site;
export const towerTop = (tower: readonly PlacedBlock[]) => (tower.length === 0 ? 0 : (tower[tower.length - 1] as PlacedBlock).y + BLOCK_HEIGHT / 2);
const pivotX = (site: Site) => BASE_X + site.offset;
const pivotHeightFor = (tower: readonly PlacedBlock[], site: Site) => towerTop(tower) + CLEARANCE + BLOCK_HEIGHT / 2 + site.rope;

/** The hooked block's centre and velocity (it moves with the hook: v = L ω (cos θ, sin θ)). */
export function hookMotion(state: CraneState, level: number): { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number } {
  const site = siteOf(level);
  const { angle, angularVelocity } = state.swing;
  return {
    x: pivotX(site) + site.rope * Math.sin(angle),
    y: state.pivotY - site.rope * Math.cos(angle),
    vx: site.rope * angularVelocity * Math.cos(angle),
    vy: site.rope * angularVelocity * Math.sin(angle),
  };
}

/**
 * Where the block's centre would come down if let go now: the projectile from the hook down to
 * the top of the tower (x at landing), with the tower top it would land on.
 */
export function predictDrop(state: CraneState, level: number): { readonly x: number; readonly fallTime: number } {
  const start = hookMotion(state, level);
  const drop = start.y - BLOCK_HEIGHT / 2 - towerTop(state.tower);
  // y(t) = y0 + vy t − ½ g t² falls by `drop`: ½ g t² − vy t − drop = 0.
  const g = STANDARD_GRAVITY;
  const fallTime = (start.vy + Math.sqrt(start.vy ** 2 + 2 * g * drop)) / g;
  return { x: start.x + start.vx * fallTime, fallTime };
}

export function createSite(level: number): CraneState {
  const site = siteOf(level);
  return {
    swing: { angle: (site.swingDegrees * Math.PI) / 180, angularVelocity: 0 },
    hooked: 0,
    next: 1,
    wait: 0,
    pivotY: pivotHeightFor([], site),
    tower: [],
    dropping: null,
    toppling: [],
    topple: 0,
    livesLost: 0,
    message: "Let go when the block will land on the tower!",
    lastDrop: null,
    dust: [],
    emissions: 0,
    events: [],
    cameraY: 0,
  };
}

function addEvent(state: CraneState, effect: SoundEffect): CraneState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

function landBlock(state: CraneState, block: FallingBlock, level: number): CraneState {
  const site = siteOf(level);
  const top = state.tower[state.tower.length - 1];
  const supportLeft = top ? top.x - top.width / 2 : BASE_X - BASE_WIDTH / 2;
  const supportRight = top ? top.x + top.width / 2 : BASE_X + BASE_WIDTH / 2;
  const overlaps = block.x + block.width / 2 > supportLeft && block.x - block.width / 2 < supportRight;
  const emissions = state.emissions + 1;
  const surface = towerTop(state.tower);
  const at = { x: (block.x - 0) * PX_PER_M, y: GROUND_Y - (surface - state.cameraY) * PX_PER_M };
  const dust = emitParticles(state.dust, { x: at.x, y: at.y, count: 14, speed: 90, direction: -Math.PI / 2, spread: 3, life: 0.6, size: 4, colours: ["#d8cfc0", "#ffffff"] }, createRandom(emissions * 7919));
  if (!overlaps) {
    return {
      ...state,
      dropping: null,
      toppling: [...state.toppling, { ...block, spin: block.vx >= 0 ? 2 : -2 }],
      topple: TOPPLE_SECONDS,
      livesLost: state.livesLost + 1,
      message: "Missed the tower! The block kept moving with the hook's speed.",
      wait: NEXT_BLOCK_SECONDS,
      dust,
      emissions,
      events: addEvent(state, "bounce"),
    };
  }
  const placed: PlacedBlock = { x: block.x, y: surface + BLOCK_HEIGHT / 2, width: block.width, mass: block.mass, colour: block.colour };
  const tower = [...state.tower, placed];
  const failing = findTippingSupport(tower, BASE_X - BASE_WIDTH / 2, BASE_X + BASE_WIDTH / 2);
  if (failing === null) {
    return { ...state, dropping: null, tower, message: tower.length === site.blocks.length ? "Topped out!" : "It stands! The centre of mass is over the block below.", wait: NEXT_BLOCK_SECONDS, dust, emissions, events: addEvent(state, "pop") };
  }
  // Everything above the failing support tips over its edge.
  const keep = tower.slice(0, failing + 1);
  const falling = tower.slice(failing + 1);
  const above = calculateCentreOfMass(falling);
  const direction = above >= (keep[keep.length - 1]?.x ?? BASE_X) ? 1 : -1;
  return {
    ...state,
    dropping: null,
    tower: keep,
    toppling: [...state.toppling, ...falling.map((piece) => ({ x: piece.x, y: piece.y, vx: direction * 1.5, vy: 0, width: piece.width, mass: piece.mass, colour: piece.colour, angle: 0, spin: direction * 1.6 }))],
    topple: TOPPLE_SECONDS,
    livesLost: state.livesLost + 1,
    message: "Timber! The centre of mass went past the edge, so the top tipped over.",
    wait: NEXT_BLOCK_SECONDS,
    dust,
    emissions,
    events: addEvent(state, "bounce"),
  };
}

export function stepSite(state: CraneState, input: ArcadeInput, dt: number, level: number): CraneState {
  const site = siteOf(level);
  let next: CraneState = {
    ...state,
    swing: stepPendulum(state.swing, site.rope, STANDARD_GRAVITY, dt),
    dust: stepParticles(state.dust, dt, 200, 1),
    topple: Math.max(0, state.topple - dt),
    toppling: state.topple > 0 ? state.toppling.map((piece) => ({ ...piece, x: piece.x + piece.vx * dt, y: piece.y + piece.vy * dt, vy: piece.vy - STANDARD_GRAVITY * dt, angle: piece.angle + piece.spin * dt })) : [],
  };
  const camera = Math.max(0, towerTop(next.tower) - 5);
  next = { ...next, cameraY: next.cameraY + (camera - next.cameraY) * Math.min(1, dt * 3) };

  if (next.hooked !== null && (input.pressed.has("drop") || input.pressed.has(POINTER_DOWN))) {
    const hook = hookMotion(next, level);
    const block = site.blocks[next.hooked] as Site["blocks"][number];
    const prediction = predictDrop(next, level);
    return {
      ...next,
      hooked: null,
      dropping: { x: hook.x, y: hook.y, vx: hook.vx, vy: hook.vy, width: block.width, mass: block.mass, colour: block.mass > 1 ? "#8fa3c8" : (COLOURS[next.next % COLOURS.length] as string), angle: 0, spin: 0 },
      lastDrop: { vx: hook.vx, fallTime: prediction.fallTime, drift: prediction.x - hook.x },
      events: addEvent(next, "whoosh"),
    };
  }

  if (next.dropping) {
    const block = next.dropping;
    const moved: FallingBlock = { ...block, x: block.x + block.vx * dt, y: block.y + block.vy * dt - 0.5 * STANDARD_GRAVITY * dt * dt, vy: block.vy - STANDARD_GRAVITY * dt };
    if (moved.y - BLOCK_HEIGHT / 2 > towerTop(next.tower)) {
      return { ...next, dropping: moved };
    }
    // Land exactly on the surface (the step may overshoot it a little).
    return landBlock(next, { ...moved, y: towerTop(next.tower) + BLOCK_HEIGHT / 2 }, level);
  }

  if (next.hooked === null && next.wait > 0) {
    const wait = next.wait - dt;
    if (wait > 0) {
      return { ...next, wait };
    }
    const remaining = site.blocks.length - next.tower.length;
    const usable = next.next < site.blocks.length + site.lives;
    if (remaining > 0 && usable && next.livesLost < site.lives) {
      // The next block in the plan is the one for the tower's next storey.
      return { ...next, wait: 0, hooked: next.tower.length, next: next.next + 1, pivotY: pivotHeightFor(next.tower, site) };
    }
    return { ...next, wait: 0 };
  }
  return next;
}

function verdict(state: CraneState, level: number) {
  const site = siteOf(level);
  if (state.tower.length >= site.blocks.length && state.topple === 0) {
    return { status: "won" as const, message: `A tower of ${state.tower.length} blocks!${state.livesLost === 0 ? " Not a single block lost." : ""}` };
  }
  if (state.livesLost >= site.lives && state.dropping === null && state.topple === 0) {
    return { status: "lost" as const, message: `Three blocks lost. ${state.message}` };
  }
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

function drawBlock(context: CanvasRenderingContext2D, block: { x: number; y: number; width: number; mass: number; colour: string; angle?: number }, cameraY: number): void {
  const cx = block.x * PX_PER_M;
  const cy = GROUND_Y - (block.y - cameraY) * PX_PER_M;
  const w = block.width * PX_PER_M;
  const h = BLOCK_HEIGHT * PX_PER_M;
  context.save();
  context.translate(cx, cy);
  context.rotate(-(block.angle ?? 0));
  context.fillStyle = block.colour;
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(-w / 2, -h / 2, w, h, 4);
  context.fill();
  context.stroke();
  if (block.mass > 1) {
    context.fillStyle = "#1d2440";
    context.font = "800 15px 'DM Sans', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`${block.mass}× heavy`, 0, 1);
  } else {
    context.fillStyle = "rgb(255 255 255 / 75%)";
    for (let x = -w / 2 + 8; x < w / 2 - 14; x += 18) {
      context.fillRect(x, -h / 2 + 10, 10, 14);
    }
  }
  context.restore();
}

function drawSite(context: CanvasRenderingContext2D, state: CraneState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const site = siteOf(level);
  const camera = state.cameraY;
  const toY = (y: number) => GROUND_Y - (y - camera) * PX_PER_M;
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: Math.min(STAGE_HEIGHT, toY(0)), time: frame.time, reducedMotion: frame.reducedMotion, scroll: 0 });
  if (toY(0) < STAGE_HEIGHT) {
    context.fillStyle = "#c9a36a";
    context.fillRect(0, toY(0), STAGE_WIDTH, STAGE_HEIGHT - toY(0));
    context.fillStyle = "#9aa3b5";
    context.fillRect((BASE_X - BASE_WIDTH / 2) * PX_PER_M, toY(0) - 6, BASE_WIDTH * PX_PER_M, 10);
  }

  // The crane: mast, jib out over the site, trolley at the pivot.
  const px = pivotX(site) * PX_PER_M;
  const py = toY(state.pivotY);
  context.strokeStyle = "#f2b705";
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(60, STAGE_HEIGHT);
  context.lineTo(60, py - 30);
  context.lineTo(px + 60, py - 30);
  context.stroke();
  context.lineWidth = 2;
  for (let y = py - 30; y < STAGE_HEIGHT; y += 24) {
    context.beginPath();
    context.moveTo(48, y);
    context.lineTo(72, y + 24);
    context.stroke();
  }
  context.fillStyle = "#4a5578";
  context.fillRect(px - 14, py - 34, 28, 14);

  for (const block of state.tower) drawBlock(context, block, camera);

  if (state.hooked !== null) {
    const hook = hookMotion(state, level);
    const hx = hook.x * PX_PER_M;
    const hy = toY(hook.y);
    context.strokeStyle = "#1d2440";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px, py - 20);
    context.lineTo(hx, hy - (BLOCK_HEIGHT / 2) * PX_PER_M);
    context.stroke();
    const block = site.blocks[state.hooked] as Site["blocks"][number];
    drawBlock(context, { x: hook.x, y: hook.y, width: block.width, mass: block.mass, colour: block.mass > 1 ? "#8fa3c8" : (COLOURS[state.next % COLOURS.length] as string), angle: -state.swing.angle }, camera);
  }
  if (state.dropping) drawBlock(context, state.dropping, camera);
  for (const piece of state.toppling) drawBlock(context, piece, camera);
  drawParticles(context, state.dust);

  // Centre of mass of the tower, shown as a plumb line.
  if (state.tower.length > 0) {
    const com = calculateCentreOfMass(state.tower) * PX_PER_M;
    context.setLineDash([5, 5]);
    context.strokeStyle = "#c2410c";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(com, toY(towerTop(state.tower)) - 10);
    context.lineTo(com, toY(0));
    context.stroke();
    context.setLineDash([]);
    drawLabel(context, "Centre of mass", com, Math.max(30, toY(towerTop(state.tower)) - 24), "day");
  }
  drawLabel(context, `Swing period ${calculatePendulumPeriod(site.rope, STANDARD_GRAVITY).toFixed(1)} s`, 820, 40, "day");
}

export const skyCraneStacker: ArcadeGameDefinition<CraneState> = {
  id: "sky-crane-stacker",
  title: "Sky Crane Stacker",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "The hook swings by itself. Tap the stage or press Drop (Space) to let go of the block. It keeps moving sideways as it falls, so let go early!",
  levels: SITES.map((site) => ({ id: site.id, title: site.title, goal: site.goal })),
  actions: [{ id: "drop", label: "Drop!", keys: [" ", "Enter", "ArrowDown"], touchButton: true }],
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createSite,
  step: stepSite,
  verdict,
  stars: (state) => (state.livesLost === 0 ? 3 : state.livesLost === 1 ? 2 : 1),
  hud: (state, level) => {
    const site = siteOf(level);
    return { goal: { done: state.tower.length, total: site.blocks.length, label: "Tower" }, lives: site.lives - state.livesLost, maxLives: site.lives };
  },
  draw: drawSite,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const site = siteOf(level);
    const hook = hookMotion(state, level);
    const top = state.tower[state.tower.length - 1];
    return `The tower is ${state.tower.length} of ${site.blocks.length} blocks high${top ? `, its top block centred ${(top.x - BASE_X).toFixed(1)} m from the middle` : ""}. ${state.hooked !== null ? `The hook is ${(hook.x - BASE_X).toFixed(1)} m from the middle, moving ${hook.vx >= 0 ? "right" : "left"} at ${Math.abs(hook.vx).toFixed(1)} m/s.` : "The next block is coming."} ${site.lives - state.livesLost} blocks may still be lost.`;
  },
  science: {
    idea: "A block let go from a moving hook keeps the hook's sideways speed while it falls. A tower stands while its centre of mass is above the block underneath.",
    formula: "Drift = v × t, with fall time t from h = ½ g t².  Pendulum period T = 2π√(L/g).  Centre of mass x̄ = Σ m x / Σ m.",
    explain: (state, level) => {
      const site = siteOf(level);
      const items = [
        { label: "Rope length", value: `${site.rope} m` },
        { label: "Swing period", value: `${calculatePendulumPeriod(site.rope, STANDARD_GRAVITY).toFixed(2)} s` },
      ];
      if (state.lastDrop) {
        items.push(
          { label: "Sideways speed at drop", value: `${Math.abs(state.lastDrop.vx).toFixed(2)} m/s` },
          { label: "Fall time", value: `${state.lastDrop.fallTime.toFixed(2)} s` },
          { label: "Drift while falling", value: `${Math.abs(state.lastDrop.drift).toFixed(2)} m` },
        );
      }
      if (state.tower.length > 0) items.push({ label: "Tower's centre of mass", value: `${(calculateCentreOfMass(state.tower) - BASE_X).toFixed(2)} m from the middle` });
      return items;
    },
    assumptions: "The block moves with the hook as one point on a rope of fixed length, swinging without air resistance or friction. Once let go, it falls with no air resistance and stops dead where it lands (no sliding or bouncing). Blocks are rigid with even weight, and a tower is judged by its centres of mass. The crane climbs as the tower grows. 1 m is 40 px.",
  },
};
