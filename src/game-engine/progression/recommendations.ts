import type { CatalogEntry, PhysicsWorld } from "../../data/games/gameCatalog";
import type { GameResult, GameSession, RecordedPrediction } from "../../types/progress";

/**
 * Pure helpers behind the Home page: what to continue, what to try next and
 * what was done recently. All lists are deterministic for the same inputs.
 */

export interface ContinueItem {
  readonly entry: CatalogEntry;
  /** A saved match to resume, or a game with levels still to win. */
  readonly kind: "match" | "levels";
  readonly at: string;
}

const baseId = (gameId: string): string => gameId.split("@")[0] ?? gameId;

/** Every game the learner has touched: finished, or with at least one level won or skipped. */
export function playedGameIds(results: readonly GameResult[], levelResults: readonly GameResult[]): Set<string> {
  return new Set([...results, ...levelResults].map((result) => baseId(result.gameId)));
}

/**
 * What to pick up again, most recent first: saved matches, and games with levels won but not yet all of them (winning
 * the last level records the whole game). Unknown and replaced games are ignored.
 */
export function continueLearning(
  sessions: readonly GameSession[],
  levelResults: readonly GameResult[],
  results: readonly GameResult[],
  findEntry: (id: string) => CatalogEntry | undefined,
  limit = 3,
): ContinueItem[] {
  const finished = new Set(results.filter((result) => result.completionStatus === "completed").map((result) => result.gameId));
  const candidates = [
    ...sessions.map((session) => ({ id: session.gameId, kind: "match" as const, at: session.savedAt })),
    ...levelResults.filter((result) => !finished.has(baseId(result.gameId))).map((result) => ({ id: baseId(result.gameId), kind: "levels" as const, at: result.completedAt })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const seen = new Set<string>();
  return candidates
    .flatMap(({ id, kind, at }) => {
      const entry = findEntry(id);
      if (!entry || entry.kind !== "game" || seen.has(id)) return [];
      seen.add(id);
      return [{ entry, kind, at }];
    })
    .slice(0, limit);
}

const DIFFICULTY_ORDER = { Beginner: 0, Intermediate: 1, Advanced: 2 } as const;

/**
 * Suggests games from worlds the learner has not played yet: the easiest
 * unplayed game of each such world, in catalog order. Once every world has
 * been visited, it suggests the easiest unplayed games anywhere.
 */
export function recommendGames(
  played: ReadonlySet<string>,
  worlds: readonly PhysicsWorld[],
  limit = 3,
): CatalogEntry[] {
  const easiestUnplayed = (entries: readonly CatalogEntry[]) =>
    entries
      .filter((entry) => entry.kind === "game" && !played.has(entry.id))
      .sort((a, b) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty])[0];
  const fresh = worlds
    .filter((world) => !world.entries.some((entry) => played.has(entry.id)))
    .flatMap((world) => {
      const entry = easiestUnplayed(world.entries);
      return entry ? [entry] : [];
    });
  if (fresh.length >= limit) {
    return fresh.slice(0, limit);
  }
  const chosen = new Set(fresh.map((entry) => entry.id));
  const rest = worlds
    .flatMap((world) => world.entries)
    .filter((entry) => entry.kind === "game" && !played.has(entry.id) && !chosen.has(entry.id))
    .sort((a, b) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty]);
  return [...fresh, ...rest].slice(0, limit);
}

/** The lab featured on a given local day, rotating through all experiments. */
export function featuredExperiment(experiments: readonly CatalogEntry[], date: Date): CatalogEntry | undefined {
  if (experiments.length === 0) {
    return undefined;
  }
  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return experiments[((dayNumber % experiments.length) + experiments.length) % experiments.length];
}

export interface RecentActivity {
  readonly title: string;
  readonly path: string;
  readonly detail: string;
  readonly at: string;
}

/** Completed games and finished thought experiments, newest first. */
export function recentActivities(
  results: readonly GameResult[],
  predictions: readonly RecordedPrediction[],
  findEntry: (id: string) => CatalogEntry | undefined,
  findThought: (id: string) => { readonly title: string } | undefined,
  limit = 5,
): RecentActivity[] {
  const games = results
    .filter((result) => result.completionStatus === "completed")
    .flatMap((result) => {
      const entry = findEntry(result.gameId);
      return entry ? [{ title: entry.title, path: entry.path, detail: `${result.score} points`, at: result.completedAt }] : [];
    });
  const thoughts = predictions
    .filter((prediction) => prediction.activityKind === "thought-experiment" && prediction.questionId === "variation")
    .flatMap((prediction) => {
      const experiment = findThought(prediction.activityId);
      return experiment
        ? [{ title: experiment.title, path: `/thought-experiments/${prediction.activityId}`, detail: "Thought experiment finished", at: prediction.recordedAt }]
        : [];
    });
  return [...games, ...thoughts].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
