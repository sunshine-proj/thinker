import type { CardSpriteId } from "../../../data/games/arcadeCatalog";
import type { Art } from "./shapes";

/**
 * Original vector sprites of the arcade, in the 100 × 100 art box, facing right. Games
 * draw them with `drawArt`; the Games hub uses the same art on its cards.
 */

export function kingfisherArt(options: { readonly wingUp?: boolean; readonly diving?: boolean } = {}): Art {
  const wing = options.diving
    ? "M28 52 Q50 46 70 54 Q50 58 28 52 Z"
    : options.wingUp
      ? "M30 50 Q40 20 64 30 Q56 48 30 50 Z"
      : "M30 50 Q46 38 62 52 Q46 60 30 50 Z";
  return [
    { shape: "path", d: "M22 58 L4 68 L9 53 Z", fill: "#16569a" },
    { shape: "ellipse", cx: 44, cy: 56, rx: 24, ry: 15, fill: "#1e88d6" },
    { shape: "ellipse", cx: 49, cy: 62, rx: 18, ry: 9, fill: "#ff8a2a" },
    { shape: "path", d: wing, fill: "#1565b5" },
    { shape: "path", d: "M36 51 Q46 45 56 51", stroke: "#6fd3ff", width: 2.5 },
    { shape: "circle", cx: 66, cy: 42, r: 15, fill: "#1e88d6" },
    { shape: "ellipse", cx: 66, cy: 49, rx: 8, ry: 5, fill: "#ff8a2a" },
    { shape: "ellipse", cx: 59, cy: 51, rx: 4, ry: 3, fill: "#ffffff" },
    { shape: "path", d: "M78 38 L99 44 L78 48 Z", fill: "#2b2b33" },
    { shape: "circle", cx: 70, cy: 39, r: 4.4, fill: "#ffffff" },
    { shape: "circle", cx: 71, cy: 39, r: 2.5, fill: "#14141c" },
    { shape: "circle", cx: 72, cy: 37.8, r: 0.9, fill: "#ffffff" },
    ...(options.diving ? [] : ([{ shape: "path", d: "M40 70 L38 79 M49 70 L49 79", stroke: "#ff6b3a", width: 3 }] as const)),
  ];
}

export function fishArt(body = "#ffb02e", fin = "#ff7a1a"): Art {
  return [
    { shape: "path", d: "M18 50 L2 34 L6 50 L2 66 Z", fill: fin },
    { shape: "ellipse", cx: 50, cy: 50, rx: 34, ry: 19, fill: body },
    { shape: "path", d: "M40 33 Q52 22 62 33 Z", fill: fin },
    { shape: "path", d: "M44 34 Q40 50 44 66", stroke: "#ffffff", width: 4, opacity: 0.7 },
    { shape: "path", d: "M56 33 Q52 50 56 67", stroke: "#ffffff", width: 3, opacity: 0.5 },
    { shape: "path", d: "M46 60 Q54 70 60 62", fill: fin },
    { shape: "circle", cx: 72, cy: 45, r: 5, fill: "#ffffff" },
    { shape: "circle", cx: 73, cy: 45, r: 2.8, fill: "#14141c" },
    { shape: "path", d: "M80 55 Q84 57 82 60", stroke: "#7a3b00", width: 2 },
  ];
}

export const pumpkinArt = (): Art => [
  { shape: "ellipse", cx: 30, cy: 56, rx: 22, ry: 30, fill: "#e8751a" },
  { shape: "ellipse", cx: 70, cy: 56, rx: 22, ry: 30, fill: "#e8751a" },
  { shape: "ellipse", cx: 50, cy: 56, rx: 24, ry: 32, fill: "#ff8c2a" },
  { shape: "path", d: "M50 26 Q46 40 50 86 M34 30 Q28 56 36 84 M66 30 Q72 56 64 84", stroke: "#c45a0c", width: 2.5 },
  { shape: "path", d: "M48 26 Q46 12 56 6", stroke: "#4a7a2a", width: 6 },
  { shape: "path", d: "M56 16 Q70 8 74 20 Q64 22 56 16 Z", fill: "#5cc461" },
];

