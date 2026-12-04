import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateBeamHalfAngle, soundSpeedIn } from "../../../physics/waves";
import { GAP, MEDIUM_BUTTONS, PITCH_MAX, PITCH_MIN, SLIDER, WHALE, deliveryOf, friendSpot, sliderX, spySpot, type WhaleState } from "./rules";

const WALL_TOP = 20;
const WALL_BOTTOM = 386;
const FLIGHT = 1.6;

function whale(kit: Kit) {
  const body = kit.group();
  kit.ball("#3f7fd1", 40, body).scale.set(1.75, 1, 1);
  const belly = kit.ball("#bfe9ff", 32, body);
  belly.scale.set(1.55, 0.6, 1);
  belly.position.set(kit.u(6), kit.u(-18), kit.u(12));
  const tail = kit.group(body);
  tail.position.x = kit.u(-76);
  for (const side of [-1, 1]) {
    const fin = kit.cone("#3f7fd1", 14, 46, tail);
    fin.position.set(kit.u(-14), kit.u(side * 17), 0);
    fin.rotation.z = Math.PI / 2 - side * 0.9;
  }
  const eye = kit.ball("#ffffff", 8, body);
  eye.position.set(kit.u(36), kit.u(9), kit.u(36));
  kit.ball("#1d2440", 4.5, body).position.set(kit.u(37), kit.u(9), kit.u(43));
  const mouth = kit.ball(kit.flat("#0f2648"), 8, body);
  mouth.position.set(kit.u(55), kit.u(-8), kit.u(30));
  return { body, tail, mouth };
}

