import type { CastId } from "../../data/games/arcadeCatalog";
import { WORLD_LOOKS } from "../../data/games/gamesHub";
import type { Art } from "./art/shapes";

/**
 * The arcade's original cast (ROADMAP task 172). Each host has a look, a short voice and
 * four moods. Characters are drawn from the same art data on canvas and in SVG.
 */
export type CastMood = "idle" | "happy" | "surprised" | "oops";

export interface CastMember {
  readonly id: CastId;
  readonly name: string;
  readonly role: string;
  /** Short lines the host says; kept simple enough for a 7-year-old to read. */
  readonly hello: string;
  readonly cheer: string;
  readonly oops: string;
}

export const CAST: Readonly<Record<CastId, CastMember>> = Object.freeze({
  pip: {
    id: "pip",
    name: "Pip",
    role: "robot inventor",
    hello: "Beep! I'm Pip. I build things that move, spark and spin.",
    cheer: "Beep-beep! That worked perfectly!",
    oops: "Whirr… not quite. Let's tweak it and try again!",
  },
  nova: {
    id: "nova",
    name: "Nova",
    role: "space fox",
    hello: "Hi, I'm Nova! Let's explore stars, atoms and everything in between.",
    cheer: "Out of this world! Brilliant!",
    oops: "Whoops, off course! Every astronaut tries again.",
  },
  bubbles: {
    id: "bubbles",
    name: "Bubbles",
    role: "octopus scientist",
    hello: "Blub! I'm Bubbles. Water and waves are my favourite things.",
    cheer: "Eight arms up! You did it!",
    oops: "Blub… that splashed the wrong way. Have another go!",
  },
  ember: {
    id: "ember",
    name: "Ember",
    role: "little dragon",
    hello: "Hello! I'm Ember. I love light, heat and anything that glows.",
    cheer: "Roar-some! You got it!",
    oops: "Puff… so close! Look again and try once more.",
  },
});

export const CAST_IDS: readonly CastId[] = Object.freeze(["pip", "nova", "bubbles", "ember"]);

/** The host who introduces a world's games. */
export function worldHost(worldId: string): CastMember {
  return CAST[WORLD_LOOKS[worldId]?.host ?? "pip"];
}

const WORLD_GREETINGS: Readonly<Record<string, string>> = Object.freeze({
  mechanics: "Let's launch, push and bounce things!",
  electromagnetism: "Sparks and magnets ahead. Zap!",
  thermodynamics: "Hot, cold and everything in between!",
  optics: "Light bends, bounces and splits. Watch closely!",
  waves: "Make some waves and some noise!",
  astronomy: "Grab your helmet, we're going to space!",
  "modern-physics": "Tiny particles, big surprises!",
  fluids: "Float, sink and splash with me!",
  nuclear: "The tiny heart of every atom!",
  everyday: "Physics is hiding all around your home!",
});

/** One or two lines from the world's host, introducing its games. */
export function worldGreeting(worldId: string): string {
  return `${worldHost(worldId).name}: ${WORLD_GREETINGS[worldId] ?? "Let's play!"}`;
}

interface FaceLayout {
  readonly leftEye: readonly [number, number];
  readonly rightEye: readonly [number, number];
  readonly eyeSize: number;
  readonly mouth: readonly [number, number];
  readonly eyeWhite: string;
  readonly pupil: string;
  readonly mouthColour: string;
}

