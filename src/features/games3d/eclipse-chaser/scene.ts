import { BufferAttribute, BufferGeometry, CircleGeometry, DoubleSide } from "three";
import { createRandom } from "../../../game-engine/arcade/art/motion";
import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { MOON_ORBIT_TILT_RADIANS, calculateIlluminatedFraction, calculateMoonLatitude, calculateMoonShadowOnEarth, isWaxing } from "../../../physics/astronomy";
import { EARTH, KM_PER_PX, ORBIT_RADIUS, VIEW, eclipseLevelOf, moonSpot, nodeAfter, shadowCentre, skyFrom, targetWords, type EclipseState, type SkyTarget } from "./rules";

const TURN = 2 * Math.PI;

const ROWS = 40;

/** The lit part of the Moon's face, whatever its phase: one strip of triangles, reshaped as the Moon moves. */
function moonFace(kit: Kit, x: number, y: number, r: number) {
  const night = kit.place(kit.disc(kit.flat("#2a2b46"), r), x, y, 0);
  const skin = kit.flat("#f4f1de");
  skin.side = DoubleSide;
  const shape = new BufferGeometry();
  const points = new BufferAttribute(new Float32Array((ROWS + 1) * 6), 3);
  shape.setAttribute("position", points);
  const faces: number[] = [];
  for (let row = 0; row < ROWS; row += 1) faces.push(row * 2, row * 2 + 1, row * 2 + 2, row * 2 + 1, row * 2 + 3, row * 2 + 2);
  shape.setIndex(faces);
  const lit = kit.mesh(shape, skin);
  lit.castShadow = false;
  lit.frustumCulled = false;
  kit.place(lit, x, y, 1);
  return {
    colour: skin.color,
    show(elongation: number) {
      const k = calculateIlluminatedFraction(elongation);
      const side = isWaxing(elongation) ? 1 : -1;
      for (let row = 0; row <= ROWS; row += 1) {
        const up = Math.cos((row / ROWS) * Math.PI);
        const half = Math.sin((row / ROWS) * Math.PI);
        // The terminator is a half-ellipse at (1 − 2k) of each row's half-width, measured towards the lit limb.
        points.setXYZ(row * 2, kit.u(side * (1 - 2 * k) * half * r), kit.u(up * r), 0);
        points.setXYZ(row * 2 + 1, kit.u(side * half * r), kit.u(up * r), 0);
      }
      points.needsUpdate = true;
    },
    set visible(shown: boolean) {
      lit.visible = night.visible = shown;
    },
  };
}

