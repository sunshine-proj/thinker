import { Suspense, lazy, type ReactElement } from "react";
import { Navigate, useParams } from "react-router-dom";
import { NotFoundPage } from "../../app/NotFoundPage";
import { replacementPath } from "../../game-engine/progression/migration";
import { GAME_3D_LOADERS } from "./loaders";

/** One lazily loaded page per game; each game's code is its own chunk, and the 3D engine loads with the first game. */
const PAGES: ReadonlyMap<string, ReactElement> = new Map(
  Object.entries(GAME_3D_LOADERS).map(([id, load]) => {
    const Page = lazy(async () => {
      const [{ Game3DPage }, module] = await Promise.all([import("../../game-engine/play3d/Game3DPage"), load()]);
      return { default: () => <Game3DPage key={id} module={module} /> };
    });
    return [id, <Page key={id} />] as const;
  }),
);

export function GameRoute({ gameId }: { readonly gameId?: string }) {
  const params = useParams();
  const id = gameId ?? params.gameId ?? "";
  const replacement = replacementPath(id);
  if (replacement) return <Navigate replace to={replacement} />;
  const page = PAGES.get(id);
  if (!page) return <NotFoundPage />;
  return <Suspense fallback={<p className="route-loading" role="status">Loading the game…</p>}>{page}</Suspense>;
}
