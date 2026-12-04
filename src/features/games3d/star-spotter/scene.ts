import { CanvasTexture, SRGBColorSpace } from "three";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BENCH_CARD, BENCH_TUBE, BENCH_VIEW, benchCards, eyepieceY, viewBench } from "./microscope";
import { APERTURE, APPARENT_FIELD_DEGREES, CARD, MAX_SEPARATION, RAY_PX_PER_M, TUBE_PX_PER_M, TUBE_X0, TUBE_Y, VIEW, benchOf, cardSpots, isBench, targetOf, tubeX, viewOf, type SpotterState } from "./rules";
import { drawSkyObject, drawSpecimen } from "./view";

const SHARPNESS = 2;

/** The round eyepiece view: a flat picture on a glass disc, redrawn only when it changes. */
function eyeglass(kit: Kit, x: number, y: number, r: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2 * r * SHARPNESS;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = kit.flat("#ffffff");
  material.map = texture;
  kit.place(kit.disc(material, r), x, y, 30);
  kit.place(kit.ring("#8fa3c8", r + 2, 6), x, y, 32);
  let shown = "";
  return (key: string, draw: (context: CanvasRenderingContext2D) => void) => {
    if (key === shown) return;
    shown = key;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(SHARPNESS, 0, 0, SHARPNESS, canvas.width / 2, canvas.height / 2);
    context.clearRect(-r, -r, 2 * r, 2 * r);
    draw(context);
    texture.needsUpdate = true;
  };
}

function card(kit: Kit, x: number, y: number, width: number, height: number, text: string, size: number) {
  const back = kit.own("#e9f3ff");
  kit.place(kit.box(back, width, height, 14), x, y, 20);
  const label = kit.label(text, size, "#05061a", "rgb(255 255 255 / 0%)");
  label.at(x, y, 40);
  return (chosen: boolean) => back.color.set(chosen ? "#ffd23f" : "#c9d6f0");
}

function nova(kit: Kit, x: number, y: number) {
  const body = kit.critter("#8b7bff", 30);
  kit.place(body, x, y, 0);
  kit.ball("#ffd23f", 7, body).position.y = kit.u(40);
  return (state: SpotterState, time: number, still: boolean) => kit.place(body, x, y - (state.spotted && !still ? Math.abs(Math.sin(time * 6)) * 14 : 0), 0);
}

