import { CanvasTexture, SRGBColorSpace } from "three";
import { drawArt } from "../../../game-engine/arcade/art/shapes";
import { CARD_SPRITES } from "../../../game-engine/arcade/art/sprites";
import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { AXIS_Y, BENCH, BODY_HEIGHT, DIAL, EYE_HEIGHT, WALL, curvedImage, dialY, objectX, wallY } from "./mirrors";
import { CLEAR_BUTTON, HINGE, MIRROR_LENGTH, PROTRACTOR_RADIUS, angleOf, isRoom, patternOf, protractorSpot, roomOf, toStage, type KaleidoscopeState } from "./rules";
import { drawPattern } from "./view";

const SHARPNESS = 2;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** A flat painted picture of `w` × `h` stage pixels, centred on a point; redrawn only when its key changes. */
function picture(kit: Kit, x: number, y: number, w: number, h: number, lift: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w * SHARPNESS;
  canvas.height = h * SHARPNESS;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = kit.flat("#ffffff", 0.999);
  material.map = texture;
  const made = kit.box(material, w, h, 1);
  made.castShadow = made.receiveShadow = false;
  kit.place(made, x, y, lift);
  let shown = "";
  return (key: string, draw: (context: CanvasRenderingContext2D) => void) => {
    if (key === shown) return;
    shown = key;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(SHARPNESS, 0, 0, SHARPNESS, canvas.width / 2, canvas.height / 2);
    context.clearRect(-w / 2, -h / 2, w, h);
    draw(context);
    texture.needsUpdate = true;
  };
}

function friend(kit: Kit, x: number, y: number) {
  const body = kit.critter("#ff9a3c", 26);
  kit.place(body, x, y, 30);
  kit.cone("#ffd23f", 12, 22, body).position.y = kit.u(32);
  return (state: KaleidoscopeState, time: number, still: boolean) => kit.place(body, x, y - (state.done && !still ? Math.abs(Math.sin(time * 6)) * 14 : 0), 30);
}

function kaleidoscope(kit: Kit, level: number) {
  const pattern = patternOf(level);
  const art = CARD_SPRITES[pattern.sprite];
  kit.place(kit.disc("#14112b", MIRROR_LENGTH + 6), HINGE.x, HINGE.y, -4);
  const paint = picture(kit, HINGE.x, HINGE.y, MIRROR_LENGTH * 2, MIRROR_LENGTH * 2, 8);
  // The protractor.
  const ticks = kit.dots("#1d2440", 3, 19);
  ticks.set(Array.from({ length: 19 }, (_, i) => protractorSpot(i * 10)), (i) => (i % 3 === 0 ? 1.6 : 1), 6);
  for (let degrees = 0; degrees <= 180; degrees += 30) {
    const out = PROTRACTOR_RADIUS + 26;
    const spot = toStage({ x: out * Math.cos(radians(degrees)), y: out * Math.sin(radians(degrees)) });
    kit.label(`${degrees}°`, 22).at(spot.x, spot.y, 10);
  }
  // The mirrors, standing out from the picture.
  const mirror = () => kit.box("#dfeaff", MIRROR_LENGTH, 7, 56);
  const fixed = kit.place(mirror(), HINGE.x + MIRROR_LENGTH / 2, HINGE.y, 24);
  fixed.castShadow = false;
  const moving = mirror();
  moving.castShadow = false;
  const stalk = kit.rod("#8fa3c8", 4);
  const handle = kit.ball("#ffd23f", 17);
  kit.ball("#8fa3c8", 9).position.copy(kit.pos(HINGE.x, HINGE.y, 52));
  // The order card: the copies wanted, to count.
  kit.place(kit.box("#2a2350", 290, 300, 10), 735, 265, -10);
  kit.label(`Make ${pattern.copies} ${pattern.thing}`, 24).at(735, 142, 10);
  picture(kit, 735, 240, 280, 150, 2)(pattern.id, (context) => {
    for (let i = 0; i < pattern.copies; i += 1) drawArt(context, art, -115 + (i % 6) * 46, -46 + Math.floor(i / 6) * 46, 40);
  });
  kit.place(kit.box("#ffffff", CLEAR_BUTTON.width, CLEAR_BUTTON.height, 12), CLEAR_BUTTON.x, CLEAR_BUTTON.y, 0);
  kit.label("Clear drawing", 25, "#1d2440", "rgb(0 0 0 / 0%)").at(CLEAR_BUTTON.x, CLEAR_BUTTON.y, 14);
  const pip = friend(kit, 835, 380);

  return (state: KaleidoscopeState, time: number, still: boolean) => {
    const degrees = angleOf(state);
    const angle = radians(degrees);
    const points = state.strokes.reduce((sum, line) => sum + line.length, 0);
    paint(`${degrees}/${state.strokes.length}/${points}`, (context) => {
      context.fillStyle = "rgb(255 255 255 / 12%)";
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, MIRROR_LENGTH, 0, -angle, true);
      context.closePath();
      context.fill();
      drawPattern(context, state, angle, art);
    });
    const middle = toStage({ x: (MIRROR_LENGTH / 2) * Math.cos(angle), y: (MIRROR_LENGTH / 2) * Math.sin(angle) });
    kit.place(moving, middle.x, middle.y, 24);
    kit.turn(moving, -angle);
    const tip = toStage({ x: MIRROR_LENGTH * Math.cos(angle), y: MIRROR_LENGTH * Math.sin(angle) });
    const grip = protractorSpot(degrees);
    stalk.span(tip, grip, 24);
    kit.place(handle, grip.x, grip.y, 24);
    pip(state, time, still);
  };
}