function buildScene(kit: Kit, level: number) {
  const delivery = deliveryOf(level);
  const gap = delivery.gap;
  // Map scale: the gap is drawn GAP.width px wide; without a gap, 10 m is 40 px (the waves only show the pitch).
  const pxPerMetre = gap ? GAP.width / gap.width : 4;
  const sea = kit.place(kit.box(kit.own("#1f6fa8", 0.45), 1600, 600, 20), 480, 360, -120);
  const bed = kit.place(kit.box("#c9a86a", 1600, 300, 120), 480, 690, -60);
  bed.castShadow = false;

  const singer = whale(kit);
  kit.place(singer.body, WHALE.x, WHALE.y, 0);

  if (gap) {
    const rock = delivery.media[0] === "air" ? "#8a7a66" : "#c96a5a";
    const top = GAP.y - GAP.width / 2;
    const bottom = GAP.y + GAP.width / 2;
    kit.place(kit.box(rock, 28, top - WALL_TOP, 70), GAP.x, (top + WALL_TOP) / 2, -10);
    kit.place(kit.box(rock, 28, WALL_BOTTOM - bottom, 70), GAP.x, (bottom + WALL_BOTTOM) / 2, -10);
    kit.label(`gap ${gap.width} m`, 24).at(GAP.x, top - 26, 60);
  } else {
    kit.label(`${delivery.distance / 1000} km →`, 28).at(610, WHALE.y - 80, 40);
  }

  const friend = (at: StagePoint, colour: string, name: string) => {
    const holder = kit.group();
    kit.critter(colour, 23, holder);
    const mouth = kit.box(kit.flat("#1d2440"), 16, 4, 4, holder);
    mouth.position.set(0, kit.u(-10), kit.u(24));
    kit.place(holder, at.x, at.y, 10);
    kit.label(name, 23).at(at.x, at.y + 42, 40);
    return { holder, mouth };
  };
  const target = friend(friendSpot(delivery), "#ffb347", delivery.friend);
  if (gap?.eavesdropper) friend(spySpot(delivery), "#8fa3c8", gap.eavesdropper.name);

  const waves = kit.dots("#ffffff", 2.8, 900);

  const buttons =
    delivery.media.length > 1
      ? delivery.media.map((medium) => {
          const at = MEDIUM_BUTTONS[medium];
          const plate = kit.place(kit.box(kit.flat("#ffd23f"), 122, 50, 6), at.x, at.y, 0);
          const text = kit.label(medium === "water" ? "Under water" : "In the air", 25, "#1d2440", "rgb(255 255 255 / 0%)");
          text.at(at.x, at.y, 20);
          return { medium, plate };
        })
      : [];

  // The pitch slider, on a log scale.
  kit.rod(kit.flat("#e9f3ff"), 10).span({ x: SLIDER.x0, y: SLIDER.y }, { x: SLIDER.x1, y: SLIDER.y }, 60);
  for (const hz of [PITCH_MIN, 50, 100, 200, 500, 1000, PITCH_MAX]) {
    kit.place(kit.box(kit.flat("#ffffff"), 3, 18, 4), sliderX(hz), SLIDER.y + 9, 62);
    kit.label(`${hz}`, 21).at(sliderX(hz), SLIDER.y + 31, 70);
  }
  const knob = kit.ball("#ffd23f", 17);
  const note = kit.label("", 26);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<WhaleState>) => {
    const medium = state.flight?.medium ?? state.medium;
    const pitch = state.flight?.pitch ?? state.pitch;
    const wavelength = soundSpeedIn(medium) / pitch;
    sea.visible = medium === "water";
    const t = reducedMotion ? 0 : time;
    singer.body.position.y = kit.pos(WHALE.x, WHALE.y + Math.sin(t * 1.4) * 4).y;
    singer.tail.rotation.y = Math.sin(t * 3) * 0.35;
    singer.mouth.scale.set(1, state.flight ? 1.3 : 0.3, 0.7);
    target.mouth.scale.y = state.delivered ? 2.8 : 1;
    target.holder.rotation.z = state.delivered && !reducedMotion ? Math.sin(time * 8) * 0.3 : 0;

    // The song: wavefronts one wavelength apart; past the gap, only the main beam goes on.
    const front: StagePoint[] = [];
    if (state.flight) {
      const reach = 80 + Math.min(1, (state.time - state.flight.at) / FLIGHT) * 800;
      const spacing = Math.max(10, wavelength * pxPerMetre);
      const arc = (x: number, y: number, r: number, half: number) => {
        const count = Math.max(4, Math.ceil((r * half * 2) / 11));
        for (let i = 0; i <= count; i += 1) {
          const angle = -half + (i / count) * 2 * half;
          const point = { x: x + r * Math.cos(angle), y: y + r * Math.sin(angle) };
          if (point.y > WALL_TOP && point.y < WALL_BOTTOM && point.x < 960) front.push(point);
        }
      };
      const wall = gap ? GAP.x - WHALE.x : 960 - WHALE.x;
      for (let r = 80; r < Math.min(reach, wall); r += spacing) arc(WHALE.x, WHALE.y, r, 0.5);
      if (gap && reach > wall) {
        const half = calculateBeamHalfAngle(wavelength, gap.width);
        for (let r = 16; r < reach - wall; r += spacing) arc(GAP.x, GAP.y, r, half);
      }
    }
    waves.set(front, undefined, 20);

    for (const button of buttons) button.plate.scale.setScalar(button.medium === state.medium ? 1 : 0.86);
    for (const button of buttons) button.plate.material = button.medium === state.medium ? kit.paint("#ffd23f") : kit.paint("#c7d6ee");
    kit.place(knob, sliderX(state.pitch), SLIDER.y, 72);
    note.set(`${state.pitch} Hz · wave ${(soundSpeedIn(state.medium) / state.pitch).toFixed(2)} m in ${state.medium}`);
    note.at((SLIDER.x0 + SLIDER.x1) / 2, SLIDER.y - 32, 80);
    sparks(state.fx, 50);
  };
}

export const createWhaleView = (options: ViewOptions) =>
  createPlaneView<WhaleState>(options, { plane: "wall", theme: (level) => (deliveryOf(level).media.length === 1 && deliveryOf(level).media[0] === "air" ? "day" : "sea"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
