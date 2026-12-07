import type { GameResult, GameSession } from "../../types/progress";
import { levelResultId, parseLevelResultId } from "./arcadeProgress";
import { CONVERTED_GAMES, MERGED_GAMES, REPLACED_GAMES, type MergedGame } from "./mergedGames";

/**
 * The one mapping from the ids of replaced games to what replaced them (PRD §5.8, ROADMAP task 278). Everything that
 * reads old progress or follows an old link goes through here:
 *
 * - results and stars: renamed ids are renamed; a merged game's levels are also counted in the new game;
 * - saved sessions: a half-finished game that no longer exists is not offered again;
 * - addresses: old `/games/…` and `/worlds/…` links lead to the replacement;
 * - sync: stored and synced records are never rewritten or removed, so the mapping is applied on every read;
 * - achievements and stickers: their ids never change. Unlocked achievements are stored under their own ids, and the
 *   stickers of a merged game are still computed from its kept results (`features/arcade/retiredStickers.ts`).
 *
 * Replacing a game means moving its entry from `pendingMigrations.ts` into `mergedGames.ts`.
 */
export interface Migrations {
  readonly renamed: Readonly<Record<string, string>>;
  readonly merged: Readonly<Record<string, MergedGame>>;
  readonly converted: Readonly<Record<string, { readonly world: string; readonly lab: string }>>;
  /** Round-based games rebuilt in 3D under their own id: results stay, but old saved rounds cannot be resumed. */
  readonly rebuilt: Readonly<Record<string, { readonly world: string; readonly live?: true }>>;
}

export const MIGRATIONS: Migrations = Object.freeze({ renamed: REPLACED_GAMES, merged: MERGED_GAMES, converted: CONVERTED_GAMES, rebuilt: {
  "circuit-builder": { world: "electromagnetism" },
  "reactor-operator": { world: "nuclear", live: true as const },
  "tennis-physics": { world: "everyday" },
  "basketball-challenge": { world: "everyday", live: true as const },
  "doppler-chase": { world: "waves" },
  "electric-detective": { world: "electromagnetism" },
  "rolling-race": { world: "mechanics" },
  "roller-coaster": { world: "mechanics" },
  "material-detective": { world: "thermodynamics" },
  "solar-system-builder": { world: "astronomy" },
  "atom-builder": { world: "modern-physics", live: true as const },
  "flight-simulator": { world: "fluids" },
  "pipe-puzzle": { world: "fluids" },
} });

/** Where a replaced game's id now leads, or null for a game that was not replaced. */
export function replacementPath(gameId: string, migrations: Migrations = MIGRATIONS): string | null {
  const game = migrations.renamed[gameId] ?? migrations.merged[gameId]?.to;
  if (game) return `/games/${game}`;
  const lab = migrations.converted[gameId]?.lab;
  return lab ? `/experiments/${lab}` : null;
}

/** Old Physics Worlds addresses of replaced games (without the leading slash), each with where it leads now. */
export function retiredWorldLinks(migrations: Migrations = MIGRATIONS): (readonly [string, string])[] {
  const links: (readonly [string, string])[] = [];
  const add = (id: string, world: string, live: boolean, to: string) => {
    links.push([`worlds/${world}/${id}`, to]);
    if (live) links.push([`worlds/${world}/${id}/live`, to]);
  };
  for (const [id, merged] of Object.entries(migrations.merged)) {
    if (merged.world) add(id, merged.world, merged.live === true, `/games/${merged.to}`);
  }
  for (const [id, converted] of Object.entries(migrations.converted)) add(id, converted.world, false, `/experiments/${converted.lab}`);
  for (const [id, rebuilt] of Object.entries(migrations.rebuilt)) add(id, rebuilt.world, rebuilt.live === true, `/games/${id}`);
  return links;
}

/** A stored result of a renamed game, read as a result of its new name. */
export function upgradeResult(result: GameResult, migrations: Migrations = MIGRATIONS): GameResult {
  const [gameId = "", ...level] = result.gameId.split("@");
  const replacement = migrations.renamed[gameId];
  return replacement ? { ...result, gameId: [replacement, ...level].join("@") } : result;
}

/**
 * Everything stored, as the app reads it: renamed games renamed, and merged games' levels also counted in the new
 * game, with their stars. The added copies are marked `carriedOver`, exist only in memory and are never saved.
 */
export function upgradeResults(results: readonly GameResult[], migrations: Migrations = MIGRATIONS): GameResult[] {
  const upgraded = results.map((result) => upgradeResult(result, migrations));
  const copies = upgraded.flatMap((result) => {
    const parsed = parseLevelResultId(result.gameId);
    const merged = parsed ? migrations.merged[parsed.gameId] : undefined;
    return parsed && merged?.level ? [{ ...result, gameId: levelResultId(merged.to, merged.level(parsed.levelIndex)), carriedOver: true }] : [];
  });
  return [...upgraded, ...copies];
}

/**
 * The saved sessions that can still be continued. A session of a replaced game holds the old game's state, which its
 * replacement cannot load. The record itself is left in storage.
 */
export function resumableSessions(sessions: readonly GameSession[], migrations: Migrations = MIGRATIONS): GameSession[] {
  return sessions.filter(({ gameId }) => replacementPath(gameId, migrations) === null && !(gameId in migrations.rebuilt));
}