function telescope(kit: Kit, level: number) {
  const target = targetOf(level);
  const glass = eyeglass(kit, VIEW.x, VIEW.y, VIEW.r);
  const viewScale = VIEW.r / (APPARENT_FIELD_DEGREES / 2);
  kit.label("Drag the view sideways to fine-focus", 24).at(VIEW.x, VIEW.y + VIEW.r + 14, 50);
  // The tube: a barrel from the big lens to the eyepiece, see-through so the rays show.
  const barrel = kit.rod(kit.own("#4a5a96", 0.45), 70);
  kit.place(kit.ball(kit.own("#bfe9ff", 0.85), 38), TUBE_X0, TUBE_Y, 0).scale.x = 0.24;
  const eyepiece = kit.group();
  kit.ball(kit.own("#bfe9ff", 0.85), 22, eyepiece).scale.x = 0.28;
  kit.ring("#ffd23f", 25, 3, eyepiece).scale.x = 0.3;
  const knob = kit.box("#ffd23f", 18, 14, 18, eyepiece);
  knob.position.y = kit.u(38);
  for (let cm = 0; cm <= MAX_SEPARATION * 100; cm += 10) {
    kit.place(kit.box(kit.flat("#e9f3ff"), 2, cm % 50 === 0 ? 12 : 6, 4), tubeX(cm / 100), TUBE_Y + 46, 20);
    if (cm % 50 === 0) kit.label(`${cm} cm`, 21, "#e9f3ff", "rgb(0 0 0 / 0%)").at(tubeX(cm / 100), TUBE_Y + 62, 20);
  }
  const rays = [-1, 0, 1].map(() => [0, 1, 2].map(() => kit.rod(kit.flat("#ffe08a"), 2.4)));
  const spots = cardSpots(level);
  const objectives = target.objectives.map((f, i) => card(kit, spots.objectives[i]!, CARD.y, CARD.width, CARD.height, `${+(f * 100).toFixed(1)} cm`, 17));
  const eyepieces = target.eyepieces.map((f, i) => card(kit, spots.eyepieces[i]!, CARD.y, CARD.width, CARD.height, `${+(f * 100).toFixed(1)} cm`, 17));
  const middle = (xs: readonly number[]) => (xs[0]! + xs[xs.length - 1]!) / 2;
  kit.label("Big lens", 19).at(middle(spots.objectives), CARD.y + 42, 30);
  kit.label("Eyepiece", 19).at(middle(spots.eyepieces), CARD.y + 42, 30);

  return (state: SpotterState, time: number, still: boolean) => {
    const view = viewOf(state, level);
    const blur = Math.min(60, view.blurDegrees * viewScale);
    const dimming = target.faint ? Math.min(1, view.brightness / 0.25) : 1;
    // The creature waves only while the view is sharp enough to show it: a heavy blur is slow to repaint.
    const wave = still || blur > 4 ? 0 : Math.floor(time * 8) / 8;
    glass(`${state.objective}/${state.eyepiece}/${state.separation.toFixed(4)}/${wave}`, (context) => {
      context.save();
      context.beginPath();
      context.arc(0, 0, VIEW.r, 0, 2 * Math.PI);
      context.clip();
      context.fillStyle = "#03040f";
      context.fillRect(-VIEW.r, -VIEW.r, 2 * VIEW.r, 2 * VIEW.r);
      // A telescope turns the view upside down; a defocused eyepiece blurs every point the same.
      context.rotate(Math.PI);
      context.globalAlpha = 0.15 + 0.85 * dimming;
      if (blur >= 0.6) context.filter = `blur(${((blur / 2) * SHARPNESS).toFixed(1)}px)`;
      drawSkyObject(context, target, (view.objectDegrees / target.objectDegrees) * viewScale, wave);
      context.restore();
    });
    const eyeX = tubeX(state.separation);
    barrel.span({ x: TUBE_X0, y: TUBE_Y }, { x: eyeX, y: TUBE_Y }, -12);
    kit.place(eyepiece, eyeX, TUBE_Y, 0);
    // Rays from the top, middle and bottom of the big lens (paraxial; heights drawn bigger than lengths).
    [-APERTURE / 2, 0, APERTURE / 2].forEach((h0, i) => {
      const slopeIn = target.distance === Number.POSITIVE_INFINITY ? 0 : h0 / target.distance;
      const slope = slopeIn - h0 / view.setup.objectiveFocalLength;
      const hEye = h0 + slope * state.separation;
      const slopeOut = slope - hEye / view.setup.eyepieceFocalLength;
      const points = [
        { x: TUBE_X0 - 60, y: TUBE_Y - (h0 - slopeIn * 0.1) * RAY_PX_PER_M },
        { x: TUBE_X0, y: TUBE_Y - h0 * RAY_PX_PER_M },
        { x: eyeX, y: TUBE_Y - hEye * RAY_PX_PER_M },
        { x: eyeX + 0.12 * TUBE_PX_PER_M, y: TUBE_Y - Math.max(-0.05, Math.min(0.05, hEye + slopeOut * 0.12)) * RAY_PX_PER_M },
      ];
      rays[i]!.forEach((piece, j) => piece.span(points[j]!, points[j + 1]!, 14));
    });
    objectives.forEach((choose, i) => choose(i === state.objective));
    eyepieces.forEach((choose, i) => choose(i === state.eyepiece));
  };
}

