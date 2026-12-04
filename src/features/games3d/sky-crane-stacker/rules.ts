import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { calculateCentreOfMass, calculatePendulumPeriod, findTippingSupport, stepPendulum, type PendulumState, type StackBlock } from "../../../physics/mechanics";

/**
 * Sky Crane Stacker (ROADMAP task 177). A crane hook swings like a pendulum
 * (stepPendulum: θ'' = −(g/L) sin θ). Let go of the block and it keeps the hook's velocity,
 * flying as a projectile until it lands. A tower stands while the centre of mass above every
 * block sits over that block (findTippingSupport); otherwise the top part topples.
 *
 * World units: metres, ground at y = 0, the site's base centred at x = 12. Blocks are 1 m tall.
 */

export const PX_PER_M = 40;
export const GROUND_Y = 500;
export const BASE_X = 12;
export const BASE_WIDTH = 3;
export const BLOCK_HEIGHT = 1;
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
  /**
   * A see-saw instead of a solid base: the beam is held level while the blocks are placed, then let go. It stays level
   * when the turning effects Σ m x about the pivot cancel to within `tolerance`.
   */
  readonly seesaw?: {
    /** Blocks already on the beam: `at` is metres from the pivot. */
    readonly fixed: readonly { readonly at: number; readonly width: number; readonly mass: number }[];
    /** Greatest net Σ m x that the pivot's grip can hold, kg·m. */
    readonly tolerance: number;
  };
}

export const BEAM_HALF = 5;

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
  // The see-saws that took in Balance Challenge (PRD §5.8): balance by placing blocks.
  { id: "see-saw", title: "Level the see-saw", goal: "A 2× block sits 3 m left of the pivot. Place the 3× block so the see-saw stays level.", rope: 4, swingDegrees: 35, offset: 1.5, blocks: [{ width: 1.2, mass: 3 }], lives: 3, seesaw: { fixed: [{ at: -3, width: 1.2, mass: 2 }], tolerance: 1.2 } },
  { id: "two-to-balance", title: "Two against one", goal: "A 3× block sits 3 m left. Place both of your blocks so that together they balance it.", rope: 4, swingDegrees: 35, offset: 1.5, blocks: [{ width: 1.2, mass: 2 }, { width: 1.2, mass: 1 }], lives: 3, seesaw: { fixed: [{ at: -3, width: 1.2, mass: 3 }], tolerance: 1.5 } },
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

export const COLOURS = ["#ff6b5a", "#3f7fd1", "#ffb02e", "#3ed6a5", "#7b5cff", "#ff8fb1", "#5ab4ff", "#f2b705"];

const siteOf = (level: number): Site => SITES[Math.min(SITES.length - 1, Math.max(0, level))] as Site;
export const towerTop = (tower: readonly PlacedBlock[]) => tower.reduce((top, block) => Math.max(top, block.y + BLOCK_HEIGHT / 2), 0);
/** The blocks already on a see-saw's beam. */
export const fixedBlocks = (site: Site): readonly PlacedBlock[] => (site.seesaw?.fixed ?? []).map((block) => ({ x: BASE_X + block.at, y: BLOCK_HEIGHT / 2, width: block.width, mass: block.mass, colour: "#8fa3c8" }));
/** Net turning effect about the see-saw's pivot, Σ m x in kg·m; positive turns the right end down. */
export const netMoment = (site: Site, tower: readonly PlacedBlock[]): number => [...fixedBlocks(site), ...tower].reduce((sum, block) => sum + block.mass * (block.x - BASE_X), 0);
/** The height of the surface a block centred at `x` would come to rest on. */
function surfaceAt(site: Site, tower: readonly PlacedBlock[], x: number, width: number): number {
  if (!site.seesaw) return towerTop(tower);
  return towerTop([...fixedBlocks(site), ...tower].filter((block) => Math.abs(block.x - x) < (block.width + width) / 2));
}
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
  const site = siteOf(level);
  // A see-saw's blocks mostly sit side by side, so the aim is taken down to the beam.
  const drop = start.y - BLOCK_HEIGHT / 2 - (site.seesaw ? 0 : towerTop(state.tower));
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
    pivotY: pivotHeightFor(fixedBlocks(site), site),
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

