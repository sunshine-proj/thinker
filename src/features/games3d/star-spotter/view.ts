import { createRandom } from "../../../game-engine/arcade/art/motion";
import type { SkyTarget } from "./rules";
import type { Bench, viewBench } from "./microscope";

/** The flat pictures seen through the eyepiece. The scene shows them on a round glass; nothing here decides a result. */
function drawCreature(context: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string, waving: number): void {
  const r = Math.max(1, size / 2);
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, r, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = colour;
  context.lineWidth = Math.max(1, r * 0.25);
  context.beginPath();
  context.moveTo(x + r * 0.7, y - r * 0.4);
  context.lineTo(x + r * (1.5 + 0.2 * waving), y - r * 1.3);
  context.moveTo(x - r * 0.4, y - r * 0.9);
  context.lineTo(x - r * 0.6, y - r * 1.6);
  context.stroke();
  for (const [colourOfEye, radius, drop] of [["#ffffff", 0.28, -0.15], ["#1d2440", 0.13, -0.12]] as const) {
    context.fillStyle = colourOfEye;
    for (const dx of [-0.35, 0.35]) {
      context.beginPath();
      context.arc(x + dx * r, y + drop * r, r * radius, 0, 2 * Math.PI);
      context.fill();
    }
  }
}

function disc(context: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number): void {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, r, 0, 2 * Math.PI);
  context.fill();
}

function oval(context: CanvasRenderingContext2D, colour: string, x: number, y: number, rx: number, ry: number, angle = 0): void {
  context.fillStyle = colour;
  context.beginPath();
  context.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  context.fill();
}

/** The sky object as seen in the eyepiece: `scale` px per naked-eye degree, centred on (0, 0). */
export function drawSkyObject(context: CanvasRenderingContext2D, target: SkyTarget, scale: number, time: number): void {
  const size = target.objectDegrees * scale;
  const small = target.creatureDegrees * scale;
  const creature = () => drawCreature(context, target.creatureAt.x * scale, -target.creatureAt.y * scale, small, "#3ed6a5", Math.sin(time * 4));
  switch (target.kind) {
    case "hill":
    case "comet":
      oval(context, target.kind === "comet" ? "#2f5a8a" : "#2f6b3a", 0, small * 3 + size * 0.5, size, size * 0.5);
      context.fillStyle = "#6b4a2a";
      context.fillRect(-small * 0.4, small * 0.5, small * 0.8, small * 3);
      if (target.kind === "comet") {
        context.fillStyle = "#ff9a1f";
        context.beginPath();
        context.moveTo(-small * 2, small * 3);
        context.lineTo(-small * 3, small * 0.6);
        context.lineTo(-small * 4, small * 3);
        context.fill();
      }
      break;
    case "moon":
      disc(context, target.id === "red-moon" ? "#d9534f" : "#c9d1e0", 0, 0, size / 2);
      for (const [cx, cy, cr] of [[-0.2, -0.15, 0.12], [0.25, 0.1, 0.09], [0.05, 0.3, 0.07], [0, 0.02, 0.1]] as const) disc(context, "rgb(0 0 0 / 18%)", cx * size, cy * size, cr * size);
      break;
    case "ringed":
      context.strokeStyle = "#ffe08a";
      context.lineWidth = Math.max(2, size * 0.05);
      context.beginPath();
      context.ellipse(0, 0, size / 2, size * 0.14, -0.15, 0, 2 * Math.PI);
      context.stroke();
      disc(context, "#ff8fb1", 0, 0, size * 0.26);
      disc(context, "#c9d1e0", target.creatureAt.x * scale, -target.creatureAt.y * scale, small * 1.6);
      break;
    case "twins":
      for (const x of [-0.3, 0.3]) disc(context, x < 0 ? "#c9d1e0" : "#ffc2d4", x * size, 0, size * 0.18);
      break;
    case "nebula":
    case "galaxy": {
      const colours = target.kind === "nebula" ? ["#7b5cff", "#3ed6a5", "#ff8fb1"] : ["#ffe08a", "#ff8fb1", "#5ab4ff"];
      colours.forEach((colour, index) => {
        context.save();
        context.globalAlpha *= 0.55;
        oval(context, colour, (index - 1) * size * 0.12, (index - 1) * size * 0.05, size * (0.5 - index * 0.1), size * (target.kind === "galaxy" ? 0.18 : 0.38), target.kind === "galaxy" ? 0.4 : index);
        context.restore();
      });
      break;
    }
  }
  creature();
}

/** The specimen under the microscope, in a view `r` px in radius. A gap the aperture cannot resolve runs together. */
export function drawSpecimen(context: CanvasRenderingContext2D, bench: Bench, view: ReturnType<typeof viewBench>, r: number): void {
  context.fillStyle = "#fdf6e3";
  context.fillRect(-r, -r, 2 * r, 2 * r);
  if (bench.kind === "resolve") {
    // 0.5 µm drawn as it looks: 0.2 mm in the view is 20 px. The blur is the smallest gap the aperture separates.
    const gap = Math.min(r, view.gapMm * 100);
    const blur = Math.min(24, (view.resolutionMeters / 0.5e-6) * gap * 0.45);
    context.filter = `blur(${blur.toFixed(1)}px)`;
    for (const side of [-1, 1]) disc(context, "#7a3fb0", (side * gap) / 2, 0, Math.max(2, gap * 0.36));
    context.filter = "none";
    return;
  }
  const size = Math.min(2.4 * r, view.magnification * 0.4);
  oval(context, "#bfe3a8", 0, 0, size / 2, size * 0.4, 0.3);
  disc(context, "#6f9d5f", size * 0.08, -size * 0.04, size * 0.13);
  const random = createRandom(31);
  for (let i = 0; i < 14; i += 1) oval(context, i % 2 ? "#4f8f46" : "#e0a53b", (random() - 0.5) * size * 0.7, (random() - 0.5) * size * 0.55, size * 0.045, size * 0.025, random() * 3);
}