function wallMirror(kit: Kit) {
  kit.ground(WALL.floorY, "#a9764a");
  const x = WALL.personX;
  const eye = { x: x + 14, y: wallY(EYE_HEIGHT) };
  const head = { x, y: wallY(BODY_HEIGHT) };
  const feet = { x: x + 10, y: WALL.floorY };
  // A person 1.80 m tall with eyes at 1.70 m.
  for (const side of [-1, 1]) kit.rod("#3b4a7a", 15).span({ x: x + side * 11, y: WALL.floorY }, { x: x + side * 8, y: wallY(0.85) }, 0);
  kit.rod("#ff6b5a", 44).span({ x, y: wallY(0.85) }, { x, y: wallY(1.45) }, 0);
  for (const side of [-1, 1]) kit.rod("#ffc9a3", 11).span({ x: x + side * 22, y: wallY(1.4) }, { x: x + side * 34, y: wallY(0.9) }, 4);
  kit.place(kit.ball("#ffc9a3", 31), x, wallY(1.63), 0);
  kit.place(kit.ball("#1d2440", 4), eye.x, eye.y, 32);
  kit.label("eyes 1.70 m", 21).at(x - 92, eye.y + 6, 20);
  kit.label("1.80 m tall", 21).at(x - 92, wallY(0.9), 20);
  kit.place(kit.box("#8b97b8", 24, 360, 30), WALL.mirrorX + 22, 290, -10);
  const glass = kit.box(kit.own("#bfe9ff"), 16, 1, 70);
  const handles = ["drag: top edge", "drag: bottom edge"].map((text) => ({ knob: kit.box("#ffd23f", 34, 12, 80), note: kit.label(text, 25, "#05061a", "#ffd23f") }));
  const rays = [head, feet].map(() => ({ material: kit.flat("#2bd98a"), pieces: [] as ReturnType<Kit["rod"]>[] }));
  for (const ray of rays) ray.pieces.push(kit.rod(ray.material, 3), kit.rod(ray.material, 3));

  return (state: KaleidoscopeState) => {
    const set = state.room!;
    const top = set.bottom + set.height;
    const middle = wallY(set.bottom + set.height / 2);
    kit.place(glass, WALL.mirrorX, middle, 10);
    glass.scale.y = set.height * WALL.perM;
    [top, set.bottom].forEach((edge, i) => {
      kit.place(handles[i]!.knob, WALL.mirrorX, wallY(edge), 10);
      handles[i]!.note.at(WALL.mirrorX + 115, wallY(edge), 40);
    });
    // Light from the top of the head and from the feet, reflected half way to the eyes.
    [head, feet].forEach((from, i) => {
      const meters = (WALL.floorY - (from.y + eye.y) / 2) / WALL.perM;
      const seen = meters >= set.bottom - 1e-9 && meters <= top + 1e-9;
      const bounce: StagePoint = { x: WALL.mirrorX - 9, y: wallY(meters) };
      rays[i]!.material.color.set(seen ? "#12a866" : "#e0413a");
      rays[i]!.pieces[0]!.span(from, bounce, 36);
      rays[i]!.pieces[1]!.span(bounce, eye, 36);
    });
  };
}

