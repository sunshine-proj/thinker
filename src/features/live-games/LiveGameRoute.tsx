import { Suspense, lazy, type ReactElement } from "react";
import { useParams } from "react-router-dom";
import { NotFoundPage } from "../../app/NotFoundPage";
import { LiveGamePage } from "../../game-engine/live/LiveGamePage";
import { LIVE_GAME_LOADERS } from "./loaders";

/** One lazily loaded page per live game, so a lab downloads only its own game and physics. */
const PAGES: ReadonlyMap<string, ReactElement> = new Map(
  Object.entries(LIVE_GAME_LOADERS).map(([gameId, { load }]) => {
    const Page = lazy(() => load().then((definition) => ({ default: () => <LiveGamePage definition={definition} key={definition.id} /> })));
    return [gameId, <Page key={gameId} />];
  }),
);

export function LiveGameRoute() {
  const { worldId = "", gameId = "" } = useParams();
  const page = LIVE_GAME_LOADERS[gameId]?.worldId === worldId ? PAGES.get(gameId) : undefined;
  if (!page) return <NotFoundPage />;
  return <Suspense fallback={<p className="route-loading" role="status">Loading the game…</p>}>{page}</Suspense>;
}