function buildSky(kit: Kit, level: number) {
  const entry = eclipseLevelOf(level);
  if (entry.mode !== "sky") throw new Error("not a sky level");
  // The Sun, far to the left, and its parallel light.
  kit.place(kit.disc(kit.flat("#ffd23f"), 150), -150, EARTH.y, -20);
  kit.place(kit.disc(kit.flat("#fff6c8", 0.35), 175), -150, EARTH.y, -30);
  for (let y = EARTH.y - 180; y <= EARTH.y + 180; y += 45) kit.rod(kit.flat("#ffe08a", 0.22), 2).span({ x: 50, y }, { x: EARTH.x + ORBIT_RADIUS + 50, y }, -30);
  kit.label("Sunlight →", 19).at(80, 112, 40);
  // Earth's shadow behind it.
  kit.place(kit.box(kit.flat("#000000", 0.5), ORBIT_RADIUS + 50, 60, 2), EARTH.x + (ORBIT_RADIUS + 50) / 2, EARTH.y, -24);

  const above = kit.dots("#7fd0ff", 2.8, 72);
  const below = kit.dots("#4a5c92", 1.8, 72);
  const nodes = [0, 1].map(() => {
    const made = kit.box(kit.flat("#ffd23f"), 15, 15, 6);
    made.rotation.z = Math.PI / 4;
    return made;
  });

  const earth = kit.group();
  kit.ball("#3f7fd1", 30, earth);
  const land = kit.ball("#5cc461", 13, earth);
  land.position.set(kit.u(-11), kit.u(6), kit.u(24));
  land.scale.z = 0.4;
  kit.place(earth, EARTH.x, EARTH.y, 0);
  // The night side, away from the Sun.
  const night = kit.mesh(new CircleGeometry(kit.u(31), 32, -Math.PI / 2, Math.PI), kit.flat("#020414", 0.6));
  kit.place(night, EARTH.x, EARTH.y, 33);
  kit.label("Earth", 17).at(EARTH.x, EARTH.y + 46, 40);

  const moon = kit.group();
  kit.ball(kit.flat("#3a3d5c"), 16, moon);
  // The Sun is on the left, so the left half of the Moon is always the lit one.
  kit.mesh(new CircleGeometry(kit.u(16), 32, Math.PI / 2, Math.PI), kit.flat("#f4f1de"), moon).position.z = kit.u(17);
  const grab = kit.ring(kit.flat("#ffd23f"), 25, 2.5);

  // What Nova sees from Earth.
  const panel = kit.own("#101a44");
  kit.place(kit.disc(panel, VIEW.r + 14), VIEW.x, VIEW.y, -12);
  const face = moonFace(kit, VIEW.x, VIEW.y, VIEW.r - 18);
  const sun = kit.disc(kit.flat("#ffd23f"), 44);
  kit.place(sun, VIEW.x, VIEW.y, 0);
  const cover = kit.disc(kit.flat("#05061a"), 46);
  kit.label("What Nova sees", 19).at(VIEW.x, VIEW.y + VIEW.r + 32, 40);
  const order = kit.label("", 21);

  // The side view: the Moon above or below the Sun–Earth line (tilt drawn bigger).
  const side = { x: VIEW.x, y: 372 };
  let sideMoon: ReturnType<Kit["ball"]> | null = null;
  if (entry.node !== undefined) {
    kit.rod(kit.flat("#ffe08a", 0.7), 2).span({ x: side.x - 110, y: side.y }, { x: side.x + 110, y: side.y }, 0);
    kit.place(kit.ball("#3f7fd1", 9), side.x, side.y, 0);
    sideMoon = kit.ball("#f4f1de", 7);
    kit.label("Side view (tilt not to scale)", 16).at(side.x, side.y + 40, 20);
  }
  const say = kit.caption(300, 416, 62, 18);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<EclipseState>) => {
    const node = entry.node !== undefined ? nodeAfter(entry.node, state.months) : null;
    const up: StagePoint[] = [];
    const down: StagePoint[] = [];
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * TURN;
      (node === null || Math.sin(a - node) >= 0 ? up : down).push(moonSpot(a));
    }
    above.set(up, undefined, -6);
    below.set(down, undefined, -6);
    nodes.forEach((mark, index) => {
      mark.visible = node !== null;
      if (node === null) return;
      const spot = moonSpot(node + index * Math.PI);
      kit.place(mark, spot.x, spot.y, -4);
    });
    earth.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.3) * 0.2;
    const at = moonSpot(state.elongation);
    kit.place(moon, at.x, at.y, 0);
    grab.visible = state.dragging;
    kit.place(grab, at.x, at.y, 18);

    const show = state.lastLook?.show;
    const solar = show?.kind === "solar";
    panel.color.set(solar && show.eclipse !== "none" ? "#05081e" : "#101a44");
    sun.visible = cover.visible = solar;
    if (solar) {
      // The Sun with the new moon in front of it (or beside it, if the shadow missed).
      const shift = show.eclipse === "none" ? 52 : show.eclipse === "partial" ? 24 : 0;
      cover.scale.setScalar(show.eclipse === "annular" ? 40 / 46 : 1);
      kit.place(cover, VIEW.x + shift * 0.6, VIEW.y - shift * (node !== null && calculateMoonLatitude(-node) > 0 ? 1 : -1), 6);
    }
    // In Earth's shadow the full moon turns red; a partial eclipse only dims it to orange.
    face.show(state.elongation);
    face.visible = !solar;
    face.colour.set(show?.kind === "lunar" && show.eclipse === "total" ? "#c4512d" : show?.kind === "lunar" && show.eclipse === "partial" ? "#d9906c" : "#f4f1de");

    if (sideMoon && node !== null) {
      const height = (calculateMoonLatitude(state.elongation - node) / MOON_ORBIT_TILT_RADIANS) * 26;
      kit.place(sideMoon, side.x - Math.cos(state.elongation) * 70, side.y - height, 4);
    }
    const next = entry.targets[Math.min(state.done, entry.targets.length - 1)] as SkyTarget;
    order.set(`Show: ${targetWords(next)}${entry.targets.length > 1 ? ` (${Math.min(state.done + 1, entry.targets.length)} of ${entry.targets.length})` : ""}`);
    order.at(VIEW.x - 30, 84, 40);
    say(state.message);
    sparks(state.fx, 40);
  };
}