function eyes(face: FaceLayout, mood: CastMood): Art {
  const [lx, ly] = face.leftEye;
  const [rx, ry] = face.rightEye;
  const r = face.eyeSize;
  switch (mood) {
    case "happy":
      return [
        { shape: "path", d: `M${lx - r} ${ly + 1} Q${lx} ${ly - r * 1.3} ${lx + r} ${ly + 1}`, stroke: face.pupil, width: 3 },
        { shape: "path", d: `M${rx - r} ${ry + 1} Q${rx} ${ry - r * 1.3} ${rx + r} ${ry + 1}`, stroke: face.pupil, width: 3 },
      ];
    case "surprised":
      return [
        { shape: "circle", cx: lx, cy: ly, r: r * 1.3, fill: face.eyeWhite },
        { shape: "circle", cx: rx, cy: ry, r: r * 1.3, fill: face.eyeWhite },
        { shape: "circle", cx: lx, cy: ly, r: r * 0.45, fill: face.pupil },
        { shape: "circle", cx: rx, cy: ry, r: r * 0.45, fill: face.pupil },
      ];
    case "oops":
      return [
        { shape: "circle", cx: lx, cy: ly, r, fill: face.eyeWhite },
        { shape: "circle", cx: rx, cy: ry, r, fill: face.eyeWhite },
        { shape: "circle", cx: lx - r * 0.4, cy: ly + r * 0.3, r: r * 0.55, fill: face.pupil },
        { shape: "circle", cx: rx - r * 0.4, cy: ry + r * 0.3, r: r * 0.55, fill: face.pupil },
      ];
    case "idle":
      return [
        { shape: "circle", cx: lx, cy: ly, r, fill: face.eyeWhite },
        { shape: "circle", cx: rx, cy: ry, r, fill: face.eyeWhite },
        { shape: "circle", cx: lx + r * 0.2, cy: ly, r: r * 0.6, fill: face.pupil },
        { shape: "circle", cx: rx + r * 0.2, cy: ry, r: r * 0.6, fill: face.pupil },
        { shape: "circle", cx: lx + r * 0.45, cy: ly - r * 0.3, r: r * 0.2, fill: "#ffffff" },
        { shape: "circle", cx: rx + r * 0.45, cy: ry - r * 0.3, r: r * 0.2, fill: "#ffffff" },
      ];
  }
}

function mouth(face: FaceLayout, mood: CastMood): Art {
  const [mx, my] = face.mouth;
  switch (mood) {
    case "happy":
      return [{ shape: "path", d: `M${mx - 9} ${my - 2} Q${mx} ${my + 12} ${mx + 9} ${my - 2} Z`, fill: face.mouthColour }];
    case "surprised":
      return [{ shape: "ellipse", cx: mx, cy: my + 2, rx: 4, ry: 5, fill: face.mouthColour }];
    case "oops":
      return [
        { shape: "path", d: `M${mx - 8} ${my + 2} Q${mx - 4} ${my - 2} ${mx} ${my + 2} T${mx + 8} ${my + 2}`, stroke: face.mouthColour, width: 2.5 },
        { shape: "path", d: "M84 22 C88 30 90 34 86 37 C82 39 79 35 81 31 Z", fill: "#7fd0ff" },
      ];
    case "idle":
      return [{ shape: "path", d: `M${mx - 7} ${my} Q${mx} ${my + 7} ${mx + 7} ${my}`, stroke: face.mouthColour, width: 2.5 }];
  }
}

interface CharacterDesign {
  readonly body: Art;
  readonly face: FaceLayout;
  readonly front?: Art;
}