function landOnSeesaw(state: CraneState, block: FallingBlock, site: Site, surface: number, fx: Pick<CraneState, "dust" | "emissions">): CraneState {
  const seesaw = site.seesaw!;
  const missed = Math.abs(block.x - BASE_X) > BEAM_HALF;
  const placed: PlacedBlock = { x: block.x, y: surface + BLOCK_HEIGHT / 2, width: block.width, mass: block.mass, colour: block.colour };
  const tower = missed ? state.tower : [...state.tower, placed];
  const base = { ...state, ...fx, dropping: null, wait: NEXT_BLOCK_SECONDS };
  if (missed) {
    return { ...base, toppling: [...state.toppling, { ...block, spin: block.x > BASE_X ? -2 : 2 }], topple: TOPPLE_SECONDS, livesLost: state.livesLost + 1, message: "Missed the beam! The block kept moving with the hook's speed.", events: addEvent(state, "bounce") };
  }
  if (tower.length < site.blocks.length) return { ...base, tower, message: `Placed ${(placed.x - BASE_X).toFixed(1)} m from the pivot. The beam is held until the last block.`, events: addEvent(state, "pop") };
  const moment = netMoment(site, tower);
  if (Math.abs(moment) <= seesaw.tolerance) return { ...base, tower, message: "The prop is gone and the beam stays level!", events: addEvent(state, "pop") };
  const direction = Math.sign(moment);
  return {
    ...base,
    tower: [],
    toppling: tower.map((piece) => ({ x: piece.x, y: piece.y, vx: direction * 2, vy: 0, width: piece.width, mass: piece.mass, colour: piece.colour, angle: 0, spin: direction * 1.6 })),
    topple: TOPPLE_SECONDS,
    livesLost: state.livesLost + 1,
    message: `The ${direction > 0 ? "right" : "left"} end went down: ${Math.abs(moment).toFixed(1)} kg·m too much turning effect on that side.`,
    events: addEvent(state, "bounce"),
  };
}

function landBlock(state: CraneState, block: FallingBlock, level: number): CraneState {
  const site = siteOf(level);
  const top = state.tower[state.tower.length - 1];
  const supportLeft = top ? top.x - top.width / 2 : BASE_X - BASE_WIDTH / 2;
  const supportRight = top ? top.x + top.width / 2 : BASE_X + BASE_WIDTH / 2;
  const overlaps = block.x + block.width / 2 > supportLeft && block.x - block.width / 2 < supportRight;
  const emissions = state.emissions + 1;
  const surface = surfaceAt(site, state.tower, block.x, block.width);
  const at = { x: (block.x - 0) * PX_PER_M, y: GROUND_Y - (surface - state.cameraY) * PX_PER_M };
  const dust = emitParticles(state.dust, { x: at.x, y: at.y, count: 14, speed: 90, direction: -Math.PI / 2, spread: 3, life: 0.6, size: 4, colours: ["#d8cfc0", "#ffffff"] }, createRandom(emissions * 7919));
  if (site.seesaw) return landOnSeesaw(state, block, site, surface, { dust, emissions });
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
    const surface = surfaceAt(site, next.tower, moved.x, moved.width);
    if (moved.y - BLOCK_HEIGHT / 2 > surface) {
      return { ...next, dropping: moved };
    }
    // Land exactly on the surface (the step may overshoot it a little).
    return landBlock(next, { ...moved, y: surface + BLOCK_HEIGHT / 2 }, level);
  }

  if (next.hooked === null && next.wait > 0) {
    const wait = next.wait - dt;
    if (wait > 0) {
      return { ...next, wait };
    }
    const remaining = site.blocks.length - next.tower.length;
    // A see-saw that tips is loaded again from the start, so only lives limit it.
    const usable = site.seesaw !== undefined || next.next < site.blocks.length + site.lives;
    if (remaining > 0 && usable && next.livesLost < site.lives) {
      // The next block in the plan is the one for the tower's next storey.
      return { ...next, wait: 0, hooked: next.tower.length, next: next.next + 1, pivotY: pivotHeightFor([...fixedBlocks(site), ...next.tower], site) };
    }
    return { ...next, wait: 0 };
  }
  return next;
}

