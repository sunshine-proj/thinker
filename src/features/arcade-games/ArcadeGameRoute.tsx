import { Suspense, lazy, type ReactElement } from "react";
import { useParams } from "react-router-dom";
import { NotFoundPage } from "../../app/NotFoundPage";
import { ArcadeGamePage } from "../../game-engine/arcade/ArcadeGamePage";
import { ARCADE_GAME_LOADERS } from "./loaders";

/** One lazily loaded page per arcade game; each game's code is its own chunk. */
const PAGES: ReadonlyMap<string, ReactElement> = new Map(
  Object.entries(ARCADE_GAME_LOADERS).map(([id, load]) => {
    const Page = lazy(() => load().then((definition) => ({ default: () => <ArcadeGamePage definition={definition} key={definition.id} /> })));
    return [id, <Page key={id} />];
  }),
);

export function ArcadeGameRoute({ gameId }: { readonly gameId?: string }) {
  const params = useParams();
  const page = PAGES.get(gameId ?? params.gameId ?? "");
  if (!page) return <NotFoundPage />;
  return <Suspense fallback={<p className="route-loading" role="status">Loading the game…</p>}>{page}</Suspense>;
}
