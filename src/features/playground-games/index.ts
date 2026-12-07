import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";
import { fossilDetective } from "./fossilDetective";
import { isotopePuzzle } from "./isotopePuzzle";
import { skatePark } from "./skatePark";
import { starFurnace } from "./starFurnace";
import { waterBalloonFight } from "./waterBalloonFight";

/** Phase 9 playground games for younger pupils; each has its own catalog entry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PLAYGROUND_GAMES: readonly LiveGameDefinition<any>[] = Object.freeze([
  skatePark,
  isotopePuzzle,
  fossilDetective,
  starFurnace,
  waterBalloonFight,
]);

export function findPlaygroundGame(id: string) {
  return PLAYGROUND_GAMES.find((game) => game.id === id);
}
