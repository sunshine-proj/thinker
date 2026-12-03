import { useState } from "react";
import type { MatchSetup, Skill } from "../types";
import { SKILLS } from "./opponent";
import { readTally } from "./record";

/** What is saved so an unfinished match can be resumed (IndexedDB, under the game's id). */
export interface SavedMatch {
  readonly version: 1;
  readonly match: MatchSetup;
  readonly state: unknown;
}

export function parseSavedMatch(data: unknown, arenas: number): SavedMatch | null {
  const record = data as Partial<SavedMatch> | null;
  const match = record?.match;
  if (record?.version !== 1 || !match || record.state === undefined) return null;
  if (match.opponent !== "computer" && match.opponent !== "player") return null;
  if (!(match.skill in SKILLS) || !Number.isInteger(match.arena) || match.arena < 0 || match.arena >= arenas) return null;
  return record as SavedMatch;
}

export function MatchSetupScreen({
  gameId,
  summary,
  arenas,
  initial,
  onStart,
  onBack,
}: {
  readonly gameId: string;
  readonly summary: string;
  readonly arenas: readonly string[];
  readonly initial: MatchSetup;
  readonly onStart: (match: MatchSetup) => void;
  readonly onBack: () => void;
}) {
  const [match, setMatch] = useState(initial);
  const tally = readTally(gameId, match.skill);
  const radio = (name: string, label: string, checked: boolean, change: Partial<MatchSetup>) => (
    <label className="play3d-choice" key={label}>
      <input checked={checked} name={name} onChange={() => setMatch((current) => ({ ...current, ...change }))} type="radio" />
      <span>{label}</span>
    </label>
  );
  return (
    <div aria-labelledby="match-title" className="arcade-panel" role="dialog">
      <div className="arcade-panel__header"><h2 id="match-title">New match</h2></div>
      <p>{summary}</p>
      <fieldset className="play3d-choices">
        <legend>Play against</legend>
        {(Object.keys(SKILLS) as Skill[]).map((skill) => radio("opponent", `Computer, ${SKILLS[skill].label.toLowerCase()}`, match.opponent === "computer" && match.skill === skill, { opponent: "computer", skill }))}
        {radio("opponent", "Two players on this device", match.opponent === "player", { opponent: "player" })}
      </fieldset>
      {arenas.length > 1 && (
        <fieldset className="play3d-choices">
          <legend>Where</legend>
          {arenas.map((arena, i) => radio("arena", arena, match.arena === i, { arena: i }))}
        </fieldset>
      )}
      {match.opponent === "computer" && tally.wins + tally.losses > 0 && (
        <p>Against this computer so far: {tally.wins} won, {tally.losses} lost.</p>
      )}
      <div className="arcade-panel__actions">
        <button className="arcade-button arcade-button--go" onClick={() => onStart(match)} type="button">Start match</button>
        <button className="arcade-button" onClick={onBack} type="button">Back</button>
      </div>
    </div>
  );
}
