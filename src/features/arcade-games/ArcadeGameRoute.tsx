import { Suspense, lazy, type ReactElement } from "react";
import { Navigate, useParams } from "react-router-dom";
import { NotFoundPage } from "../../app/NotFoundPage";
import { ArcadeGamePage } from "../../game-engine/arcade/ArcadeGamePage";
import { REPLACED_GAMES } from "../../game-engine/progression/arcadeProgress";
import { MERGED_GAMES } from "../../game-engine/progression/mergedGames";
import { GAME_3D_LOADERS } from "../games3d/loaders";
import { ARCADE_GAME_LOADERS } from "./loaders";

/** One lazily loaded page per game; each game's code is its own chunk, and the 3D engine loads only for 3D games. */
const PAGES: ReadonlyMap<string, ReactElement> = new Map([
  ...Object.entries(ARCADE_GAME_LOADERS).map(([id, load]) => {
    const Page = lazy(() => load().then((definition) => ({ default: () => <ArcadeGamePage definition={definition} key={definition.id} /> })));
    return [id, <Page key={id} />] as const;
  }),
  ...Object.entries(GAME_3D_LOADERS).map(([id, load]) => {
    const Page = lazy(async () => {
      const [{ Game3DPage }, module] = await Promise.all([import("../../game-engine/play3d/Game3DPage"), load()]);
      return { default: () => <Game3DPage key={id} module={module} /> };
    });
    return [id, <Page key={id} />] as const;
  }),
]);

export function ArcadeGameRoute({ gameId }: { readonly gameId?: string }) {
  const params = useParams();
  const id = gameId ?? params.gameId ?? "";
  const replacement = REPLACED_GAMES[id] ?? MERGED_GAMES[id]?.to;
  if (replacement) return <Navigate replace to={`/games/${replacement}`} />;
  const page = PAGES.get(id);
  if (!page) return <NotFoundPage />;
  return <Suspense fallback={<p className="route-loading" role="status">Loading the game…</p>}>{page}</Suspense>;
}
