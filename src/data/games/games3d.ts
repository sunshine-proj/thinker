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
  "treehouse-bridges": { flagship: false, assets: [] },
  "space-hockey": { flagship: false, assets: [] },
  "domino-rally": { flagship: false, assets: [] },
  "roller-coaster": { flagship: false, assets: [] },
  "rolling-race": { flagship: false, assets: [] },
  "bike-downhill": { flagship: false, assets: [] },
  "spark-soccer": { flagship: false, assets: [] },
  "light-up-the-city": { flagship: false, assets: [] },
  "balloon-static-party": { flagship: false, assets: [] },
  "electric-detective": { flagship: false, assets: [] },
  "circuit-builder": { flagship: false, assets: [] },
  "popcorn-party": { flagship: false, assets: [] },
  "ice-palace-keeper": { flagship: false, assets: [] },
  "molecule-mosh-pit": { flagship: false, assets: [] },
  "ice-cream-rescue": { flagship: false, assets: [] },
  "hot-air-balloon-race": { flagship: false, assets: [] },
  "penguin-igloo": { flagship: false, assets: [] },
  "material-detective": { flagship: false, assets: [] },
  "kingfisher-dive": { flagship: false, assets: [] },
  "stage-light-show": { flagship: false, assets: [] },
  "star-spotter": { flagship: false, assets: [] },
  "kaleidoscope-studio": { flagship: false, assets: [] },
  "laser-heist": { flagship: false, assets: [] },
  "rainbow-painter": { flagship: false, assets: [] },
  "shadow-puppets": { flagship: false, assets: [] },
  "opera-glass-smash": { flagship: false, assets: [] },
  "monster-hush": { flagship: false, assets: [] },
  "whale-post": { flagship: false, assets: [] },
  "satellite-juggler": { flagship: false, assets: [] },
  "eclipse-chaser": { flagship: false, assets: [] },
  "star-garden": { flagship: false, assets: [] },
  "black-hole-courier": { flagship: false, assets: [] },
  "planet-bakery": { flagship: false, assets: [] },
  "solar-system-builder": { flagship: false, assets: [] },
  "ghost-hide-and-seek": { flagship: false, assets: [] },
  "double-slit-paintball": { flagship: false, assets: [] },
  "particle-zoo": { flagship: false, assets: [] },
  "atom-builder": { flagship: false, assets: [] },
  "atom-disco": { flagship: false, assets: [] },
  "ghost-particle-maze": { flagship: false, assets: [] },
  "solar-power-plant": { flagship: false, assets: [] },
  "bottle-band": { flagship: false, assets: [] },
  "bat-night-hunt": { flagship: false, assets: [] },
  "surf-the-wave": { flagship: false, assets: [] },
  "doppler-chase": { flagship: false, assets: [] },
  "sling-toss": { flagship: false, assets: [] },
  "pulley-pals": { flagship: false, assets: [] },
  "dynamo-disco": { flagship: false, assets: [] },
  "mass-magic-market": { flagship: false, assets: [] },
  "chain-reaction-pinball": { flagship: false, assets: [] },
  "pendulum-wave-show": { flagship: false, assets: [] },
  "aurora-guardians": { flagship: false, assets: [] },
});
