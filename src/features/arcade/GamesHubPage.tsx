import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ARCADE_GAPS, findArcadeGap } from "../../data/games/arcadeGaps";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../data/games/gameCatalog";
import { AGE_BANDS, HUB_GAMES, PLAY_TIMES, featuredGameOfWeek, filterHubGames, topicsForFilter, type HubFilters } from "../../data/games/gamesHub";
import { findTopic } from "../../data/topics";
import { CastPortrait } from "../../game-engine/arcade/art/ArtSvg";
import { CAST, CAST_IDS } from "../../game-engine/arcade/cast";
import { GameCard } from "./GameCard";
import { OfflinePanel, useOfflineGames } from "./OfflineGames";
import { useGameProgress } from "./useGameProgress";

const FILTER_KEYS = ["world", "topic", "age", "time"] as const;

/**
 * The Games section (ROADMAP task 168): every game made to be played for fun, with the
 * featured game of the week, "Continue playing" and filters by world, topic, age and play
 * time. Filters live in the address, so a filtered list can be bookmarked or shared.
 */
export function GamesHubPage() {
  const [params, setParams] = useSearchParams();
  const [today] = useState(() => new Date());
  const { progressOf, inProgress } = useGameProgress();
  const [downloads, setDownloads] = useState(0);
  const offline = useOfflineGames(downloads);
  const threeD = HUB_GAMES.filter((game) => game.is3d);
  const filters: HubFilters = {
    worldId: params.get("world") ?? undefined,
    topicId: params.get("topic") ?? undefined,
    ageBand: params.get("age") ?? undefined,
    playTime: params.get("time") ?? undefined,
  };
  const filtered = filterHubGames(HUB_GAMES, filters);
  const anyFilter = FILTER_KEYS.some((key) => params.get(key));
  const featured = featuredGameOfWeek(HUB_GAMES, today);
  const continuing = inProgress.map((id) => HUB_GAMES.find((game) => game.id === id)).filter((game) => game !== undefined);
  const topics = topicsForFilter(ARCADE_GAPS.map((gap) => gap.topicId)).filter((topic) => !filters.worldId || topic.worldId === filters.worldId);
  const gap = filters.topicId ? findArcadeGap(filters.topicId) : undefined;
  // Games already in the hub show up in the grid below, so the note links only to the others.
  const gapGames = gap ? gap.games.filter((id) => !HUB_GAMES.some((game) => game.id === id)).map((id) => findCatalogEntry(id)).filter((entry) => entry !== undefined) : [];

  const setFilter = (key: (typeof FILTER_KEYS)[number], value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    // A topic belongs to one world, so changing the world clears a topic from another world.
    if (key === "world") next.delete("topic");
    setParams(next, { replace: true });
  };

  return (
    <div className="games-hub">
      <header className="games-hub__hero">
        <div className="games-hub__cast" aria-label="Your hosts">
          {CAST_IDS.map((id) => (
            <figure className="games-hub__host" key={id}>
              <CastPortrait id={id} mood={id === "pip" ? "happy" : "idle"} size={84} />
              <figcaption>{CAST[id].name}</figcaption>
            </figure>
          ))}
        </div>
        <div>
          <p className="eyebrow">Play with real physics</p>
          <h1>Games</h1>
          <p className="games-hub__lead">
            Pick a game and play! In every game a real law of physics decides who wins, so the more you play, the more you know.
          </p>
        </div>
      </header>

      {featured && !anyFilter && (
        <section aria-labelledby="featured-title" className="games-hub__section games-hub__featured">
          <h2 id="featured-title">Game of the week</h2>
          <GameCard game={featured} offline={offline.has(featured.id)} progress={progressOf(featured)} size="large" />
        </section>
      )}

      {continuing.length > 0 && !anyFilter && (
        <section aria-labelledby="continue-title" className="games-hub__section">
          <h2 id="continue-title">Continue playing</h2>
          <ul className="games-hub__row">
            {continuing.map((game) => (
              <li key={game.id}>
                <GameCard game={game} offline={offline.has(game.id)} progress={progressOf(game)} size="small" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!anyFilter && threeD.length > 0 && (
        <section aria-labelledby="three-d-title" className="games-hub__section">
          <h2 id="three-d-title">New in 3D</h2>
          <ul className="games-hub__spotlight">
            {threeD.map((game) => (
              <li key={game.id}>
                <GameCard game={game} offline={offline.has(game.id)} progress={progressOf(game)} size="large" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="all-games-title" className="games-hub__section">
        <h2 id="all-games-title">All games</h2>
        <form className="games-hub__filters" onSubmit={(event) => event.preventDefault()}>
          <label>
            World
            <select onChange={(event) => setFilter("world", event.currentTarget.value)} value={filters.worldId ?? ""}>
              <option value="">Every world</option>
              {PHYSICS_WORLDS.map((world) => (
                <option key={world.id} value={world.id}>{world.title}</option>
              ))}
            </select>
          </label>
          <label>
            Topic
            <select onChange={(event) => setFilter("topic", event.currentTarget.value)} value={filters.topicId ?? ""}>
              <option value="">Every topic</option>
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>{topic.title}</option>
              ))}
            </select>
          </label>
          <label>
            Age
            <select onChange={(event) => setFilter("age", event.currentTarget.value)} value={filters.ageBand ?? ""}>
              <option value="">Any age</option>
              {AGE_BANDS.map((band) => (
                <option key={band.id} value={band.id}>{band.label}</option>
              ))}
            </select>
          </label>
          <label>
            Play time
            <select onChange={(event) => setFilter("time", event.currentTarget.value)} value={filters.playTime ?? ""}>
              <option value="">Any length</option>
              {PLAY_TIMES.map((band) => (
                <option key={band.id} value={band.id}>{band.label}</option>
              ))}
            </select>
          </label>
          {anyFilter && (
            <button className="arcade-button arcade-button--quiet" onClick={() => setParams(new URLSearchParams(), { replace: true })} type="button">
              Clear filters
            </button>
          )}
        </form>
        {gap && (
          <aside aria-labelledby="gap-title" className="games-hub__gap">
            <h3 id="gap-title">No arcade game for {findTopic(gap.topicId)?.title.toLowerCase() ?? gap.topicId} yet</h3>
            <p>{gap.reason}</p>
            {gapGames.length > 0 && (
              <p>
                {gapGames.every((entry) => entry.kind === "experiment") ? "Try it in the Experiment Lab:" : filtered.length > 0 ? "More in Physics Worlds:" : "Play it in Physics Worlds:"}{" "}
                {gapGames.map((entry, index) => (
                  <span key={entry.id}>
                    {index > 0 && (index === gapGames.length - 1 ? " or " : ", ")}
                    <Link className="text-link" to={entry.path}>{entry.title}</Link>
                  </span>
                ))}
                .
              </p>
            )}
          </aside>
        )}
        <p aria-live="polite" className="games-hub__count" role="status">
          {filtered.length === 1 ? "1 game" : `${filtered.length} games`}
        </p>
        {filtered.length === 0 ? (
          <p className="games-hub__empty">No games match these filters yet. Try clearing one.</p>
        ) : (
          <ul className="games-hub__grid">
            {filtered.map((game) => (
              <li key={game.id}>
                <GameCard game={game} offline={offline.has(game.id)} progress={progressOf(game)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <OfflinePanel onDownloaded={() => setDownloads((count) => count + 1)} ready={offline} />
    </div>
  );
}
