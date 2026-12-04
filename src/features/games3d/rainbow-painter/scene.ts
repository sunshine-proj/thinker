import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BOUNCE_BUTTON, DROP, SPECTRUM, dropPath, spectrumX, traceBow } from "./raindrop";
import { COLOURS, PRISM, SCREEN_X, VIEW, colourOf, deviationFor, dropOf, isDrop, pictureOf, yOf, type PainterState } from "./rules";

const cssOf = (wavelength: number) => COLOURS.find((colour) => colour.name === colourOf(wavelength))!.css;

function painter(kit: Kit) {
  const body = kit.critter("#ff9a3c", 28);
  kit.cone("#7b5cff", 17, 26, body).position.y = kit.u(34);
  return (state: PainterState, x: number, y: number, time: number, still: boolean) => kit.place(body, x, y - (state.solved && !still ? Math.abs(Math.sin(time * 6)) * 14 : 0), 20);
}

function prismScene(kit: Kit, level: number) {
  const picture = pictureOf(level);
  const { x, y, size } = PRISM;
  const incoming = kit.rod(kit.flat("#ffffff"), 7);
  // The fan: one beam per step of wavelength.
  const fan = Array.from({ length: 31 }, (_, i) => ({ wavelength: 400 + i * 10, beam: kit.rod(kit.flat(cssOf(400 + i * 10), 0.8), 3.2) }));
  // The prism: its two triangular faces and the edges between them.
  const corners = [{ x, y: y - size / 2 }, { x: x + size / 2, y: y + size / 2 }, { x: x - size / 2, y: y + size / 2 }];
  for (let i = 1; i < 12; i += 1) {
    const share = i / 12;
    const row = y - size / 2 + size * share;
    kit.rod(kit.own("#a5d8ff", 0.3), size / 12).span({ x: x - (size / 2) * share, y: row }, { x: x + (size / 2) * share, y: row }, 8);
  }
  corners.forEach((corner, i) => {
    for (const lift of [-20, 40]) kit.rod("#d0ebff", 7).span(corner, corners[(i + 1) % 3]!, lift);
    kit.rod("#d0ebff", 7).span(corner, corner, -20, 40);
  });
  kit.place(kit.box("#8b97b8", 160, 14, 90), x, y + size / 2 + 12, 10);
  // The screen with the picture's spots.
  kit.place(kit.box("#f8f9fa", 56, VIEW.bottom - VIEW.top + 40, 20), SCREEN_X + 16, (VIEW.top + VIEW.bottom) / 2, -20);
  const spots = picture.spots.map((spot) => {
    const material = kit.own("#ced4da");
    kit.place(kit.ball(material, 11), SCREEN_X, yOf(spot.deviation), 14);
    return material;
  });
  const marker = kit.ring(kit.flat("#ffd23f"), 18, 3.5);
  const wanted = kit.label("", 27);
  const swatch = kit.own("#ffffff");
  kit.place(kit.box(swatch, 34, 34, 16), SCREEN_X + 140, 300, 0);
  const need = kit.label("paint", 21, "#ffffff", "rgb(0 0 0 / 0%)");
  const friend = painter(kit);

  return (state: PainterState, time: number, still: boolean) => {
    incoming.span({ x: 0, y: y + 40 - (state.incidence - 60) * 2 }, { x: x - 28, y }, 20);
    for (const { wavelength, beam } of fan) {
      const deviation = deviationFor(state.incidence, wavelength);
      const end = deviation === null ? null : yOf(deviation);
      beam.mesh.visible = end !== null && end > VIEW.top - 30 && end < VIEW.bottom + 30;
      if (beam.mesh.visible) beam.span({ x: x + 28, y }, { x: SCREEN_X, y: end! }, 20, 10);
    }
    spots.forEach((material, i) => material.color.set(i < state.painted ? COLOURS.find((colour) => colour.name === picture.spots[i]!.colour)!.css : "#ced4da"));
    const index = Math.min(state.painted, picture.spots.length - 1);
    const spot = picture.spots[index]!;
    marker.visible = !state.solved;
    kit.place(marker, SCREEN_X, yOf(spot.deviation), 20);
    wanted.set(state.solved ? "Done!" : `${spot.label}: ${spot.colour}`);
    wanted.at(SCREEN_X - 110, yOf(spot.deviation) - 24, 50);
    swatch.color.set(COLOURS.find((colour) => colour.name === spot.colour)!.css);
    need.at(SCREEN_X + 140, 270, 20);
    friend(state, 130, 440, time, still);
  };
}

