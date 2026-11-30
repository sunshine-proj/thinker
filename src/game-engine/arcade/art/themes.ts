import type { ArcadeThemeId } from "../../../data/games/arcadeCatalog";

/**
 * The arcade palette and its four backdrops. It extends the Phase 9 colours in
 * `src/features/playground-games/scenery.ts`. Text drawn on a stage always sits on a
 * label plate (`labelText` on `labelPlate`), and a test checks those pairs for WCAG AA
 * contrast; scenery colours carry no text.
 */
export interface ArcadeTheme {
  readonly id: ArcadeThemeId;
  readonly name: string;
  readonly skyTop: string;
  readonly skyBottom: string;
  /** Far, middle and near scenery layers (parallax). */
  readonly far: string;
  readonly mid: string;
  readonly near: string;
  /** Sun, moon or glow colour. */
  readonly light: string;
  readonly accent: string;
  readonly labelText: string;
  readonly labelPlate: string;
}

export const ARCADE_COLOURS = Object.freeze({
  ink: "#1d2440",
  white: "#ffffff",
  gold: "#f2b705",
  coral: "#ff6b5a",
  mint: "#3ed6a5",
  sky: "#5ab4ff",
  violet: "#7b5cff",
  orange: "#ff9a1f",
  water: "#1f7fd1",
  deepWater: "#0b3f7a",
});

export const ARCADE_THEMES: Readonly<Record<ArcadeThemeId, ArcadeTheme>> = Object.freeze({
  day: {
    id: "day",
    name: "Sunny day",
    skyTop: "#4aa8ff",
    skyBottom: "#d9f1ff",
    far: "#9fc9e8",
    mid: "#6cc27a",
    near: "#3f9c4f",
    light: "#ffd23f",
    accent: "#ff6b5a",
    labelText: "#ffffff",
    labelPlate: "#1d2440",
  },
  night: {
    id: "night",
    name: "Starry night",
    skyTop: "#0f1640",
    skyBottom: "#3b2f74",
    far: "#2a2b66",
    mid: "#1f2152",
    near: "#151638",
    light: "#fff2b3",
    accent: "#7b5cff",
    labelText: "#1d2440",
    labelPlate: "#fff2b3",
  },
  space: {
    id: "space",
    name: "Deep space",
    skyTop: "#05061a",
    skyBottom: "#1a1240",
    far: "#3a1f6e",
    mid: "#ff8fb1",
    near: "#5ab4ff",
    light: "#ffe08a",
    accent: "#3ed6a5",
    labelText: "#05061a",
    labelPlate: "#e9f3ff",
  },
  underwater: {
    id: "underwater",
    name: "Under the sea",
    skyTop: "#1f8fe0",
    skyBottom: "#06305f",
    far: "#155a9c",
    mid: "#0f7a6a",
    near: "#0a4f45",
    light: "#bfe9ff",
    accent: "#ffb347",
    labelText: "#ffffff",
    labelPlate: "#06305f",
  },
});

export const themeOf = (id: ArcadeThemeId): ArcadeTheme => ARCADE_THEMES[id];
