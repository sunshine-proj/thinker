import { useEffect, useState } from "react";
import { isMuted, setMuted, subscribeMuted } from "../../services/audio/tonePlayer";
import { readAudioSettings, subscribeAudioSettings, writeAudioSettings } from "../../services/audio/arcadeAudio";
import { canSpeak, speak } from "../../services/audio/speech";
import type { ArcadeGameProgress } from "../progression/arcadeProgress";
import { StarRating } from "../components/StarRating";
import type { ArcadeLevel, ArcadeScienceItem } from "./arcadeTypes";

/** A "Read it to me" button, shown only where the device can speak. */
export function ReadAloudButton({ text }: { readonly text: string }) {
  if (!canSpeak()) {
    return null;
  }
  return (
    <button className="arcade-button arcade-button--quiet" onClick={() => speak(text)} type="button">
      <span aria-hidden="true">🔊</span> Read it to me
    </button>
  );
}

/** The level map: a winding path of level stops with stars. Locked stops say how to open them. */
export function LevelMap({
  levels,
  progress,
  current,
  onChoose,
  onClose,
}: {
  readonly levels: readonly ArcadeLevel[];
  readonly progress: ArcadeGameProgress;
  readonly current: number;
  readonly onChoose: (level: number) => void;
  readonly onClose: () => void;
}) {
  return (
    <div aria-labelledby="arcade-map-title" className="arcade-panel arcade-panel--map" role="dialog">
      <div className="arcade-panel__header">
        <h2 id="arcade-map-title">Level map</h2>
        <p>
          <StarRating label="stars collected" max={progress.maxStars} stars={progress.totalStars} />
        </p>
      </div>
      <ol className="arcade-map">
        {levels.map((level, index) => {
          const open = progress.unlocked[index] === true;
          const stars = progress.bestStars[index] ?? 0;
          return (
            <li className={`arcade-map__stop${index % 2 === 1 ? " arcade-map__stop--low" : ""}`} key={level.id}>
              <button
                aria-current={index === current ? "step" : undefined}
                aria-label={
                  open
                    ? `Level ${index + 1}: ${level.title}. ${progress.won[index] ? `Won with ${stars} of 3 stars.` : progress.skipped[index] ? "Skipped." : "Not won yet."}`
                    : `Level ${index + 1}: locked. Win or skip level ${index} first.`
                }
                className={`arcade-map__node${progress.won[index] ? " arcade-map__node--won" : ""}${open ? "" : " arcade-map__node--locked"}`}
                disabled={!open}
                onClick={() => onChoose(index)}
                type="button"
              >
                <span aria-hidden="true" className="arcade-map__number">{open ? index + 1 : "🔒"}</span>
                <span aria-hidden="true" className="arcade-map__stars">
                  {"★".repeat(stars)}
                  <span className="star-rating__empty">{"☆".repeat(3 - stars)}</span>
                </span>
              </button>
              <span aria-hidden="true" className="arcade-map__title">{level.title}</span>
            </li>
          );
        })}
      </ol>
      <div className="arcade-panel__actions">
        <button className="arcade-button" onClick={onClose} type="button">Back</button>
      </div>
    </div>
  );
}

/** "How it works": the idea, the formula, this run's numbers and the model's simplifications. */
export function HowItWorks({
  idea,
  formula,
  items,
  assumptions,
}: {
  readonly idea: string;
  readonly formula: string;
  readonly items: readonly ArcadeScienceItem[];
  readonly assumptions: string;
}) {
  return (
    <section aria-label="How it works" className="arcade-science">
      <p className="arcade-science__idea">{idea}</p>
      <p className="arcade-science__formula">{formula}</p>
      {items.length > 0 && (
        <dl className="arcade-science__numbers">
          {items.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <details className="arcade-science__assumptions">
        <summary>What the game keeps simple</summary>
        <p>{assumptions}</p>
      </details>
    </section>
  );
}

/** Music and effects volumes plus the app-wide mute switch. */
export function SoundSettings() {
  const [settings, setSettings] = useState(readAudioSettings);
  const [muted, setMutedState] = useState(isMuted);
  useEffect(() => {
    const stopSettings = subscribeAudioSettings(setSettings);
    const stopMuted = subscribeMuted(setMutedState);
    return () => {
      stopSettings();
      stopMuted();
    };
  }, []);
  return (
    <fieldset className="arcade-sound">
      <legend>Sound</legend>
      <label className="arcade-sound__row">
        <input checked={muted} onChange={(event) => setMuted(event.currentTarget.checked)} type="checkbox" />
        Mute all sound
      </label>
      <label className="arcade-sound__row">
        Music
        <input
          aria-valuetext={`${Math.round(settings.music * 100)}%`}
          disabled={muted}
          max={1}
          min={0}
          onChange={(event) => writeAudioSettings({ music: Number(event.currentTarget.value) })}
          step={0.1}
          type="range"
          value={settings.music}
        />
      </label>
      <label className="arcade-sound__row">
        Sound effects
        <input
          aria-valuetext={`${Math.round(settings.effects * 100)}%`}
          disabled={muted}
          max={1}
          min={0}
          onChange={(event) => writeAudioSettings({ effects: Number(event.currentTarget.value) })}
          step={0.1}
          type="range"
          value={settings.effects}
        />
      </label>
    </fieldset>
  );
}
