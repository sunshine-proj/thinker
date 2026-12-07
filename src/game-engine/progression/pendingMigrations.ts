import type { MergedGame } from "./mergedGames";
import { MIGRATIONS, type Migrations } from "./migration";

/**
 * The rest of the migration table (ROADMAP task 278): what happens to each id of docs/GAME_INVENTORY.md that has not
 * been replaced yet. Nothing in the app imports this file, so it changes nothing and costs no download. When a
 * replacement ships, move its entries into `mergedGames.ts` (rebuilt round games: into `MIGRATIONS.rebuilt`); results,
 * sessions and old addresses then follow, and tests/game-engine/migration.test.ts says what else needs attention.
 */

/** Nothing is waiting: the whole inventory has been applied (ROADMAP task 319). */
export const PENDING_MERGES: Readonly<Record<string, MergedGame>> = Object.freeze({});

export const PENDING_REBUILDS: Migrations["rebuilt"] = Object.freeze({});

/** The table as it will read once the whole inventory has been applied. */
export const PLANNED_MIGRATIONS: Migrations = Object.freeze({
  ...MIGRATIONS,
  merged: Object.freeze({ ...MIGRATIONS.merged, ...PENDING_MERGES }),
  rebuilt: Object.freeze({ ...MIGRATIONS.rebuilt, ...PENDING_REBUILDS }),
});