function dropScene(kit: Kit, level: number) {
  const task = dropOf(level);
  const { x, y, r } = DROP;
  kit.place(kit.ball(kit.own("#74c0fc", 0.28), r), x, y, 0).castShadow = false;
  kit.place(kit.ring(kit.flat("#d0ebff"), r, 2.5), x, y, 0);
  const rayCount = task.kind === "minimum" ? 3 : 1;
  const rays = Array.from({ length: rayCount }, (_, i) => {
    const material = kit.flat("#ffd23f", i === 0 ? 1 : 0.45);
    return { material, pieces: Array.from({ length: 5 }, () => kit.rod(material, i === 0 ? 5 : 2.5)) };
  });
  const bounces = [kit.ball("#ffffff", 6), kit.ball("#ffffff", 6)];
  const at = (p: { x: number; y: number }): StagePoint => ({ x: x + p.x * r, y: y - p.y * r });
  const sun = kit.ball(kit.flat("#ffd23f"), 22);
  const grab = kit.label(task.kind === "minimum" ? "Drag the sunlight up or down" : "Drag along the colours", 24, "#05061a", "#ffd23f");
  let knob: ReturnType<Kit["ring"]> | null = null;
  let bounceLabel: ReturnType<Kit["label"]> | null = null;
  if (task.kind !== "minimum") {
    const step = (SPECTRUM.maximum - SPECTRUM.minimum) / 37;
    for (let i = 0; i < 37; i += 1) {
      const wavelength = SPECTRUM.minimum + (i + 0.5) * step;
      kit.place(kit.box(kit.flat(cssOf(wavelength)), (SPECTRUM.to - SPECTRUM.from) / 37 + 1, 26, 14), spectrumX(wavelength), SPECTRUM.y, 0);
    }
    knob = kit.ring(kit.flat("#ffffff"), 20, 4);
  }
  if (task.kind === "secondary") {
    kit.place(kit.box("#ffffff", BOUNCE_BUTTON.width, BOUNCE_BUTTON.height, 14), BOUNCE_BUTTON.x, BOUNCE_BUTTON.y, 0);
    bounceLabel = kit.label("", 25, "#1d2440", "rgb(0 0 0 / 0%)");
    bounceLabel.at(BOUNCE_BUTTON.x, BOUNCE_BUTTON.y, 16);
  }
  const friend = painter(kit);

  return (state: PainterState, time: number, still: boolean) => {
    const set = state.drop!;
    const trace = traceBow(task, set);
    const colour = task.kind === "minimum" ? "#ffd23f" : cssOf(set.wavelength);
    rays.forEach((ray, i) => {
      const incidence = Math.min(89.9, Math.max(0, trace.incidence + (i === 0 ? 0 : i === 1 ? -3 : 3)));
      const path = dropPath(incidence, trace.index, set.reflections);
      const points = path.points.map(at);
      const last = path.points[path.points.length - 1]!;
      const line = [{ x: 90, y: points[0]!.y }, ...points, at({ x: last.x + path.out.x * 1.35, y: last.y + path.out.y * 1.35 })];
      ray.material.color.set(colour);
      ray.pieces.forEach((piece, j) => {
        piece.mesh.visible = j < line.length - 1;
        if (piece.mesh.visible) piece.span(line[j]!, line[j + 1]!, 10 + i * 2);
      });
      if (i === 0) {
        bounces.forEach((ball, k) => {
          ball.visible = k < set.reflections;
          if (ball.visible) kit.place(ball, points[k + 1]!.x, points[k + 1]!.y, 14);
        });
        kit.place(sun, 90, points[0]!.y, 12);
      }
    });
    grab.at(task.kind === "minimum" ? 170 : 220, task.kind === "minimum" ? 440 : SPECTRUM.y - 40, 30);
    if (knob) kit.place(knob, spectrumX(set.wavelength), SPECTRUM.y, 20);
    bounceLabel?.set(`Bounces: ${set.reflections}`);
    friend(state, 840, 300, time, still);
  };
}

function buildScene(kit: Kit, level: number) {
  const scene = isDrop(level) ? dropScene(kit, level) : prismScene(kit, level);
  const bits = kit.bits();
  return ({ current: state, time, reducedMotion }: { current: PainterState; time: number; reducedMotion: boolean }) => {
    scene(state, time, reducedMotion);
    bits(state.fx, 60);
  };
}

export const createPainterView = (options: ViewOptions) => createPlaneView<PainterState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
