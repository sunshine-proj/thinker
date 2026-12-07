import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";
import { skatePark } from "./skatePark";
import { waterBalloonFight } from "./waterBalloonFight";

/** Phase 9 playground games for younger pupils; each has its own catalog entry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PLAYGROUND_GAMES: readonly LiveGameDefinition<any>[] = Object.freeze([
  skatePark,
  waterBalloonFight,
]);

export function findPlaygroundGame(id: string) {
  return PLAYGROUND_GAMES.find((game) => game.id === id);
}