function curvedMirror(kit: Kit, kind: "concave" | "convex") {
  const { mirrorX, perM } = BENCH[kind];
  const OBJECT = 50;
  kit.rod("#6c7aa8", 3).span({ x: 20, y: AXIS_Y }, { x: 860, y: AXIS_Y }, 0);
  const arc = Array.from({ length: 12 }, () => kit.rod("#4d8fd6", 12));
  const arrow = (colour: string) => kit.arrow(colour, 8);
  const thing = arrow("#ff6b5a");
  const image = kit.arrow("#7b5cff", 8);
  const thingName = kit.label(kind === "concave" ? "drag the face" : "drag the car", 25, "#05061a", "#ffd23f");
  const imageName = kit.label("picture", 21, "#ffffff", "#7b5cff");
  const rays = Array.from({ length: 4 }, () => kit.rod(kit.flat("#f0a000"), 2.5));
  const behind = [0, 1].map(() => kit.rod(kit.flat("#7b5cff", 0.45), 2));
  // What you see in the mirror.
  const inset = { x: 450, y: 150 };
  kit.place(kit.disc("#e9f3ff", 66), inset.x, inset.y, -6);
  kit.place(kit.ring("#4d8fd6", 68, 5), inset.x, inset.y, -4);
  kit.label("In the mirror", 21).at(inset.x - 126, inset.y, 10);
  const seen = kit.group();
  if (kind === "concave") {
    kit.critter("#ffc9a3", 22, seen);
    kit.box("#c0392b", 18, 4, 6, seen).position.set(0, kit.u(-10), kit.u(22));
  } else {
    kit.box("#ff6b5a", 400, 130, 40, seen).position.y = kit.u(-20);
    kit.box("#bfe9ff", 220, 100, 42, seen).position.y = kit.u(95);
    for (const side of [-1, 1]) kit.ball("#1d2440", 55, seen).position.set(kit.u(side * 120), kit.u(-90), kit.u(20));
  }
  // The curve slider.
  kit.rod("#6c7aa8", 8).span({ x: DIAL.x, y: DIAL.top }, { x: DIAL.x, y: DIAL.bottom }, 0);
  const knob = kit.ball("#ffd23f", 18);
  const radius = kit.label("", 22);

  return (state: KaleidoscopeState) => {
    const set = state.room!;
    const bend = kind === "concave" ? set.radius * perM : set.radius * 60;
    const half = Math.min(95, bend * 0.9);
    const points = Array.from({ length: 13 }, (_, i) => {
      const y = -half + (i * half) / 6;
      const sag = bend - Math.sqrt(bend * bend - y * y);
      return { x: mirrorX + (kind === "concave" ? -sag : sag), y: AXIS_Y + y };
    });
    arc.forEach((piece, i) => piece.span(points[i]!, points[i + 1]!, 0));
    const x = objectX(kind, set.distance);
    const tip = { x, y: AXIS_Y - OBJECT };
    thing.span({ x, y: AXIS_Y }, tip, 14);
    thingName.at(x, tip.y - 22, 30);
    const found = curvedImage(kind, set);
    const m = found.magnification;
    const ix = found.imageDistance === null ? null : mirrorX - found.imageDistance * perM;
    const shown = m !== null && ix !== null && ix > 20 && ix < 880 && Math.abs(m) * OBJECT < 170;
    image.object.visible = imageName.sprite.visible = shown;
    if (shown) {
      image.span({ x: ix, y: AXIS_Y }, { x: ix, y: AXIS_Y - m * OBJECT }, 8);
      imageName.at(ix + (Math.abs(ix - x) < 60 ? 60 : 0), AXIS_Y + (m > 0 ? 22 : -22), 30);
    }
    // One ray parallel to the axis and one to the middle of the mirror.
    const hit = { x: mirrorX, y: tip.y };
    rays[0]!.span(tip, hit, 18);
    rays[2]!.span(tip, { x: mirrorX, y: AXIS_Y }, 18);
    rays[3]!.span({ x: mirrorX, y: AXIS_Y }, { x: mirrorX - 230, y: AXIS_Y + (230 * OBJECT) / Math.max(40, mirrorX - x) }, 18);
    // The reflected parallel ray runs along the line through the focal point.
    const f = found.focalLength * perM;
    const slope = OBJECT / f;
    rays[1]!.span(hit, { x: mirrorX - 230, y: hit.y + 230 * Math.max(-1.1, Math.min(1.1, slope)) }, 18);
    const virtual = shown && ix > mirrorX;
    behind.forEach((line) => (line.mesh.visible = false));
    if (virtual) {
      behind[0]!.span(hit, { x: ix, y: AXIS_Y - m * OBJECT }, 4);
      behind[1]!.span({ x: mirrorX, y: AXIS_Y }, { x: ix, y: AXIS_Y - m * OBJECT }, 4);
    }
    seen.visible = m !== null;
    if (m !== null) {
      // A 400 px car or a 44 px face at life size, drawn as large as the mirror makes it.
      seen.scale.setScalar(Math.min(2.4, Math.abs(m)));
      kit.place(seen, inset.x, inset.y, 10);
      seen.rotation.z = m < 0 ? Math.PI : 0;
    }
    kit.place(knob, DIAL.x, dialY(kind, set.radius), 10);
    radius.set(`curve R ${set.radius.toFixed(2)} m`);
    radius.at(DIAL.x - 40, DIAL.bottom + 30, 20);
  };
}

function mirrorRoom(kit: Kit, level: number) {
  const room = roomOf(level);
  const move = room.kind === "plane" ? wallMirror(kit) : curvedMirror(kit, room.kind);
  const pip = friend(kit, 110, 420);
  return (state: KaleidoscopeState, time: number, still: boolean) => {
    move(state);
    pip(state, time, still);
  };
}

function buildScene(kit: Kit, level: number) {
  const scene = isRoom(level) ? mirrorRoom(kit, level) : kaleidoscope(kit, level);
  const bits = kit.bits();
  return ({ current: state, time, reducedMotion }: { current: KaleidoscopeState; time: number; reducedMotion: boolean }) => {
    scene(state, time, reducedMotion);
    bits(state.fx, 70);
  };
}

export const createKaleidoscopeView = (options: ViewOptions) =>
  createPlaneView<KaleidoscopeState>(options, { plane: "wall", theme: (level) => (isRoom(level) ? "lab" : "day"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
