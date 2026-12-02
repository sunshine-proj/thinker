import { LIVE_ARCADE_SOURCES, WORLD_LOOKS, liveArcadeId, type ArcadeThemeId } from "../../data/games/arcadeCatalog";
import { PHYSICS_WORLDS } from "../../data/games/gameCatalog";
import { arcadeFromLive, type LiveArcadeProfile } from "../../game-engine/arcade/fromLive";
import type { ArcadeGameDefinition } from "../../game-engine/arcade/arcadeTypes";
import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";
import type { MusicMood } from "../../services/audio/arcadeAudio";
import { LIVE_GAME_LOADERS } from "../live-games/loaders";
import { PLAYGROUND_GAME_LOADERS } from "../playground-games/loaders";

/**
 * Loaders for the live games brought into the arcade (ROADMAP 10.13): each wraps the game's own definition with
 * `arcadeFromLive` and the per-game stage layout below. Each game still downloads only its own code.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyLive = LiveGameDefinition<any>;

/** Flagships load one at a time (each its own chunk, shared with its lab), by the classic game they belong to. */
const loadFlagship = (baseId: string): Promise<AnyLive> => {
  const entry = LIVE_GAME_LOADERS[baseId];
  if (!entry) return Promise.reject(new RangeError(`No live game for ${baseId}.`));
  return entry.load();
};

const MUSIC: Readonly<Record<ArcadeThemeId, MusicMood>> = Object.freeze({ day: "sunny", night: "night", space: "space", underwater: "underwater" });

/** Stage layout per game where the default (levers bottom left, host bottom right) would cover the scene. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const LAYOUTS: Readonly<Record<string, Partial<LiveArcadeProfile<any>>>> = Object.freeze({
  // The screen the light lands on is at the right edge.
  "rainbow-painter": { hostSpot: { x: 780, y: 440 } },
  "shadow-puppets": { hostSpot: { x: 780, y: 440 } },
  // The balloons hang to the bottom of the scene, where the four rubbing buttons sit.
  "balloon-static-party": { sceneHeight: 420 },
});

export function liveArcadeLoader(baseId: string, flagship: boolean): () => Promise<ArcadeGameDefinition<unknown>> {
  const load = flagship ? () => loadFlagship(baseId) : PLAYGROUND_GAME_LOADERS[baseId];
  const world = PHYSICS_WORLDS.find((candidate) => candidate.entries.some((entry) => entry.id === baseId));
  const entry = world?.entries.find((candidate) => candidate.id === baseId);
  if (!load || !world || !entry) throw new RangeError(`No live game ${baseId}.`);
  const look = WORLD_LOOKS[world.id] ?? (WORLD_LOOKS.mechanics as (typeof WORLD_LOOKS)[string]);
  const id = liveArcadeId({ baseId, flagship });
  return () =>
    load().then((definition) =>
      arcadeFromLive(definition, { id, title: entry.title, host: look.host, theme: look.theme, music: MUSIC[look.theme], ...LAYOUTS[id] }) as ArcadeGameDefinition<unknown>,
    );
}

export const LIVE_ARCADE_LOADERS: Readonly<Record<string, () => Promise<ArcadeGameDefinition<unknown>>>> = Object.freeze(
  Object.fromEntries(LIVE_ARCADE_SOURCES.map((source) => [liveArcadeId(source), liveArcadeLoader(source.baseId, Boolean(source.flagship))])),
);
