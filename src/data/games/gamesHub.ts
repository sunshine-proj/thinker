import { ARCADE_GAMES, type AgeRange, type ArcadeThemeId, type CardSpriteId, type CastId } from "./arcadeCatalog";
import { PHYSICS_TOPICS } from "../topics";

/**
 * What the Games hub (`/games`) and the "Play a game about this" strips list.
 */
export interface HubGame {
  readonly id: string;
  readonly format: "arcade";
  readonly title: string;
  readonly tagline: string;
  readonly path: string;
  readonly worldId: string;
  readonly topics: readonly string[];
  readonly ages: AgeRange;
  readonly minutes: number;
  readonly host: CastId;
  readonly theme: ArcadeThemeId;
  readonly sprite: CardSpriteId;
  /** Arcade games only: number of levels. */
  readonly levelCount?: number;
  /** A Version 2 game in 3D. */
  readonly is3d?: boolean;
}

export { WORLD_LOOKS } from "./arcadeCatalog";

export const HUB_GAMES: readonly HubGame[] = Object.freeze([
  ...ARCADE_GAMES.map((game): HubGame => ({
    id: game.id,
    format: "arcade",
    title: game.title,
    tagline: game.tagline,
    path: game.path,
    worldId: game.worldId,
    topics: game.topics,
    ages: game.ages,
    minutes: game.minutes,
    host: game.host,
    theme: game.theme,
    sprite: game.sprite,
    levelCount: game.levelCount,
    is3d: game.engine === "3d",
  })),
]);

/** Age bands offered as a filter; a game matches when its age range overlaps the band. */
export const AGE_BANDS = Object.freeze([
  { id: "6-8", label: "Ages 6–8", min: 6, max: 8 },
  { id: "9-10", label: "Ages 9–10", min: 9, max: 10 },
  { id: "11-plus", label: "Ages 11+", min: 11, max: 99 },
] as const);

/** Play-time bands offered as a filter. */
export const PLAY_TIMES = Object.freeze([
  { id: "quick", label: "Quick (5 min or less)", min: 0, max: 5 },
  { id: "longer", label: "Longer (more than 5 min)", min: 6, max: 999 },
] as const);

export interface HubFilters {
  readonly worldId?: string;
  readonly topicId?: string;
  readonly ageBand?: string;
  readonly playTime?: string;
}

export function filterHubGames(games: readonly HubGame[], filters: HubFilters): HubGame[] {
  const age = AGE_BANDS.find((band) => band.id === filters.ageBand);
  const time = PLAY_TIMES.find((band) => band.id === filters.playTime);
  return games.filter(
    (game) =>
      (!filters.worldId || game.worldId === filters.worldId) &&
      (!filters.topicId || game.topics.includes(filters.topicId)) &&
      (!age || (game.ages.min <= age.max && game.ages.max >= age.min)) &&
      (!time || (game.minutes >= time.min && game.minutes <= time.max)),
  );
}

export const hubGamesForWorld = (worldId: string): HubGame[] => HUB_GAMES.filter((game) => game.worldId === worldId);
export const hubGamesForTopic = (topicId: string): HubGame[] => HUB_GAMES.filter((game) => game.topics.includes(topicId));

/** Topics that at least one hub game teaches, in PRD order, for the topic filter. */
export function topicsWithGames(): { readonly id: string; readonly title: string; readonly worldId: string }[] {
  const taught = new Set(HUB_GAMES.flatMap((game) => game.topics));
  return PHYSICS_TOPICS.filter((topic) => taught.has(topic.id));
}

/**
 * Topics for the hub's topic filter: those a hub game teaches, plus those with no arcade game yet
 * (`ARCADE_GAPS`), so a child looking for one finds out why and where to play instead.
 */
export function topicsForFilter(gapTopics: readonly string[]): { readonly id: string; readonly title: string; readonly worldId: string }[] {
  const taught = new Set([...HUB_GAMES.flatMap((game) => game.topics), ...gapTopics]);
  return PHYSICS_TOPICS.filter((topic) => taught.has(topic.id));
}

const WEEK_MS = 7 * 86_400_000;

/**
 * The featured game of the week: the same for everyone in a given week (weeks start on
 * Monday, UTC), cycling through the arcade games first when there are several.
 */
export function featuredGameOfWeek(games: readonly HubGame[], date: Date): HubGame | undefined {
  if (games.length === 0) {
    return undefined;
  }
  // 1 January 1970 was a Thursday; shifting by 3 days makes weeks start on Monday.
  const week = Math.floor((date.getTime() + 3 * 86_400_000) / WEEK_MS);
  const arcade = games.filter((game) => game.format === "arcade");
  const pool = arcade.length >= 2 ? arcade : games;
  return pool[((week % pool.length) + pool.length) % pool.length];
}