function buildChase(kit: Kit, level: number) {
  const entry = eclipseLevelOf(level);
  if (entry.mode !== "chase") throw new Error("not a chase level");
  // The ocean from high above, with islands.
  kit.place(kit.box("#1f6fb8", 960, 540, 20), 480, 270, -40);
  const random = createRandom(196);
  for (let i = 0; i < 9; i += 1) {
    const at = { x: random() * 960, y: 40 + random() * 460 };
    const r = 14 + random() * 30;
    const sand = kit.place(kit.ball("#e6d38a", r), at.x, at.y, -30);
    sand.scale.set(1, 0.6, 0.25);
    const green = kit.place(kit.ball("#5cc461", r * 0.7), at.x, at.y, -26);
    green.scale.set(1, 0.57, 0.3);
  }
  for (const storm of entry.storms) {
    for (const [dx, dy, r] of [[0, 0, 1], [-0.5, 0.2, 0.6], [0.5, 0.15, 0.65], [0.1, -0.45, 0.55]] as const) {
      kit.place(kit.ball("#565c7e", r * storm.r), storm.x + dx * storm.r, storm.y + dy * storm.r, 0).scale.z = 0.4;
    }
    kit.label("⚡ Storm", 20).at(storm.x, storm.y + storm.r + 16, 60);
  }
  // The Moon's shadow: the wide half-shadow, then the dark middle (or, when the Moon is far, the lighter ring zone).
  const size = calculateMoonShadowOnEarth(entry.moonDistance);
  const penumbra = size.penumbra / 1000 / KM_PER_PX;
  const middle = Math.abs(size.umbra) / 1000 / KM_PER_PX;
  const shadow = kit.group();
  for (const share of [1, 0.75, 0.5, 0.28]) kit.disc(kit.flat("#05061a", 0.13), Math.max(middle, penumbra * share), shadow).position.z = kit.u(2 - share);
  kit.disc(kit.flat("#05061a", entry.kind === "total" ? 0.9 : 0.65), middle, shadow).position.z = kit.u(4);
  kit.ring(kit.flat(entry.kind === "total" ? "#e9f3ff" : "#ffd23f"), middle, 1.6, shadow).position.z = kit.u(6);
  const name = kit.label(entry.kind === "total" ? "Dark middle (umbra)" : "Ring-of-fire zone", 18);
  const course = kit.arrow("#ffffff", 3);

  const plane = kit.group();
  const fuselage = kit.ball("#ffffff", 8, plane);
  fuselage.scale.set(2.1, 0.6, 0.8);
  kit.box("#ff6b5a", 9, 34, 3, plane).position.x = kit.u(-2);
  kit.box("#ff6b5a", 6, 14, 3, plane).position.x = kit.u(-15);

  // The sky from the plane: the Sun, and the Moon in front of it at their true sizes.
  const view = { x: 856, y: 168 };
  const air = kit.own("#5aa0e6");
  kit.place(kit.disc(air, 66), view.x, view.y, 40);
  const corona = kit.place(kit.disc(kit.flat("#e9f3ff", 0.45), 58), view.x, view.y, 42);
  kit.place(kit.disc(kit.flat("#ffd23f"), 30), view.x, view.y, 44);
  const disc = kit.disc(kit.flat("#1d2440"), 30);
  const seen = kit.label("", 19);
  const watched = kit.label("", 18);
  const say = kit.caption(330, 482, 56, 18);
  const sparks = kit.bits();

  return ({ current: state }: FrameView<EclipseState>) => {
    const centre = shadowCentre(entry, state.time);
    kit.place(shadow, centre.x, centre.y, 0);
    name.at(Math.max(110, Math.min(850, centre.x)), Math.min(440, centre.y + middle + 22), 60);
    const direction = (entry.shadow.direction * Math.PI) / 180;
    course.object.visible = centre.x < 900;
    if (centre.x < 900) {
      const from = { x: Math.max(20, centre.x) + 14 * Math.cos(direction), y: centre.y - 14 * Math.sin(direction) };
      course.span(from, { x: from.x + 44 * Math.cos(direction), y: from.y - 44 * Math.sin(direction) }, 14);
    }
    kit.place(plane, state.plane.x, state.plane.y, 30);
    plane.rotation.z = state.plane.heading;

    const sky = skyFrom(entry, state.plane.x, state.plane.y, state.time);
    const dark = sky.kind === "total" ? 1 : sky.covered * 0.7;
    air.color.setRGB((90 - 85 * dark) / 255, (160 - 154 * dark) / 255, (230 - 204 * dark) / 255, "srgb");
    corona.visible = sky.kind === "total";
    const shift = Math.min(66, (30 * sky.separation) / sky.sunRadius);
    const away = Math.atan2(state.plane.y - centre.y, state.plane.x - centre.x);
    disc.scale.setScalar(sky.moonRadius / sky.sunRadius);
    // Far from the shadow the Moon is outside the little window.
    disc.visible = shift < 60;
    kit.place(disc, view.x - shift * Math.cos(away), view.y - shift * Math.sin(away), 46);
    seen.set(sky.kind === "total" ? "TOTAL" : sky.kind === "annular" ? "RING OF FIRE" : sky.kind === "partial" ? `${Math.round(sky.covered * 100)}% covered` : "Sun");
    seen.at(view.x, view.y + 86, 60);
    watched.set(`Watched ${(state.watched / 60).toFixed(1)} of ${entry.minutes} min`);
    watched.at(view.x - 30, view.y + 112, 60);
    say(state.message);
    sparks(state.fx, 50);
  };
}

export const createEclipseView = (options: ViewOptions) =>
  createPlaneView<EclipseState>(options, { plane: "wall", theme: "space", build: (kit, level) => (eclipseLevelOf(level).mode === "sky" ? buildSky(kit, level) : buildChase(kit, level)), events: (state) => state.events });
