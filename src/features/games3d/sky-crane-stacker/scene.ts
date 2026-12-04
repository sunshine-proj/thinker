import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { calculateCentreOfMass } from "../../../physics/mechanics";
import { BASE_WIDTH, BASE_X, BEAM_HALF, BLOCK_HEIGHT, COLOURS, GROUND_Y, PX_PER_M, SITES, fixedBlocks, hookMotion, towerTop, type CraneState } from "./rules";

interface Shown {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly mass: number;
  readonly colour: string;
  readonly angle?: number;
}

const HEIGHT = BLOCK_HEIGHT * PX_PER_M;
const toX = (x: number) => x * PX_PER_M;
const toY = (y: number) => GROUND_Y - y * PX_PER_M;

function makeBlock(kit: Kit) {
  const holder = kit.group();
  const body = kit.box("#ff6b5a", 100, HEIGHT - 1, 70, holder);
  const windows = Array.from({ length: 6 }, () => kit.box(kit.flat("#eaf6ff"), 10, 15, 2, holder));
  const heavy = kit.label("", 18, "#ffffff", "rgb(29 36 64 / 85%)", holder);
  heavy.sprite.position.z = kit.u(42);
  return (block: Shown | null) => {
    holder.visible = block !== null;
    if (!block) return;
    const width = block.width * PX_PER_M;
    body.scale.x = width / 100;
    body.material = kit.paint(block.mass > 1 ? "#8fa3c8" : block.colour);
    windows.forEach((window, i) => {
      const x = -width / 2 + 14 + i * 18;
      window.visible = block.mass <= 1 && x < width / 2 - 8;
      window.position.set(kit.u(x), 0, kit.u(36));
    });
    heavy.set(block.mass > 1 ? `${block.mass}× heavy` : "");
    kit.place(holder, toX(block.x), toY(block.y));
    kit.turn(holder, -(block.angle ?? 0));
  };
}

function build(kit: Kit, level: number) {
  const site = SITES[level]!;
  // The whole site slides down as the crane climbs with the tower.
  const world = kit.root;
  kit.ground(SITES[level]!.seesaw ? GROUND_Y + 44 : GROUND_Y, "#c9a36a");
  if (site.seesaw) {
    // The beam, its pivot, and a mark every metre so distances can be read off.
    kit.place(kit.box("#c98a3c", BEAM_HALF * 2 * PX_PER_M, 10, 90), toX(BASE_X), GROUND_Y + 5);
    kit.place(kit.cone("#4a5578", 22, 34), toX(BASE_X), GROUND_Y + 27);
    for (let metre = -BEAM_HALF + 1; metre < BEAM_HALF; metre += 1) kit.label(metre === 0 ? "pivot" : `${Math.abs(metre)} m`, 15, "#1d2440").at(toX(BASE_X + metre), GROUND_Y + 5, 60);
  } else {
    kit.place(kit.box("#9aa3b5", BASE_WIDTH * PX_PER_M, 10, 100), toX(BASE_X), GROUND_Y - 4);
  }
  for (const [x, height] of [[130, 150], [800, 210], [890, 120]] as const) kit.place(kit.box("#8fb6d9", 80, height, 40), x, GROUND_Y - height / 2, -120);

  const pivot = toX(BASE_X + site.offset);
  const mast = kit.rod("#f2b705", 10);
  const jib = kit.rod("#f2b705", 10);
  const braces = Array.from({ length: 30 }, () => kit.rod("#d99e00", 3));
  const trolley = kit.box("#4a5578", 30, 14, 40);
  const rope = kit.rod("#1d2440", 3);
  const blocks = Array.from({ length: 24 }, () => makeBlock(kit));
  const plumb = kit.rod(kit.flat("#c2410c"), 3);
  const plumbLabel = kit.label("Centre of mass", 18, "#c2410c");
  // The dust is already placed as the camera sees it, so it does not slide with the site.
  const air = kit.group();
  const dust = kit.bits(160, air);

  return ({ current: state }: { current: CraneState }) => {
    world.position.y = -state.cameraY;
    air.position.y = state.cameraY;
    const py = toY(state.pivotY);
    mast.span({ x: 80, y: GROUND_Y }, { x: 80, y: py - 30 }, -20);
    jib.span({ x: 70, y: py - 30 }, { x: pivot + 60, y: py - 30 }, -20);
    braces.forEach((brace, i) => {
      const y = GROUND_Y - i * 28;
      brace.mesh.visible = y - 28 > py - 30;
      if (brace.mesh.visible) brace.span({ x: 68, y }, { x: 92, y: y - 28 }, -20);
    });
    kit.place(trolley, pivot, py - 27, -10);

    const shown: Shown[] = [...fixedBlocks(site), ...state.tower, ...state.toppling, ...(state.dropping ? [state.dropping] : [])];
    rope.mesh.visible = state.hooked !== null;
    if (state.hooked !== null) {
      const hook = hookMotion(state, level);
      const block = site.blocks[state.hooked]!;
      rope.span({ x: pivot, y: py - 20 }, { x: toX(hook.x), y: toY(hook.y) - HEIGHT / 2 });
      shown.push({ x: hook.x, y: hook.y, width: block.width, mass: block.mass, colour: COLOURS[state.next % COLOURS.length]!, angle: -state.swing.angle });
    }
    blocks.forEach((block, i) => block(shown[i] ?? null));

    // A plumb line down from the tower's centre of mass.
    const standing = state.tower.length > 0 && !site.seesaw;
    plumb.mesh.visible = plumbLabel.sprite.visible = standing;
    if (standing) {
      const com = toX(calculateCentreOfMass(state.tower));
      const top = toY(towerTop(state.tower));
      plumb.span({ x: com, y: top - 14 }, { x: com, y: GROUND_Y }, 44);
      plumbLabel.at(com, Math.max(top - 30, 30 - state.cameraY * PX_PER_M), 46);
    }
    dust(state.dust, 40);
  };
}

export const createCraneView = (options: ViewOptions) => createPlaneView<CraneState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