export const scarecrowArt = (): Art => [
  { shape: "path", d: "M50 30 L50 98", stroke: "#8b5a2b", width: 6 },
  { shape: "path", d: "M14 46 L86 46", stroke: "#8b5a2b", width: 6 },
  { shape: "path", d: "M30 42 L70 42 L74 76 L26 76 Z", fill: "#3f7fd1" },
  { shape: "path", d: "M38 50 L44 60 M56 52 L62 62", stroke: "#ffd23f", width: 3 },
  { shape: "path", d: "M14 46 L8 56 M14 46 L10 40 M86 46 L92 56 M86 46 L90 40", stroke: "#f2c94c", width: 3 },
  { shape: "circle", cx: 50, cy: 26, r: 13, fill: "#f4d58d" },
  { shape: "path", d: "M30 18 L70 18 L62 4 L38 4 Z", fill: "#7a4a1a" },
  { shape: "path", d: "M24 18 L76 18", stroke: "#7a4a1a", width: 5 },
  { shape: "circle", cx: 45, cy: 25, r: 2, fill: "#1d2440" },
  { shape: "circle", cx: 55, cy: 25, r: 2, fill: "#1d2440" },
  { shape: "path", d: "M44 31 Q50 35 56 31", stroke: "#1d2440", width: 2 },
];

/** A top seen from the side; `rim` sets the rim colour and `wide` its width. */
export function topArt(rim = "#ff6b5a", wide = 1): Art {
  const half = 22 + 18 * wide;
  return [
    { shape: "path", d: "M50 4 L50 30", stroke: "#4a5578", width: 6 },
    { shape: "circle", cx: 50, cy: 6, r: 5, fill: "#ffd23f" },
    { shape: "path", d: `M${50 - half} 46 Q50 26 ${50 + half} 46 Q50 66 ${50 - half} 46 Z`, fill: rim },
    { shape: "path", d: `M${50 - half + 6} 46 Q50 38 ${50 + half - 6} 46`, stroke: "#ffffff", width: 3, opacity: 0.6 },
    { shape: "path", d: "M36 52 L50 94 L64 52 Z", fill: "#c9d1e0" },
    { shape: "path", d: "M44 66 L50 94 L56 66", fill: "#8fa3c8" },
  ];
}

export function crateArt(colour = "#c98a3c", mark = "#7a4a1a"): Art {
  return [
    { shape: "path", d: "M6 10 L94 10 L94 90 L6 90 Z", fill: colour, stroke: mark, width: 5 },
    { shape: "path", d: "M6 10 L94 90 M94 10 L6 90", stroke: mark, width: 5 },
    { shape: "path", d: "M6 50 L94 50", stroke: mark, width: 3, opacity: 0.6 },
  ];
}

export function beanbagArt(colour = "#7b5cff"): Art {
  return [
    { shape: "path", d: "M18 40 Q20 16 50 18 Q80 16 82 40 Q90 74 50 84 Q10 74 18 40 Z", fill: colour },
    { shape: "path", d: "M30 30 Q50 22 70 30", stroke: "#ffffff", width: 3, opacity: 0.6 },
    { shape: "circle", cx: 38, cy: 52, r: 3, fill: "#ffffff", opacity: 0.7 },
    { shape: "circle", cx: 58, cy: 60, r: 3, fill: "#ffffff", opacity: 0.7 },
    { shape: "circle", cx: 50, cy: 44, r: 3, fill: "#ffffff", opacity: 0.7 },
  ];
}

export const basketArt = (): Art => [
  { shape: "path", d: "M8 30 L92 30 L80 92 L20 92 Z", fill: "#c98a3c" },
  { shape: "path", d: "M14 48 L86 48 M17 66 L83 66 M20 82 L80 82", stroke: "#8b5a2b", width: 3 },
  { shape: "path", d: "M30 30 L34 92 M50 30 L50 92 M70 30 L66 92", stroke: "#8b5a2b", width: 3 },
  { shape: "ellipse", cx: 50, cy: 30, rx: 44, ry: 7, fill: "#7a4a1a" },
];

export const pulleyArt = (): Art => [
  { shape: "path", d: "M50 2 L50 22", stroke: "#4a5578", width: 6 },
  { shape: "circle", cx: 50, cy: 46, r: 26, fill: "#ffb347", stroke: "#b06a00", width: 4 },
  { shape: "circle", cx: 50, cy: 46, r: 6, fill: "#1d2440" },
  { shape: "path", d: "M24 46 L24 98 M76 46 L76 80", stroke: "#8b5a2b", width: 4 },
  { shape: "path", d: "M60 80 L92 80 L92 98 L60 98 Z", fill: "#c98a3c", stroke: "#7a4a1a", width: 3 },
];

