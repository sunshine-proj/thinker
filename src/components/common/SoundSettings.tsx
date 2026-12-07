import { useEffect, useState } from "react";
import { readAudioSettings, subscribeAudioSettings, writeAudioSettings } from "../../services/audio/arcadeAudio";
import { isMuted, setMuted, subscribeMuted } from "../../services/audio/tonePlayer";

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
