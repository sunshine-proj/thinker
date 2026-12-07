import type { ArcadeThemeId, CardSpriteId } from "../../data/games/arcadeCatalog";
import type { StickerDefinition } from "../../game-engine/progression/arcadeProgress";

/**
 * Sticker pages of arcade games that were merged into a 3D game (PRD §5.8). Stickers already earned stay earned:
 * they are computed from the old level results, which are kept. A page shows only to players who played that game.
 */
export interface RetiredStickerPage {
  readonly id: string;
  readonly title: string;
  readonly levelCount: number;
  readonly theme: ArcadeThemeId;
  readonly sprite: CardSpriteId;
  readonly stickers: readonly StickerDefinition[];
}

const generic: readonly StickerDefinition[] = [
  { id: "first-win", title: "First Win", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
  { id: "halfway", title: "Halfway There", hint: "Win 5 levels", rule: { kind: "levels-won", count: 5 } },
  { id: "all-clear", title: "All Clear", hint: "Win every level", rule: { kind: "all-levels" } },
  { id: "star-collector", title: "Star Collector", hint: "Get all 30 stars", rule: { kind: "all-stars" } },
];

const page = (id: string, title: string, theme: ArcadeThemeId, sprite: CardSpriteId, levelCount = 10, stickers = generic): RetiredStickerPage => ({ id, title, theme, sprite, levelCount, stickers });

export const RETIRED_STICKER_PAGES: readonly RetiredStickerPage[] = [
  page("basketball-challenge-arcade", "Basketball Challenge", "day", "ball"),
  page("moon-landing-arcade", "Moon Landing", "space", "rocket"),
  page("atom-builder-arcade", "Atom Builder", "space", "atom"),
  page("rocket-delivery", "Rocket Delivery", "space", "rocket"),
  page("water-rocket-club", "Water Rocket Club", "day", "rocket", 10, [
    { id: "lift-off", title: "Lift-off", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
    { id: "rocket-scientist", title: "Rocket Scientist", hint: "Win 5 levels", rule: { kind: "levels-won", count: 5 } },
    { id: "club-champion", title: "Club Champion", hint: "Win every level", rule: { kind: "all-levels" } },
    { id: "one-shot", title: "One Shot Wonder", hint: "Get all 30 stars", rule: { kind: "all-stars" } },
  ]),
  page("magnetic-maze-arcade", "Magnetic Maze", "night", "bolt"),
  page("maglev-dash", "Maglev Dash", "night", "maglev", 8, [
    { id: "first-stop", title: "First Stop", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
    { id: "train-driver", title: "Train Driver", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
    { id: "maglev-master", title: "Maglev Master", hint: "Win every level", rule: { kind: "all-levels" } },
    { id: "smooth-stops", title: "Smooth Stops", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
  ]),
  page("magnet-fishing", "Magnet Fishing", "night", "fish"),
  page("projectile-master-arcade", "Projectile Master", "day", "ball"),
  page("temperature-control-arcade", "Temperature Control", "day", "flame"),
  page("laser-maze-arcade", "Laser Maze", "night", "prism"),
  page("resonance-swing-arcade", "Resonance Swing", "underwater", "pendulums"),
  page("ship-designer-arcade", "Ship Designer", "underwater", "drop"),
  page("reactor-operator-arcade", "Reactor Operator", "night", "pinball"),
  page("slingshot-probe", "Slingshot Space Probe", "space", "satellite"),
];