function gearPath(): string {
  const teeth = 8;
  const points: string[] = [];
  for (let i = 0; i < teeth * 4; i += 1) {
    const angle = (i / (teeth * 4)) * 2 * Math.PI;
    const radius = i % 4 === 0 || i % 4 === 1 ? 44 : 34;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(1)} ${(50 + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return `M${points.join(" L")} Z`;
}

const GEAR_PATH = gearPath();

export const CARD_SPRITES: Readonly<Record<CardSpriteId, Art>> = Object.freeze({
  popcorn: [
    { shape: "path", d: "M22 46 L78 46 L70 94 L30 94 Z", fill: "#ff6b5a" },
    { shape: "path", d: "M36 46 L38 94 M50 46 L50 94 M64 46 L62 94", stroke: "#ffffff", width: 5 },
    { shape: "circle", cx: 32, cy: 40, r: 13, fill: "#fff6d8" },
    { shape: "circle", cx: 50, cy: 30, r: 15, fill: "#fff6d8" },
    { shape: "circle", cx: 68, cy: 40, r: 13, fill: "#fff6d8" },
    { shape: "circle", cx: 42, cy: 18, r: 9, fill: "#ffe08a" },
    { shape: "circle", cx: 62, cy: 20, r: 8, fill: "#fff6d8" },
  ],
  palace: [
    { shape: "path", d: "M14 90 L14 50 L26 34 L38 50 L38 90 Z", fill: "#bfe9ff" },
    { shape: "path", d: "M62 90 L62 50 L74 34 L86 50 L86 90 Z", fill: "#bfe9ff" },
    { shape: "path", d: "M34 90 L34 36 L50 12 L66 36 L66 90 Z", fill: "#e9f6ff", stroke: "#7fd0ff", width: 3 },
    { shape: "path", d: "M44 90 L44 72 Q50 64 56 72 L56 90 Z", fill: "#5ab4ff" },
    { shape: "circle", cx: 86, cy: 16, r: 10, fill: "#ffd23f" },
    { shape: "path", d: "M4 94 L96 94", stroke: "#7fd0ff", width: 6 },
  ],
  molecules: [
    { shape: "path", d: "M8 92 L8 20 M92 92 L92 20 M8 92 L92 92", stroke: "#e9f3ff", width: 5 },
    { shape: "path", d: "M10 26 L90 26", stroke: "#8fa3c8", width: 8 },
    { shape: "circle", cx: 28, cy: 74, r: 11, fill: "#ff9f43" },
    { shape: "circle", cx: 56, cy: 58, r: 11, fill: "#5ab4ff" },
    { shape: "circle", cx: 74, cy: 80, r: 11, fill: "#ff9f43" },
    { shape: "circle", cx: 38, cy: 44, r: 11, fill: "#5ab4ff" },
    { shape: "circle", cx: 25, cy: 72, r: 2.5, fill: "#1d2440" },
    { shape: "circle", cx: 31, cy: 72, r: 2.5, fill: "#1d2440" },
    { shape: "circle", cx: 53, cy: 56, r: 2.5, fill: "#1d2440" },
    { shape: "circle", cx: 59, cy: 56, r: 2.5, fill: "#1d2440" },
    { shape: "path", d: "M30 10 L70 10 L70 22 L30 22 Z", fill: "#ffc2d4" },
  ],
  maglev: [
    { shape: "path", d: "M4 70 L96 70", stroke: "#4a5578", width: 8 },
    { shape: "path", d: "M8 62 L70 62 Q92 60 92 46 Q80 26 20 26 Q6 28 8 62 Z", fill: "#e9f3ff" },
    { shape: "path", d: "M16 36 L70 36 L74 46 L16 46 Z", fill: "#3f7fd1" },
    { shape: "path", d: "M20 80 L32 80 M46 80 L58 80 M72 80 L84 80", stroke: "#e2463b", width: 6 },
    { shape: "path", d: "M2 50 L-6 50 M0 40 L-10 40", stroke: "#ffffff", width: 3, opacity: 0.7 },
  ],
  dynamo: [
    { shape: "circle", cx: 50, cy: 42, r: 26, fill: "#ffd23f" },
    { shape: "circle", cx: 50, cy: 42, r: 36, fill: "#ffd23f", opacity: 0.25 },
    { shape: "path", d: "M40 66 L60 66 L58 80 L42 80 Z", fill: "#8fa3c8" },
    { shape: "path", d: "M44 50 L50 36 L56 50", stroke: "#b07a00", width: 3 },
    { shape: "path", d: "M42 86 L58 86 M45 92 L55 92", stroke: "#4a5578", width: 4 },
  ],
  soccer: [
    { shape: "circle", cx: 50, cy: 50, r: 34, fill: "#ffffff", stroke: "#1d2440", width: 3 },
    { shape: "path", d: "M50 32 L62 41 L58 56 L42 56 L38 41 Z", fill: "#1d2440" },
    { shape: "path", d: "M78 18 L72 30 L80 30 L74 42", stroke: "#ffd23f", width: 4 },
    { shape: "circle", cx: 16, cy: 78, r: 11, fill: "#e2463b" },
    { shape: "path", d: "M11 78 L21 78 M16 73 L16 83", stroke: "#ffffff", width: 3 },
  ],
  aurora: [
    { shape: "path", d: "M10 90 Q20 40 14 10 L26 10 Q34 40 24 90 Z", fill: "#3ed6a5", opacity: 0.7 },
    { shape: "path", d: "M36 90 Q48 46 40 6 L54 6 Q62 46 52 90 Z", fill: "#7b5cff", opacity: 0.6 },
    { shape: "path", d: "M64 90 Q74 40 68 14 L80 14 Q88 40 78 90 Z", fill: "#3ed6a5", opacity: 0.7 },
    { shape: "path", d: "M0 92 Q50 80 100 92 L100 100 L0 100 Z", fill: "#1f3a6a" },
  ],
  pumpkin: pumpkinArt(),
  top: topArt("#ff6b5a", 1),
  crate: crateArt(),
  beanbag: beanbagArt(),
  pulley: pulleyArt(),
  kingfisher: kingfisherArt({ wingUp: true }),
  fish: fishArt(),
  ball: [
    { shape: "circle", cx: 50, cy: 50, r: 40, fill: "#ff6b5a" },
    { shape: "path", d: "M14 42 Q50 60 86 42 M50 10 Q34 50 50 90", stroke: "#ffffff", width: 4 },
    { shape: "ellipse", cx: 36, cy: 30, rx: 10, ry: 6, rotate: -30, fill: "#ffffff", opacity: 0.45 },
  ],
  bolt: [
    { shape: "path", d: "M58 4 L20 56 L46 56 L38 96 L80 40 L54 40 Z", fill: "#ffd23f", stroke: "#b07a00", width: 3 },
  ],
  flame: [
    { shape: "path", d: "M50 6 C70 30 84 46 80 66 C76 86 60 94 50 94 C36 94 20 84 20 64 C20 48 34 40 36 24 C44 34 46 42 50 46 C54 34 54 20 50 6 Z", fill: "#ff7a1a" },
    { shape: "path", d: "M50 44 C60 56 66 64 64 76 C62 86 56 90 50 90 C42 90 36 84 36 74 C36 64 44 60 50 44 Z", fill: "#ffd23f" },
  ],
  prism: [
    { shape: "path", d: "M4 54 L38 52", stroke: "#ffffff", width: 4 },
    { shape: "path", d: "M50 14 L86 82 L14 82 Z", fill: "#bfe9ff", stroke: "#ffffff", width: 3, opacity: 0.9 },
    { shape: "path", d: "M62 52 L98 40", stroke: "#ff4d4d", width: 4 },
    { shape: "path", d: "M63 55 L98 52", stroke: "#ffd23f", width: 4 },
    { shape: "path", d: "M64 58 L98 64", stroke: "#3ed6a5", width: 4 },
    { shape: "path", d: "M65 61 L98 76", stroke: "#7b5cff", width: 4 },
  ],
  wave: [
    { shape: "path", d: "M4 40 Q17 20 30 40 T56 40 T82 40 T108 40", stroke: "#bfe9ff", width: 7 },
    { shape: "path", d: "M4 64 Q17 44 30 64 T56 64 T82 64 T108 64", stroke: "#ffb347", width: 7 },
  ],
  planet: [
    { shape: "circle", cx: 50, cy: 50, r: 28, fill: "#ff8fb1" },
    { shape: "path", d: "M28 40 Q50 48 72 38 M24 56 Q50 64 76 54", stroke: "#ffc2d4", width: 4 },
    { shape: "ellipse", cx: 50, cy: 52, rx: 46, ry: 12, rotate: -14, stroke: "#ffe08a", width: 5 },
  ],
  atom: [
    { shape: "ellipse", cx: 50, cy: 50, rx: 44, ry: 15, stroke: "#5ab4ff", width: 4 },
    { shape: "ellipse", cx: 50, cy: 50, rx: 44, ry: 15, rotate: 60, stroke: "#3ed6a5", width: 4 },
    { shape: "ellipse", cx: 50, cy: 50, rx: 44, ry: 15, rotate: -60, stroke: "#ff8fb1", width: 4 },
    { shape: "circle", cx: 50, cy: 50, r: 9, fill: "#ffd23f" },
  ],
  drop: [
    { shape: "path", d: "M50 6 C64 30 82 46 82 64 C82 82 68 94 50 94 C32 94 18 82 18 64 C18 46 36 30 50 6 Z", fill: "#5ab4ff" },
    { shape: "ellipse", cx: 38, cy: 62, rx: 7, ry: 12, rotate: 20, fill: "#ffffff", opacity: 0.5 },
  ],
  nucleus: [
    { shape: "circle", cx: 40, cy: 40, r: 16, fill: "#ff6b5a" },
    { shape: "circle", cx: 62, cy: 42, r: 16, fill: "#c9d1e0" },
    { shape: "circle", cx: 50, cy: 62, r: 16, fill: "#ff6b5a" },
    { shape: "circle", cx: 30, cy: 60, r: 14, fill: "#c9d1e0" },
    { shape: "circle", cx: 70, cy: 64, r: 14, fill: "#ff6b5a" },
  ],
  gear: [
    { shape: "path", d: GEAR_PATH, fill: "#ffb347", stroke: "#b06a00", width: 2 },
    { shape: "circle", cx: 50, cy: 50, r: 13, fill: "#fff6e0" },
  ],
  spotlight: [
    { shape: "path", d: "M30 22 L18 92 L82 92 L70 22 Z", fill: "#ffe08a", opacity: 0.35 },
    { shape: "circle", cx: 38, cy: 70, r: 18, fill: "#ff4d4d", opacity: 0.8 },
    { shape: "circle", cx: 62, cy: 70, r: 18, fill: "#3ed65a", opacity: 0.8 },
    { shape: "circle", cx: 50, cy: 52, r: 18, fill: "#4d7bff", opacity: 0.8 },
    { shape: "path", d: "M34 8 L66 8 L70 26 L30 26 Z", fill: "#3a3f5c" },
  ],
  telescope: [
    { shape: "path", d: "M14 62 L76 26 L84 40 L22 76 Z", fill: "#5ab4ff", stroke: "#1d2440", width: 3 },
    { shape: "ellipse", cx: 80, cy: 33, rx: 6, ry: 10, rotate: -30, fill: "#bfe9ff" },
    { shape: "path", d: "M44 58 L32 94 M44 58 L58 94", stroke: "#8fa3c8", width: 4 },
    { shape: "circle", cx: 88, cy: 10, r: 5, fill: "#ffe08a" },
    { shape: "circle", cx: 64, cy: 8, r: 3, fill: "#ffe08a" },
  ],
  kaleidoscope: [
    { shape: "path", d: "M50 50 L50 8 L86 29 Z", fill: "#ff6b5a" },
    { shape: "path", d: "M50 50 L86 29 L86 71 Z", fill: "#ffd23f" },
    { shape: "path", d: "M50 50 L86 71 L50 92 Z", fill: "#3ed6a5" },
    { shape: "path", d: "M50 50 L50 92 L14 71 Z", fill: "#5ab4ff" },
    { shape: "path", d: "M50 50 L14 71 L14 29 Z", fill: "#7b5cff" },
    { shape: "path", d: "M50 50 L14 29 L50 8 Z", fill: "#ff8fb1" },
    { shape: "circle", cx: 50, cy: 50, r: 9, fill: "#ffffff" },
  ],
  wineglass: [
    { shape: "path", d: "M30 12 L70 12 Q72 50 50 58 Q28 50 30 12 Z", fill: "#bfe9ff", stroke: "#7fd0ff", width: 3, opacity: 0.9 },
    { shape: "path", d: "M50 58 L50 84 M34 88 L66 88", stroke: "#7fd0ff", width: 4 },
    { shape: "path", d: "M78 20 Q88 30 78 40 M84 12 Q100 30 84 48", stroke: "#ffd23f", width: 3 },
    { shape: "path", d: "M40 26 L46 34 L42 40", stroke: "#ffffff", width: 2 },
  ],
  monster: [
    { shape: "ellipse", cx: 50, cy: 56, rx: 34, ry: 36, fill: "#7b5cff" },
    { shape: "path", d: "M30 26 L24 6 L42 22 Z M70 26 L76 6 L58 22 Z", fill: "#7b5cff" },
    { shape: "circle", cx: 38, cy: 46, r: 8, fill: "#ffffff" },
    { shape: "circle", cx: 62, cy: 46, r: 8, fill: "#ffffff" },
    { shape: "circle", cx: 39, cy: 47, r: 3.5, fill: "#1d2440" },
    { shape: "circle", cx: 63, cy: 47, r: 3.5, fill: "#1d2440" },
    { shape: "ellipse", cx: 50, cy: 72, rx: 14, ry: 9, fill: "#1d2440" },
  ],
  whale: [
    { shape: "ellipse", cx: 46, cy: 56, rx: 38, ry: 22, fill: "#3f7fd1" },
    { shape: "path", d: "M10 56 L-2 40 L4 58 L-2 74 Z", fill: "#3f7fd1" },
    { shape: "ellipse", cx: 52, cy: 66, rx: 26, ry: 8, fill: "#bfe9ff" },
    { shape: "circle", cx: 68, cy: 50, r: 3.5, fill: "#1d2440" },
    { shape: "path", d: "M86 30 Q94 40 86 50 M92 22 Q104 40 92 58", stroke: "#ffffff", width: 3 },
  ],
  pendulums: [
    { shape: "path", d: "M8 10 L92 10", stroke: "#8fa3c8", width: 5 },
    { shape: "path", d: "M18 10 L18 80 M34 10 L38 70 M50 10 L56 60 M66 10 L74 52 M82 10 L90 44", stroke: "#e9f3ff", width: 2 },
    { shape: "circle", cx: 18, cy: 82, r: 7, fill: "#ff6b5a" },
    { shape: "circle", cx: 38, cy: 72, r: 7, fill: "#ffd23f" },
    { shape: "circle", cx: 56, cy: 62, r: 7, fill: "#3ed6a5" },
    { shape: "circle", cx: 74, cy: 54, r: 7, fill: "#5ab4ff" },
    { shape: "circle", cx: 90, cy: 46, r: 7, fill: "#7b5cff" },
  ],
  satellite: [
    { shape: "circle", cx: 30, cy: 70, r: 24, fill: "#3f7fd1" },
    { shape: "path", d: "M16 62 Q26 56 34 64 Q30 74 18 74 Z", fill: "#5cc461" },
    { shape: "ellipse", cx: 30, cy: 70, rx: 46, ry: 30, rotate: -20, stroke: "#ffe08a", width: 2.5, opacity: 0.8 },
    { shape: "path", d: "M50 14 L66 14 L66 30 L50 30 Z", fill: "#3f7fd1" },
    { shape: "path", d: "M86 14 L100 14 L100 30 L86 30 Z", fill: "#3f7fd1" },
    { shape: "circle", cx: 76, cy: 22, r: 10, fill: "#ffd23f" },
    { shape: "path", d: "M66 22 L86 22", stroke: "#e9f3ff", width: 3 },
  ],
  eclipse: [
    { shape: "circle", cx: 50, cy: 50, r: 44, fill: "#e9f3ff", opacity: 0.35 },
    { shape: "circle", cx: 50, cy: 50, r: 34, fill: "#ffd23f" },
    { shape: "circle", cx: 50, cy: 50, r: 32, fill: "#1d2440" },
    { shape: "path", d: "M12 88 L30 80 L22 94 Z", fill: "#ff6b5a" },
  ],
  supernova: [
    { shape: "path", d: "M50 4 L58 38 L94 30 L64 52 L86 84 L52 66 L30 96 L36 60 L4 50 L38 40 Z", fill: "#ffd23f" },
    { shape: "circle", cx: 50, cy: 50, r: 16, fill: "#ffffff" },
    { shape: "circle", cx: 14, cy: 16, r: 6, fill: "#9fc3ff" },
    { shape: "circle", cx: 86, cy: 12, r: 4, fill: "#ff6b4a" },
  ],
  blackhole: [
    { shape: "circle", cx: 50, cy: 50, r: 40, fill: "#ff8fb1", opacity: 0.35 },
    { shape: "ellipse", cx: 50, cy: 50, rx: 46, ry: 12, rotate: -15, stroke: "#ff9a1f", width: 6 },
    { shape: "circle", cx: 50, cy: 50, r: 22, fill: "#000000" },
    { shape: "path", d: "M8 40 Q30 46 46 30", stroke: "#ffe08a", width: 2.5, opacity: 0.8 },
  ],
  ghost: [
    { shape: "path", d: "M24 86 L24 42 Q24 14 50 14 Q76 14 76 42 L76 86 L67 78 L58 86 L50 78 L42 86 L33 78 Z", fill: "#f4f1ff" },
    { shape: "circle", cx: 41, cy: 42, r: 5, fill: "#1d2440" },
    { shape: "circle", cx: 59, cy: 42, r: 5, fill: "#1d2440" },
    { shape: "ellipse", cx: 50, cy: 58, rx: 6, ry: 7, fill: "#1d2440" },
    { shape: "path", d: "M2 30 L22 50 M2 70 L22 50", stroke: "#7fd0ff", width: 4, opacity: 0.8 },
    { shape: "path", d: "M78 50 L98 30 M78 50 L98 70", stroke: "#b9a7ff", width: 4, opacity: 0.8 },
  ],
  slits: [
    { shape: "path", d: "M30 4 L30 36 M30 46 L30 54 M30 64 L30 96", stroke: "#c9d1e0", width: 8 },
    { shape: "path", d: "M86 10 L86 90", stroke: "#3a3f5c", width: 12 },
    { shape: "circle", cx: 86, cy: 50, r: 3, fill: "#ffd23f" },
    { shape: "circle", cx: 84, cy: 34, r: 3, fill: "#ffd23f" },
    { shape: "circle", cx: 88, cy: 66, r: 3, fill: "#ffd23f" },
    { shape: "circle", cx: 85, cy: 18, r: 2.5, fill: "#ffd23f" },
    { shape: "circle", cx: 87, cy: 82, r: 2.5, fill: "#ffd23f" },
    { shape: "path", d: "M36 40 Q60 30 80 34 M36 60 Q60 70 80 66", stroke: "#ffd23f", width: 2, opacity: 0.6 },
  ],
  quarks: [
    { shape: "circle", cx: 50, cy: 50, r: 42, fill: "#3a1f6e", opacity: 0.8 },
    { shape: "circle", cx: 36, cy: 38, r: 14, fill: "#ff6b5a" },
    { shape: "circle", cx: 64, cy: 38, r: 14, fill: "#ff6b5a" },
    { shape: "circle", cx: 50, cy: 64, r: 14, fill: "#5ab4ff" },
    { shape: "path", d: "M36 38 L64 38 L50 64 Z", stroke: "#ffd23f", width: 2.5 },
  ],
  rocket: [
    { shape: "path", d: "M50 6 L64 26 L64 70 L36 70 L36 26 Z", fill: "#e9f6ff", stroke: "#3f7fd1", width: 3 },
    { shape: "path", d: "M37 48 L63 48 L63 70 L37 70 Z", fill: "#5ab4ff" },
    { shape: "path", d: "M50 6 L64 26 L36 26 Z", fill: "#ff6b5a" },
    { shape: "path", d: "M36 58 L22 76 L36 70 Z M64 58 L78 76 L64 70 Z", fill: "#ff6b5a" },
    { shape: "path", d: "M44 74 Q40 88 30 96 M50 74 L50 98 M56 74 Q60 88 70 96", stroke: "#bfe9ff", width: 4 },
  ],
  fountain: [
    { shape: "path", d: "M50 86 L50 24", stroke: "#5ab4ff", width: 8 },
    { shape: "path", d: "M50 24 Q34 18 26 44 M50 24 Q66 18 74 44", stroke: "#bfe9ff", width: 5 },
    { shape: "circle", cx: 50, cy: 18, r: 8, fill: "#bfe9ff" },
    { shape: "path", d: "M38 14 Q38 4 50 4 Q62 4 62 14 Z", fill: "#ffd23f" },
    { shape: "path", d: "M14 86 L86 86 L80 96 L20 96 Z", fill: "#8fa3c8" },
  ],
  kite: [
    { shape: "path", d: "M60 6 L84 36 L58 70 L34 34 Z", fill: "#ff6b5a", stroke: "#1d2440", width: 2.5 },
    { shape: "path", d: "M60 6 L58 70 L34 34 Z", fill: "#ffd23f" },
    { shape: "path", d: "M58 70 Q50 80 58 86 Q66 92 58 98", stroke: "#7b5cff", width: 3.5 },
    { shape: "path", d: "M46 52 L8 96", stroke: "#1d2440", width: 1.5 },
    { shape: "path", d: "M6 20 L26 20 M2 30 L18 30", stroke: "#ffffff", width: 3, opacity: 0.8 },
  ],
  potion: [
    { shape: "path", d: "M40 8 L60 8 L60 34 Q82 46 80 70 Q78 94 50 94 Q22 94 20 70 Q18 46 40 34 Z", fill: "#e9f3ff", stroke: "#b9a7ff", width: 3, opacity: 0.9 },
    { shape: "path", d: "M22 62 Q50 54 78 62 Q78 92 50 92 Q22 92 22 62 Z", fill: "#7fd67a" },
    { shape: "circle", cx: 50, cy: 80, r: 7, fill: "#ff4d6d", stroke: "#1d2440", width: 1.5 },
    { shape: "circle", cx: 36, cy: 70, r: 3, stroke: "#ffffff", width: 1.5 },
    { shape: "circle", cx: 62, cy: 50, r: 2.5, stroke: "#ffffff", width: 1.5 },
    { shape: "path", d: "M38 8 L62 8", stroke: "#8b5a2b", width: 6 },
  ],
  pinball: [
    { shape: "path", d: "M10 10 L90 10 L90 90 L10 90 Z", fill: "#1f6fbf", stroke: "#c9d1e0", width: 4 },
    { shape: "circle", cx: 32, cy: 34, r: 11, fill: "#3ed65a" },
    { shape: "circle", cx: 68, cy: 34, r: 11, fill: "#3ed65a" },
    { shape: "circle", cx: 50, cy: 58, r: 11, fill: "#3ed65a" },
    { shape: "path", d: "M24 82 L44 74 M76 82 L56 74", stroke: "#ffd23f", width: 6 },
    { shape: "circle", cx: 50, cy: 22, r: 4, fill: "#ffffff" },
    { shape: "circle", cx: 20, cy: 56, r: 4, fill: "#ffffff" },
    { shape: "circle", cx: 80, cy: 60, r: 4, fill: "#ffffff" },
  ],
  shield: [
    { shape: "path", d: "M6 50 L28 50", stroke: "#ff6b5a", width: 5 },
    { shape: "path", d: "M6 30 Q14 24 22 30 T38 30 T54 30", stroke: "#b9ff5a", width: 4 },
    { shape: "path", d: "M30 44 L36 44 L36 58 L30 58 Z", fill: "#fff6d8", stroke: "#1d2440", width: 1.5 },
    { shape: "path", d: "M56 16 L72 16 L72 84 L56 84 Z", fill: "#5b6278", stroke: "#1d2440", width: 2 },
    { shape: "path", d: "M80 70 L80 92 L94 92 L94 70 Z", fill: "#c96a3c" },
    { shape: "ellipse", cx: 82, cy: 64, rx: 7, ry: 4, rotate: -30, fill: "#3ed65a" },
    { shape: "ellipse", cx: 92, cy: 64, rx: 7, ry: 4, rotate: 30, fill: "#3ed65a" },
  ],
  scale: [
    { shape: "path", d: "M50 20 L50 90 M34 92 L66 92", stroke: "#c98a3c", width: 5 },
    { shape: "path", d: "M14 30 L86 22", stroke: "#ffd23f", width: 5 },
    { shape: "path", d: "M2 56 Q14 66 26 56 Z M74 48 Q86 58 98 48 Z", fill: "#ffd23f" },
    { shape: "circle", cx: 10, cy: 50, r: 5, fill: "#ff8fb1" },
    { shape: "circle", cx: 19, cy: 50, r: 5, fill: "#ff4d6d" },
    { shape: "circle", cx: 86, cy: 42, r: 6, fill: "#ffb02e" },
    { shape: "path", d: "M86 6 L88 14 L96 14 L90 18 L92 26 L86 21 L80 26 L82 18 L76 14 L84 14 Z", fill: "#ffd23f" },
  ],
  golf: [
    { shape: "ellipse", cx: 50, cy: 70, rx: 46, ry: 22, fill: "#4fb35f" },
    { shape: "ellipse", cx: 70, cy: 70, rx: 7, ry: 4, fill: "#1d2440" },
    { shape: "path", d: "M70 70 L70 18", stroke: "#ffffff", width: 3 },
    { shape: "path", d: "M70 18 L92 25 L70 32 Z", fill: "#ff4d4d" },
    { shape: "circle", cx: 30, cy: 64, r: 7, fill: "#ffffff", stroke: "#1d2440", width: 1.5 },
    { shape: "path", d: "M14 76 Q22 60 30 64", stroke: "#ffd23f", width: 2.5, opacity: 0.8 },
  ],
  egg: [
    { shape: "path", d: "M6 70 L94 70 L94 50 Q90 34 70 32 L30 32 Q12 34 6 50 Z", fill: "#3f7fd1" },
    { shape: "ellipse", cx: 42, cy: 28, rx: 11, ry: 15, fill: "#fff6d8", stroke: "#1d2440", width: 2 },
    { shape: "path", d: "M30 18 L54 40", stroke: "#ff6b5a", width: 4 },
    { shape: "circle", cx: 24, cy: 74, r: 10, fill: "#1d2440" },
    { shape: "circle", cx: 76, cy: 74, r: 10, fill: "#1d2440" },
    { shape: "path", d: "M94 40 L94 70 M88 44 L94 50 L88 58", stroke: "#ffd23f", width: 3 },
  ],
  robot: [
    { shape: "path", d: "M24 40 L76 40 L76 82 L24 82 Z", fill: "#8fa3c8", stroke: "#1d2440", width: 2 },
    { shape: "circle", cx: 38, cy: 56, r: 7, fill: "#3ed6a5" },
    { shape: "circle", cx: 62, cy: 56, r: 7, fill: "#3ed6a5" },
    { shape: "path", d: "M50 40 L50 24", stroke: "#1d2440", width: 3 },
    { shape: "circle", cx: 50, cy: 20, r: 5, fill: "#ff6b5a" },
    { shape: "path", d: "M80 50 Q90 60 80 70 M86 44 Q100 60 86 76", stroke: "#bfe9ff", width: 3 },
  ],
  bridge: [
    { shape: "path", d: "M2 30 L18 30 L18 96 L2 96 Z M82 30 L98 30 L98 96 L82 96 Z", fill: "#8b5a2b" },
    { shape: "path", d: "M18 62 L82 62 M18 62 L34 44 L50 62 L66 44 L82 62 M34 44 L66 44", stroke: "#c98a3c", width: 4 },
    { shape: "ellipse", cx: 50, cy: 54, rx: 7, ry: 6, fill: "#c96a3c" },
    { shape: "circle", cx: 10, cy: 16, r: 14, fill: "#2f7a3a" },
    { shape: "circle", cx: 90, cy: 16, r: 14, fill: "#2f7a3a" },
  ],
});
