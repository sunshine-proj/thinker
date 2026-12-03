import { Link } from "react-router-dom";
import { PHYSICS_WORLDS } from "../../data/games/gameCatalog";
import type { HubGame } from "../../data/games/gamesHub";
import { GameCardArt } from "../../game-engine/arcade/art/ArtSvg";
import { StarRating } from "../../game-engine/components/StarRating";

const worldTitle = (worldId: string) => PHYSICS_WORLDS.find((world) => world.id === worldId)?.title ?? worldId;

export interface CardProgress {
  readonly stars: number;
  readonly maxStars: number;
}

/** An illustrated game card: scene, host, title, tagline and plain-text details. */
export function GameCard({ game, progress, offline, size = "normal" }: { readonly game: HubGame; readonly progress?: CardProgress; readonly offline?: boolean; readonly size?: "normal" | "large" | "small" }) {
  const levels = game.levelCount ?? 3;
  return (
    <Link className={`game-card game-card--${size}${game.is3d ? " game-card--3d" : ""}`} to={game.path}>
      <GameCardArt host={game.host} sprite={game.sprite} theme={game.theme} />
      <span className="game-card__body">
        <span className="game-card__meta">
          {game.is3d ? "3D GAME" : game.format === "arcade" ? "ARCADE" : "PLAYGROUND"} · {worldTitle(game.worldId).toUpperCase()}
        </span>
        <strong className="game-card__title">{game.title}</strong>
        {size !== "small" && <span className="game-card__tagline">{game.tagline}</span>}
        <span className="game-card__facts">
          <span>Ages {game.ages.min}–{game.ages.max}</span>
          <span>About {game.minutes} min</span>
          <span>{levels} levels</span>
          {offline && <span><span aria-hidden="true">✓ </span>Offline</span>}
        </span>
        {progress && progress.stars > 0 && <StarRating label="stars" max={progress.maxStars} stars={progress.stars} />}
      </span>
    </Link>
  );
}
