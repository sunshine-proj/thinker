/**
 * Vector art as data. A picture is a list of simple parts in a 100 × 100 box, so the same
 * art is drawn on a game canvas (`drawArt`) and as SVG in pages (`ArtSvg`), with no image
 * files to download or cache.
 */
interface Paint {
  readonly fill?: string;
  readonly stroke?: string;
  /** Stroke width in box units. */
  readonly width?: number;
  readonly opacity?: number;
}

export type ArtPart =
  | (Paint & { readonly shape: "circle"; readonly cx: number; readonly cy: number; readonly r: number })
  | (Paint & { readonly shape: "ellipse"; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number; readonly rotate?: number })
  /** `d` uses SVG path syntax, which canvas understands through Path2D. */
  | (Paint & { readonly shape: "path"; readonly d: string });

export type Art = readonly ArtPart[];

export const ART_BOX = 100;

export interface DrawArtOptions {
  /** Rotation in radians around the art's centre. */
  readonly rotation?: number;
  /** Mirror left–right. */
  readonly flip?: boolean;
  /** Extra scale along x and y, for squash and stretch. */
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly alpha?: number;
}

const pathCache = new Map<string, Path2D>();
function cachedPath(d: string): Path2D | null {
  if (typeof Path2D === "undefined") {
    return null;
  }
  let path = pathCache.get(d);
  if (!path) {
    path = new Path2D(d);
    pathCache.set(d, path);
  }
  return path;
}

function paint(context: CanvasRenderingContext2D, part: Paint, path?: Path2D): void {
  const previous = context.globalAlpha;
  if (part.opacity !== undefined) {
    context.globalAlpha = previous * part.opacity;
  }
  if (part.fill) {
    context.fillStyle = part.fill;
    if (path) context.fill(path);
    else context.fill();
  }
  if (part.stroke) {
    context.strokeStyle = part.stroke;
    context.lineWidth = part.width ?? 2;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (path) context.stroke(path);
    else context.stroke();
  }
  context.globalAlpha = previous;
}

/** Draws art centred on (x, y) at `size` stage pixels across. */
export function drawArt(context: CanvasRenderingContext2D, art: Art, x: number, y: number, size: number, options: DrawArtOptions = {}): void {
  context.save();
  context.translate(x, y);
  if (options.rotation) context.rotate(options.rotation);
  const scale = size / ART_BOX;
  context.scale(scale * (options.flip ? -1 : 1) * (options.scaleX ?? 1), scale * (options.scaleY ?? 1));
  context.translate(-ART_BOX / 2, -ART_BOX / 2);
  if (options.alpha !== undefined) context.globalAlpha *= options.alpha;
  for (const part of art) {
    if (part.shape === "path") {
      const path = cachedPath(part.d);
      if (path) paint(context, part, path);
      continue;
    }
    context.beginPath();
    if (part.shape === "circle") {
      context.arc(part.cx, part.cy, part.r, 0, 2 * Math.PI);
    } else {
      context.ellipse(part.cx, part.cy, part.rx, part.ry, ((part.rotate ?? 0) * Math.PI) / 180, 0, 2 * Math.PI);
    }
    paint(context, part);
  }
  context.restore();
}
