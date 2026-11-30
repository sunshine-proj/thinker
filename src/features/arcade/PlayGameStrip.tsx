import { Link } from "react-router-dom";
import type { HubGame } from "../../data/games/gamesHub";
import { CastPortrait } from "../../game-engine/arcade/art/ArtSvg";
import type { CastId } from "../../data/games/arcadeCatalog";
import { GameCard } from "./GameCard";
import { useGameProgress } from "./useGameProgress";

/**
 * "Play a game about this" (ROADMAP task 169): a row of game cards on a world or topic
 * page, introduced by the world's host. Renders nothing when no game fits.
 */
export function PlayGameStrip({
  games,
  headingId,
  host,
  greeting,
  headingLevel = 3,
  title = "Play a game about this",
}: {
  readonly games: readonly HubGame[];
  readonly headingId: string;
  readonly host: CastId;
  readonly greeting: string;
  /** 2 on a topic page, 3 inside a world section. */
  readonly headingLevel?: 2 | 3;
  /** Must be unique on the page, because it names the region. */
  readonly title?: string;
}) {
  const { progressOf } = useGameProgress();
  if (games.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={headingId} className="play-strip">
      <div className="play-strip__intro">
        <CastPortrait decorative id={host} mood="happy" size={56} />
        <div>
          {headingLevel === 2 ? <h2 id={headingId}>{title}</h2> : <h3 id={headingId}>{title}</h3>}
          <p>{greeting}</p>
        </div>
        <Link className="text-link play-strip__all" to="/games">All games</Link>
      </div>
      <ul className="play-strip__row">
        {games.map((game) => (
          <li key={game.id}>
            <GameCard game={game} progress={progressOf(game)} size="small" />
          </li>
        ))}
      </ul>
    </section>
  );
}
