import { useEffect } from "react";
import { ARCADE_GAMES } from "../../data/games/arcadeCatalog";
import type { HubGame } from "../../data/games/gamesHub";
import { summarizeArcadeGame } from "../../game-engine/progression/arcadeProgress";
import { bestStarsByGame } from "../../game-engine/scoring/stars";
import { useProgressStore } from "../../store/progressStore";
import type { CardProgress } from "./GameCard";

/** Stars per hub game: arcade games from their level results, playground games from their results. */
export function useGameProgress(): {
  readonly ready: boolean;
  readonly progressOf: (game: HubGame) => CardProgress | undefined;
  /** Arcade games started but not finished, most recently played first. */
  readonly inProgress: readonly string[];
} {
  const status = useProgressStore((state) => state.status);
  const results = useProgressStore((state) => state.results);
  const levelResults = useProgressStore((state) => state.levelResults);
  const hydrate = useProgressStore((state) => state.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const arcade = new Map(ARCADE_GAMES.map((game) => [game.id, summarizeArcadeGame(levelResults, game.id, game.levelCount)]));
  const playground = bestStarsByGame(results);
  const maxStars = Object.fromEntries(results.filter((result) => result.maxStars).map((result) => [result.gameId, result.maxStars as number]));

  const inProgress = [...arcade.entries()]
    .filter(([, progress]) => progress.lastPlayed !== null && progress.levelsWon < progress.won.length)
    .sort(([, a], [, b]) => Date.parse(b.lastPlayed ?? "") - Date.parse(a.lastPlayed ?? ""))
    .map(([id]) => id);

  return {
    ready: status === "ready",
    inProgress,
    progressOf: (game) => {
      const summary = arcade.get(game.id);
      if (summary) return { stars: summary.totalStars, maxStars: summary.maxStars };
      const stars = playground[game.id];
      return stars === undefined ? undefined : { stars, maxStars: maxStars[game.id] ?? 9 };
    },
  };
}
