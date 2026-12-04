import type { AssetFile } from "../../game-engine/play3d/assets";

/**
 * What the offline features need to know about each 3D game, without loading its code. Code is precached with the
 * app; the files listed here are cached when the game is first opened, or all at once from the Games hub. Flagship
 * games (PRD §5.7) must have their files precached too (`npm run verify:pwa`).
 */
export interface Game3DInfo {
  readonly flagship: boolean;
  readonly assets: readonly AssetFile[];
}

export const GAMES_3D: Readonly<Record<string, Game3DInfo>> = Object.freeze({
  // All of these games' art is generated in code, so they have no files.
  "mini-golf": { flagship: true, assets: [] },
  snooker: { flagship: true, assets: [] },
  "tank-duel": { flagship: true, assets: [] },
  "rocket-builder": { flagship: true, assets: [] },
  "magnetic-pull": { flagship: true, assets: [] },
  "space-duel": { flagship: true, assets: [] },
  "pumpkin-launcher": { flagship: false, assets: [] },
  "spinning-top-arena": { flagship: false, assets: [] },
  "sky-crane-stacker": { flagship: false, assets: [] },
  "sling-toss": { flagship: false, assets: [] },
  "pulley-pals": { flagship: false, assets: [] },
  "dynamo-disco": { flagship: false, assets: [] },
  "mass-magic-market": { flagship: false, assets: [] },
  "chain-reaction-pinball": { flagship: false, assets: [] },
  "pendulum-wave-show": { flagship: false, assets: [] },
  "aurora-guardians": { flagship: false, assets: [] },
});
