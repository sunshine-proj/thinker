import { CanvasTexture, SRGBColorSpace } from "three";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { SLIDER, THEATRE, puppetX, shadowFor, showOf, sliderY, type PuppetState } from "./rules";

const AUDIENCE = { x: 480, y: 175, w: 200, h: 120 };

/** The screen as the audience sees it: the puppet's shape, as large and as blurred as its shadow. */
function audience(kit: Kit, puppet: string) {
  const canvas = document.createElement("canvas");
  canvas.width = AUDIENCE.w * 2;
  canvas.height = AUDIENCE.h * 2;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = kit.flat("#ffffff");
  material.map = texture;
  kit.place(kit.box("#5c3b2e", AUDIENCE.w + 14, AUDIENCE.h + 14, 8), AUDIENCE.x, AUDIENCE.y, -80);
  kit.place(kit.box(material, AUDIENCE.w, AUDIENCE.h, 2), AUDIENCE.x, AUDIENCE.y, -70);
  let shown = "";
  return (key: string, shadow: { sizeCm: number; blurCm: number } | null) => {
    if (key === shown) return;
    shown = key;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.fillStyle = shadow ? "#fff3c4" : "#3a2f45";
    context.fillRect(0, 0, AUDIENCE.w, AUDIENCE.h);
    if (shadow) {
      // 100 cm of screen fills the frame's height.
      const size = (shadow.sizeCm / 100) * AUDIENCE.h;
      context.save();
      context.filter = `brightness(0) blur(${((shadow.blurCm / 100) * AUDIENCE.h).toFixed(1)}px)`;
      context.font = `${size.toFixed(1)}px sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(puppet, AUDIENCE.w / 2, AUDIENCE.h / 2);
      context.restore();
    }
    texture.needsUpdate = true;
  };
}

function buildScene(kit: Kit, level: number) {
  const show = showOf(level);
  const { lampX, screenX, y, perCm } = THEATRE;
  kit.ground(500, "#6b3f2a");
  for (const [x, w] of [[-60, 90], [1010, 100]] as const) kit.place(kit.box("#c92a2a", w, 620, 40), x, 230, -40);
  kit.place(kit.box("#6c5a8c", 22, 8, 30), lampX, 495, 0);
  kit.rod("#6c5a8c", 7).span({ x: lampX, y: 500 }, { x: lampX, y }, -10);
  const bulb = kit.flat("#ffd23f");
  const lamp = kit.ball(bulb, 1);
  kit.place(lamp, lampX, y, 0);
  const screen = kit.place(kit.box("#f1f3f5", 18, 400, 50), screenX + 9, y - 5, -10);
  screen.castShadow = false;
  // The wanted heights, marked on the screen.
  for (const size of show.shadowCm) for (const side of [-1, 1]) kit.place(kit.box(kit.flat("#2bd98a"), 38, 3, 4), screenX + 6, y + (side * size * perCm) / 2, 40);
  kit.label("screen", 22).at(screenX + 20, y + 218, 30);
  const stick = kit.rod("#a9764a", 6);
  const body = kit.rod("#ffb4a2", 7);
  const face = kit.label(show.puppet, Math.max(52, show.puppetCm * perCm), "#ffffff", "rgb(0 0 0 / 0%)");
  const rays = [-1, 1].map(() => kit.rod(kit.flat("#ffe08a", 0.75), 2.5));
  const penumbra = kit.box(kit.flat("#8a7fa8"), 8, 1, 52);
  const umbra = kit.box(kit.flat("#1a1420"), 10, 1, 54);
  const size = kit.label("", 24);
  const view = audience(kit, show.puppet);
  kit.label("What the audience sees", 21).at(AUDIENCE.x, AUDIENCE.y + AUDIENCE.h / 2 + 22, -60);
  let knob: ReturnType<Kit["ball"]> | null = null;
  if (show.lampCm === null) {
    kit.rod("#d0c8e8", 8).span({ x: SLIDER.x, y: SLIDER.top }, { x: SLIDER.x, y: SLIDER.bottom }, 0);
    knob = kit.ball("#ff8fb1", 17);
    kit.label("Lamp size", 24).at(SLIDER.x + 22, SLIDER.top - 30, 20);
  }
  const friend = kit.critter("#ff9a3c", 24);
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: PuppetState; time: number; reducedMotion: boolean }) => {
    const shadow = shadowFor(level, state.distance, state.lamp);
    const radius = Math.max(5, shadow.lampCm * 2);
    lamp.scale.setScalar(radius);
    bulb.color.set(state.lit ? "#fff3a0" : "#b8962e");
    const x = puppetX(state.distance);
    const half = (show.puppetCm * perCm) / 2;
    stick.span({ x, y: 500 }, { x, y: y + half }, 0);
    body.span({ x, y: y - half }, { x, y: y + half }, 0);
    face.at(x, y + half + Math.max(24, half), 30);
    rays.forEach((ray, i) => {
      ray.mesh.visible = state.lit;
      if (state.lit) ray.span({ x: lampX, y }, { x: screenX, y: y + ((i === 0 ? -1 : 1) * shadow.sizeCm * perCm) / 2 }, 12);
    });
    const outer = (shadow.sizeCm + shadow.blurCm) * perCm;
    const inner = Math.max(0, (shadow.sizeCm - shadow.blurCm) * perCm);
    penumbra.visible = state.lit;
    umbra.visible = state.lit && inner > 0;
    kit.place(penumbra, screenX + 4, y, -8);
    kit.place(umbra, screenX + 3, y, -7);
    // The screen is 400 px tall; a larger shadow runs off it.
    penumbra.scale.y = Math.min(400, outer);
    umbra.scale.y = Math.min(400, inner);
    size.set(state.lit ? `${shadow.sizeCm.toFixed(1)} cm` : "");
    size.at(screenX - 80, 130, 50);
    view(state.lit ? `${state.distance}/${shadow.lampCm}` : "dark", state.lit ? shadow : null);
    if (knob) kit.place(knob, SLIDER.x, sliderY(state.lamp), 10);
    kit.place(friend, 760, 465 - (state.passed && !reducedMotion ? Math.abs(Math.sin(time * 6)) * 14 : 0), 70);
    bits(state.fx, 60);
  };
}

export const createPuppetView = (options: ViewOptions) => createPlaneView<PuppetState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
