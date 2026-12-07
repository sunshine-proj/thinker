import type { ArcadeGameDefinition } from "../../game-engine/arcade/arcadeTypes";

/**
 * Loaders for 2D arcade games. Every one has been rebuilt in 3D (`src/features/games3d/loaders.ts`), so none are left;
 * the 2D shell itself is removed by ROADMAP task 320.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ARCADE_GAME_LOADERS: Readonly<Record<string, () => Promise<ArcadeGameDefinition<any>>>> = Object.freeze({});
