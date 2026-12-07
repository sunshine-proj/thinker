/** Best stars recorded for each game, from stored results that carry stars. */
export function bestStarsByGame(results: readonly { readonly gameId: string; readonly stars?: number; readonly completionStatus: string }[]): Record<string, number> {
  const best: Record<string, number> = {};
  for (const result of results) {
    if (result.completionStatus === "completed" && typeof result.stars === "number") {
      best[result.gameId] = Math.max(best[result.gameId] ?? 0, result.stars);
    }
  }
  return best;
}
