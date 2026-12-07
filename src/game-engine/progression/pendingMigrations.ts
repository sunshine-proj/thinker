import type { MergedGame } from "./mergedGames";
import { MIGRATIONS, type Migrations } from "./migration";

/**
 * The rest of the migration table (ROADMAP task 278): what happens to each id of docs/GAME_INVENTORY.md that has not
 * been replaced yet. Nothing in the app imports this file, so it changes nothing and costs no download. When a
 * replacement ships, move its entries into `mergedGames.ts` (rebuilt round games: into `MIGRATIONS.rebuilt`); results,
 * sessions and old addresses then follow, and tests/game-engine/migration.test.ts says what else needs attention.
 */

/** An arcade game's ten levels become the first ten levels of the game that takes it in, in order. */
const sameLevel = (index: number) => index;

export const PENDING_MERGES: Readonly<Record<string, MergedGame>> = Object.freeze({
  // Round-based games of the Physics Worlds: whole-game results, kept as they are.
  "amusement-park-physics": { title: "Amusement Park Physics", to: "roller-coaster", world: "everyday" },
  "smartphone-detective": { title: "Smartphone Detective", to: "sensor-spy-robot", world: "everyday" },
  "car-safety-engineer": { title: "Car Safety Engineer", to: "egg-crash-buddies", world: "everyday" },
  "bicycle-physics": { title: "Bicycle Physics", to: "bike-downhill", world: "everyday" },
  // Their real-time versions, which saved results under ids of their own.
  "basketball-challenge-live": { title: "Basketball Challenge Live", to: "basketball-challenge" },
  // Arcade versions, which saved a result for every level.
  "basketball-challenge-arcade": { title: "Basketball Challenge", to: "basketball-challenge", level: sameLevel },
});

export const PENDING_REBUILDS: Migrations["rebuilt"] = Object.freeze({
  "tennis-physics": { world: "everyday" },
  "basketball-challenge": { world: "everyday", live: true },
});

/** The table as it will read once the whole inventory has been applied. */
export const PLANNED_MIGRATIONS: Migrations = Object.freeze({
  ...MIGRATIONS,
  merged: Object.freeze({ ...MIGRATIONS.merged, ...PENDING_MERGES }),
  rebuilt: Object.freeze({ ...MIGRATIONS.rebuilt, ...PENDING_REBUILDS }),
});
