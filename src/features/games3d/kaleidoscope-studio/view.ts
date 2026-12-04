import { drawArt, type Art } from "../../../game-engine/arcade/art/shapes";
import { findMirrorImages, type MirrorPoint } from "../../../physics/optics";
import { MIRROR_REFLECTANCE, STICKER_SIZE, stickerPoint, type KaleidoscopeState } from "./rules";

/** The flat picture between the mirrors: the sticker, the drawing and every mirror image of both. */
const STROKE_COLOURS = ["#ff6b5a", "#3ed6a5", "#ffd23f", "#7b5cff", "#5ab4ff", "#ff8fb1"];

/** Draws in mirror coordinates (hinge at 0, 0; y up) through an image's transformation. */
function withImage(context: CanvasRenderingContext2D, image: { rotation: number; flipped: boolean } | null, draw: () => void): void {
  context.save();
  context.scale(1, -1);
  if (image) {
    context.rotate(image.rotation);
    if (image.flipped) context.scale(1, -1);
  }
  draw();
  context.restore();
}

function drawStrokes(context: CanvasRenderingContext2D, state: KaleidoscopeState, angle: number): void {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 5;
  state.strokes.forEach((stroke, strokeIndex) => {
    if (stroke.length === 0) return;
    context.strokeStyle = STROKE_COLOURS[strokeIndex % STROKE_COLOURS.length]!;
    const images = stroke.map((point) => new Map(findMirrorImages(point, angle).map((image) => [image.sequence, image])));
    const keys = new Set<string>(["", ...images.flatMap((map) => [...map.keys()])]);
    for (const key of keys) {
      const sample = key === "" ? null : images.find((map) => map.has(key))?.get(key);
      context.globalAlpha = sample ? MIRROR_REFLECTANCE ** sample.reflections : 1;
      withImage(context, sample ?? null, () => {
        context.beginPath();
        if (stroke.length === 1) {
          context.arc(stroke[0]!.x, stroke[0]!.y, 2.5, 0, 2 * Math.PI);
          context.stroke();
          return;
        }
        for (let i = 1; i < stroke.length; i += 1) {
          // The same image of both ends: a point near a mirror's edge may have fewer images than its neighbour.
          if (key !== "" && !(images[i - 1]?.has(key) && images[i]?.has(key))) continue;
          const from: MirrorPoint = stroke[i - 1]!;
          const to: MirrorPoint = stroke[i]!;
          context.moveTo(from.x, from.y);
          context.lineTo(to.x, to.y);
        }
        context.stroke();
      });
    }
  });
  context.globalAlpha = 1;
}

/** Draws the whole kaleidoscope with the hinge at (0, 0) of the context. */
export function drawPattern(context: CanvasRenderingContext2D, state: KaleidoscopeState, angle: number, art: Art): void {
  const sticker = stickerPoint(state);
  const drawSticker = () => drawArt(context, art, sticker.x, sticker.y, STICKER_SIZE, { scaleY: -1, rotation: angle / 2 - Math.PI / 2 });
  // Each reflection loses a little light.
  for (const image of findMirrorImages(sticker, angle)) {
    context.globalAlpha = MIRROR_REFLECTANCE ** image.reflections;
    withImage(context, image, drawSticker);
  }
  context.globalAlpha = 1;
  withImage(context, null, drawSticker);
  drawStrokes(context, state, angle);
}