function workbench(kit: Kit, level: number) {
  const bench = benchOf(level);
  const { x, objectiveY } = BENCH_TUBE;
  const glass = eyeglass(kit, BENCH_VIEW.x, BENCH_VIEW.y, BENCH_VIEW.r);
  const note = kit.label("", 25);
  note.at(BENCH_VIEW.x, BENCH_VIEW.y + BENCH_VIEW.r + 18, 50);
  // The slide, its lamp and the stand.
  kit.place(kit.box("#6c7aa8", 170, 12, 90), x, objectiveY + 42, 0);
  kit.place(kit.box(kit.own("#bfe9ff", 0.8), 80, 5, 50), x, objectiveY + 33, 10);
  kit.place(kit.ball(kit.flat("#ffe08a"), 13), x, objectiveY + 66, 0);
  kit.rod("#6c7aa8", 14).span({ x: x - 78, y: objectiveY + 48 }, { x: x - 78, y: 130 }, -30);
  const barrel = kit.rod(kit.own("#4a5a96", 0.5), 52);
  const lens = (radius: number) => {
    const made = kit.group();
    kit.ball(kit.own("#bfe9ff", 0.9), radius, made).scale.y = 0.28;
    kit.ball("#ffd23f", 4, made).position.x = kit.u(radius + 3);
    return made;
  };
  kit.place(lens(22), x, objectiveY, 0);
  const top = lens(26);
  const arm = kit.rod("#6c7aa8", 8);
  const rays = [-1, 1].map(() => [0, 1].map(() => kit.rod(kit.flat("#ffe08a"), 2.4)));
  const length = kit.label("", 24);
  const grab = bench.kind === "fit" ? kit.label("drag up/down", 25, "#05061a", "#ffd23f") : null;
  const stop = bench.kind === "fit" ? kit.label("stand: 200 mm", 21) : null;
  if (stop) {
    kit.place(kit.box(kit.flat("#ff6b5a"), 80, 3, 4), x, eyepieceY(200), 36);
    stop.at(x + 104, eyepieceY(200), 40);
  }
  const cards = benchCards(bench).map((spot) => ({ spot, choose: card(kit, spot.x, spot.y, BENCH_CARD.width, BENCH_CARD.height, spot.text, 19) }));

  return (state: SpotterState) => {
    const view = viewBench(bench, state);
    glass(`${state.objective}/${state.eyepiece}/${state.aperture}/${state.tubeMm}`, (context) => {
      context.save();
      context.beginPath();
      context.arc(0, 0, BENCH_VIEW.r, 0, 2 * Math.PI);
      context.clip();
      drawSpecimen(context, bench, view, BENCH_VIEW.r);
      context.restore();
    });
    note.set(`Magnified ×${view.magnification.toFixed(0)}`);
    const y = eyepieceY(state.tubeMm);
    barrel.span({ x, y: objectiveY }, { x, y }, -8);
    kit.place(top, x, y, 0);
    arm.span({ x: x - 78, y: y + 12 }, { x: x - 24, y: y + 12 }, -20);
    rays.forEach((pieces, i) => {
      const side = i === 0 ? -1 : 1;
      pieces[0]!.span({ x, y: objectiveY + 32 }, { x: x + side * 18, y: objectiveY }, 16);
      pieces[1]!.span({ x: x + side * 18, y: objectiveY }, { x: x - side * 20, y }, 16);
    });
    length.set(`tube ${state.tubeMm} mm`);
    length.at(x + 92, (objectiveY + y) / 2, 40);
    grab?.at(x + 96, y, 40);
    cards.forEach(({ spot, choose }) => choose(state[spot.kind] === spot.index));
  };
}

function buildScene(kit: Kit, level: number) {
  const scene = isBench(level) ? workbench(kit, level) : telescope(kit, level);
  const friend = nova(kit, isBench(level) ? 880 : 150, isBench(level) ? 450 : 215);
  const bits = kit.bits();
  return ({ current: state, time, reducedMotion }: { current: SpotterState; time: number; reducedMotion: boolean }) => {
    scene(state, time, reducedMotion);
    friend(state, time, reducedMotion);
    bits(state.fx, 60);
  };
}

export const createSpotterView = (options: ViewOptions) =>
  createPlaneView<SpotterState>(options, { plane: "wall", theme: (level) => (isBench(level) ? "lab" : "space"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
