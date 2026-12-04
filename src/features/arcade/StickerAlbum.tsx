import { useState } from "react";
import { Link } from "react-router-dom";
import { CHALLENGES } from "../../data/challenges/challengeCatalog";
import { ARCADE_GAMES } from "../../data/games/arcadeCatalog";
import { ArtParts, CastPortrait } from "../../game-engine/arcade/art/ArtSvg";
import { CARD_SPRITES } from "../../game-engine/arcade/art/sprites";
import { themeOf } from "../../game-engine/arcade/art/themes";
import { CAST_IDS } from "../../game-engine/arcade/cast";
import { isStickerEarned, summarizeArcadeGame } from "../../game-engine/progression/arcadeProgress";
import { dailyChallengeDays } from "../../game-engine/progression/challenges";
import { useProgressStore } from "../../store/progressStore";
import { RETIRED_STICKER_PAGES } from "./retiredStickers";

/** How many recent daily stickers the album shows. */
const RECENT_DAILY = 14;

function formatDay(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year as number, (month as number) - 1, day as number).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/**
 * The sticker album (ROADMAP task 174): one sticker set per arcade game, plus a daily
 * sticker for every day the daily challenge was done. Earned and missing stickers differ in
 * words and in shape, not only in colour.
 */
export function StickerAlbum() {
  const [now] = useState(() => new Date());
  const results = useProgressStore((state) => state.results);
  const levelResults = useProgressStore((state) => state.levelResults);
  const experiments = useProgressStore((state) => state.experiments);
  const predictions = useProgressStore((state) => state.predictions);
  const dailyDays = dailyChallengeDays(CHALLENGES, { results, levelResults, experiments, predictions }, now);
  const recent = dailyDays.slice(-RECENT_DAILY).reverse();

  const pages = [
    ...ARCADE_GAMES,
    ...RETIRED_STICKER_PAGES.filter((page) => summarizeArcadeGame(levelResults, page.id, page.levelCount).lastPlayed !== null).map((page) => ({ ...page, path: null })),
  ];

  return (
    <section aria-labelledby="sticker-album-title" className="world-section sticker-album">
      <h2 id="sticker-album-title">Sticker album</h2>
      <p className="world-section__description">
        Win levels in the <Link className="text-link" to="/games">Games arcade</Link> to fill each game's page, and do the daily challenge for a daily sticker.
      </p>
      {pages.map((game) => {
        const progress = summarizeArcadeGame(levelResults, game.id, game.levelCount);
        const theme = themeOf(game.theme);
        const earned = game.stickers.filter((sticker) => isStickerEarned(sticker.rule, progress)).length;
        return (
          <div className="sticker-album__page" key={game.id}>
            <h3>
              {game.path ? <Link className="text-link" to={game.path}>{game.title}</Link> : `${game.title} (earlier game)`}{" "}
              <span className="sticker-album__count">{earned} of {game.stickers.length} stickers</span>
            </h3>
            <ul className="sticker-album__grid">
              {game.stickers.map((sticker) => {
                const has = isStickerEarned(sticker.rule, progress);
                return (
                  <li className={`sticker${has ? " sticker--earned" : ""}`} key={sticker.id}>
                    <svg aria-hidden="true" className="sticker__art" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" fill={has ? theme.skyTop : "#e8ebf2"} r="48" stroke={has ? theme.accent : "#9aa3b5"} strokeDasharray={has ? undefined : "6 5"} strokeWidth="4" />
                      {has ? (
                        <svg height="70" viewBox="0 0 100 100" width="70" x="15" y="15">
                          <ArtParts art={CARD_SPRITES[game.sprite]} />
                        </svg>
                      ) : (
                        <text fill="#687182" fontSize="44" fontWeight="700" textAnchor="middle" x="50" y="65">?</text>
                      )}
                    </svg>
                    <strong>{sticker.title}</strong>
                    <span>{has ? "Earned!" : `Not yet: ${sticker.hint.toLowerCase()}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div className="sticker-album__page">
        <h3>
          Daily stickers <span className="sticker-album__count">{dailyDays.length} collected</span>
        </h3>
        {recent.length === 0 ? (
          <p>Do today's daily challenge on the Home page to earn your first daily sticker.</p>
        ) : (
          <ul className="sticker-album__grid">
            {recent.map((day, index) => {
              const host = CAST_IDS[(dailyDays.length - 1 - index) % CAST_IDS.length]!;
              return (
                <li className="sticker sticker--earned" key={day}>
                  <CastPortrait decorative id={host} mood="happy" size={64} />
                  <strong>{formatDay(day)}</strong>
                  <span>Daily challenge done</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