function verdict(state: CraneState, level: number) {
  const site = siteOf(level);
  if (state.tower.length >= site.blocks.length && state.topple === 0) {
    return { status: "won" as const, message: site.seesaw ? "Balanced! The turning effects on the two sides cancel." : `A tower of ${state.tower.length} blocks!${state.livesLost === 0 ? " Not a single block lost." : ""}` };
  }
  if (state.livesLost >= site.lives && state.dropping === null && state.topple === 0) {
    return { status: "lost" as const, message: `${site.seesaw ? "Three tries used." : "Three blocks lost."} ${state.message}` };
  }
  return { status: "playing" as const, message: state.message };
}

export const skyCraneStacker: ArcadeRules<CraneState> = {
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
    return { goal: { done: state.tower.length, total: site.blocks.length, label: site.seesaw ? "Blocks" : "Tower" }, lives: site.lives - state.livesLost, maxLives: site.lives };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const site = siteOf(level);
    const hook = hookMotion(state, level);
    const top = state.tower[state.tower.length - 1];
    if (site.seesaw) {
      const held = [...fixedBlocks(site), ...state.tower].map((block) => `${block.mass}× at ${(block.x - BASE_X).toFixed(1)} m`).join(", ");
      const hung = state.hooked !== null ? `The hook holds a ${site.blocks[state.hooked]!.mass}× block ${(hook.x - BASE_X).toFixed(1)} m from the pivot, moving ${hook.vx >= 0 ? "right" : "left"} at ${Math.abs(hook.vx).toFixed(1)} m/s.` : "The next block is coming.";
      return `A see-saw with ${held} (negative is left of the pivot). ${hung} ${site.lives - state.livesLost} tries left.`;
    }
    return `The tower is ${state.tower.length} of ${site.blocks.length} blocks high${top ? `, its top block centred ${(top.x - BASE_X).toFixed(1)} m from the middle` : ""}. ${state.hooked !== null ? `The hook is ${(hook.x - BASE_X).toFixed(1)} m from the middle, moving ${hook.vx >= 0 ? "right" : "left"} at ${Math.abs(hook.vx).toFixed(1)} m/s.` : "The next block is coming."} ${site.lives - state.livesLost} blocks may still be lost.`;
  },
  science: {
    idea: "A block let go from a moving hook keeps the hook's sideways speed while it falls. A tower stands while its centre of mass is above the block underneath, and a see-saw stays level when mass × distance adds up to the same on both sides.",
    formula: "Drift = v × t, with fall time t from h = ½ g t².  Pendulum period T = 2π√(L/g).  Centre of mass x̄ = Σ m x / Σ m.  Balance: Σ m g x = 0.",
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
      if (site.seesaw) items.push({ label: "Net turning effect, Σ m x", value: `${netMoment(site, state.tower).toFixed(1)} kg·m (holds up to ${site.seesaw.tolerance})` });
      else if (state.tower.length > 0) items.push({ label: "Tower's centre of mass", value: `${(calculateCentreOfMass(state.tower) - BASE_X).toFixed(2)} m from the middle` });
      return items;
    },
    assumptions: "The block moves with the hook as one point on a rope of fixed length, swinging without air resistance or friction. Once let go, it falls with no air resistance and stops dead where it lands (no sliding or bouncing). Blocks are rigid with even weight, and a tower is judged by its centres of mass. The crane climbs as the tower grows. A see-saw beam is weightless, held level until the last block lands, and its pivot's grip holds a small leftover turning effect; its tilt is not simulated. 1 m is 40 px.",
  },
};

/** The time one full swing of this site's hook takes (small swings), s. */
export const calculateSwingPeriod = (site: Site): number => calculatePendulumPeriod(site.rope, STANDARD_GRAVITY);