const DESIGNS: Readonly<Record<CastId, CharacterDesign>> = Object.freeze({
  pip: {
    body: [
      { shape: "path", d: "M50 6 L50 18", stroke: "#4a5578", width: 3 },
      { shape: "circle", cx: 50, cy: 6, r: 5, fill: "#ff6b5a" },
      { shape: "path", d: "M24 84 Q24 70 38 70 L62 70 Q76 70 76 84 L76 100 L24 100 Z", fill: "#8fa3c8" },
      { shape: "circle", cx: 50, cy: 86, r: 6, fill: "#3ed6a5" },
      { shape: "path", d: "M22 30 Q22 18 34 18 L66 18 Q78 18 78 30 L78 58 Q78 70 66 70 L34 70 Q22 70 22 58 Z", fill: "#5ab4ff" },
      { shape: "path", d: "M30 30 Q30 26 34 26 L66 26 Q70 26 70 30 L70 58 Q70 62 66 62 L34 62 Q30 62 30 58 Z", fill: "#1d2440" },
      { shape: "circle", cx: 18, cy: 44, r: 5, fill: "#8fa3c8" },
      { shape: "circle", cx: 82, cy: 44, r: 5, fill: "#8fa3c8" },
    ],
    face: { leftEye: [41, 40], rightEye: [59, 40], eyeSize: 5, mouth: [50, 52], eyeWhite: "#3ed6a5", pupil: "#0b3d2e", mouthColour: "#3ed6a5" },
  },
  nova: {
    body: [
      { shape: "path", d: "M22 40 L18 6 L42 26 Z", fill: "#ff8a2a" },
      { shape: "path", d: "M78 40 L82 6 L58 26 Z", fill: "#ff8a2a" },
      { shape: "path", d: "M24 30 L22 14 L36 26 Z M76 30 L78 14 L64 26 Z", fill: "#ffd9b8" },
      { shape: "path", d: "M28 86 Q50 74 72 86 L76 100 L24 100 Z", fill: "#7b5cff" },
      { shape: "ellipse", cx: 50, cy: 50, rx: 30, ry: 27, fill: "#ff8a2a" },
      { shape: "path", d: "M24 56 Q34 76 50 76 Q66 76 76 56 Q64 62 50 62 Q36 62 24 56 Z", fill: "#fff3e6" },
      { shape: "ellipse", cx: 50, cy: 60, rx: 5, ry: 3.5, fill: "#3b1d0a" },
    ],
    face: { leftEye: [39, 46], rightEye: [61, 46], eyeSize: 5.5, mouth: [50, 66], eyeWhite: "#ffffff", pupil: "#1d2440", mouthColour: "#3b1d0a" },
    front: [{ shape: "circle", cx: 50, cy: 50, r: 42, stroke: "#bfe9ff", width: 3, opacity: 0.8 }],
  },
  bubbles: {
    body: [
      { shape: "path", d: "M22 70 Q14 88 6 92 M34 74 Q30 92 24 98 M50 76 L50 99 M66 74 Q70 92 76 98 M78 70 Q86 88 94 92", stroke: "#b06ad8", width: 9 },
      { shape: "path", d: "M18 52 Q18 14 50 14 Q82 14 82 52 Q82 76 50 78 Q18 76 18 52 Z", fill: "#c77dff" },
      { shape: "ellipse", cx: 36, cy: 28, rx: 8, ry: 5, rotate: -20, fill: "#ffffff", opacity: 0.35 },
      { shape: "path", d: "M24 30 Q50 20 76 30", stroke: "#1d2440", width: 4 },
      { shape: "circle", cx: 38, cy: 28, r: 7, fill: "#bfe9ff", stroke: "#1d2440", width: 2.5 },
      { shape: "circle", cx: 62, cy: 28, r: 7, fill: "#bfe9ff", stroke: "#1d2440", width: 2.5 },
      { shape: "circle", cx: 30, cy: 60, r: 4, fill: "#ff8fb1", opacity: 0.8 },
      { shape: "circle", cx: 70, cy: 60, r: 4, fill: "#ff8fb1", opacity: 0.8 },
    ],
    face: { leftEye: [40, 48], rightEye: [60, 48], eyeSize: 6, mouth: [50, 62], eyeWhite: "#ffffff", pupil: "#1d2440", mouthColour: "#5a1a7a" },
  },
  ember: {
    body: [
      { shape: "path", d: "M30 24 L24 4 L40 18 Z M70 24 L76 4 L60 18 Z", fill: "#ffd23f" },
      { shape: "path", d: "M14 50 L2 34 L12 60 Z M86 50 L98 34 L88 60 Z", fill: "#ff9a6b" },
      { shape: "path", d: "M26 84 Q50 72 74 84 L78 100 L22 100 Z", fill: "#e8452f" },
      { shape: "ellipse", cx: 50, cy: 92, rx: 14, ry: 8, fill: "#ffd23f" },
      { shape: "ellipse", cx: 50, cy: 48, rx: 32, ry: 28, fill: "#e8452f" },
      { shape: "ellipse", cx: 50, cy: 62, rx: 20, ry: 12, fill: "#ff9a6b" },
      { shape: "circle", cx: 43, cy: 60, r: 2, fill: "#6b1408" },
      { shape: "circle", cx: 57, cy: 60, r: 2, fill: "#6b1408" },
    ],
    face: { leftEye: [38, 42], rightEye: [62, 42], eyeSize: 6, mouth: [50, 68], eyeWhite: "#ffffff", pupil: "#1d2440", mouthColour: "#6b1408" },
  },
});

/** A character's art in layers, so pages can animate the eyes (blinking) separately. */
export function characterArt(id: CastId, mood: CastMood): { readonly body: Art; readonly eyes: Art; readonly mouth: Art; readonly front: Art } {
  const design = DESIGNS[id];
  return { body: design.body, eyes: eyes(design.face, mood), mouth: mouth(design.face, mood), front: design.front ?? [] };
}

/** All layers of a character as one picture, for drawing on a canvas. */
export function characterPicture(id: CastId, mood: CastMood): Art {
  const art = characterArt(id, mood);
  return [...art.body, ...art.eyes, ...art.mouth, ...art.front];
}
