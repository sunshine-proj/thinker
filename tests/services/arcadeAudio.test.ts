import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_AUDIO_SETTINGS,
  SOUND_EFFECTS,
  createMusicPlayer,
  musicPattern,
  noteFrequency,
  playSound,
  readAudioSettings,
  subscribeAudioSettings,
  writeAudioSettings,
  type MusicMood,
} from "../../src/services/audio/arcadeAudio";
import { canSpeak, speak } from "../../src/services/audio/speech";
import { setMuted } from "../../src/services/audio/tonePlayer";

afterEach(() => {
  localStorage.clear();
  setMuted(false);
});

describe("arcade audio settings", () => {
  it("defaults, persists and clamps the music and effects volumes", () => {
    expect(readAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
    const heard: number[] = [];
    const stop = subscribeAudioSettings((settings) => heard.push(settings.music));
    expect(writeAudioSettings({ music: 2, effects: -1 })).toEqual({ music: 1, effects: 0 });
    expect(readAudioSettings()).toEqual({ music: 1, effects: 0 });
    stop();
    writeAudioSettings({ music: 0.3 });
    expect(heard).toEqual([1]);
    localStorage.setItem("physics-playground.arcade-audio", "not json");
    expect(readAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it("stays silent when muted, when effects are at zero, or without Web Audio", () => {
    setMuted(true);
    expect(playSound("splash")).toBe(false);
    expect(createMusicPlayer().start("sunny")).toBe(false);
    setMuted(false);
    writeAudioSettings({ effects: 0 });
    expect(playSound("win")).toBe(false);
    writeAudioSettings({ effects: 1 });
    // jsdom has no AudioContext.
    expect(playSound("win")).toBe(false);
  });
});

describe("arcade sounds and music", () => {
  it("defines every effect with audible, short sweeps or noise", () => {
    for (const [name, recipe] of Object.entries(SOUND_EFFECTS)) {
      expect(recipe.sweeps.length + (recipe.noise ? 1 : 0), name).toBeGreaterThan(0);
      for (const sweep of recipe.sweeps) {
        expect(Math.min(sweep.from, sweep.to)).toBeGreaterThanOrEqual(20);
        expect(Math.max(sweep.from, sweep.to)).toBeLessThanOrEqual(20_000);
        expect(sweep.seconds).toBeLessThanOrEqual(1);
      }
    }
  });

  it("uses equal temperament: A4 = 440 Hz and an octave doubles the frequency", () => {
    expect(noteFrequency(0)).toBe(440);
    expect(noteFrequency(12)).toBeCloseTo(880, 9);
    expect(noteFrequency(-12)).toBeCloseTo(220, 9);
  });

  it("builds a 16-beat loop per mood with notes inside the loop and in the hearing range", () => {
    for (const mood of ["sunny", "night", "space", "underwater"] as MusicMood[]) {
      const pattern = musicPattern(mood);
      expect(pattern.loopBeats).toBe(16);
      expect(pattern.tempo).toBeGreaterThan(60);
      for (const note of pattern.notes) {
        expect(note.beat + note.beats).toBeLessThanOrEqual(pattern.loopBeats);
        expect(note.frequency).toBeGreaterThan(50);
        expect(note.frequency).toBeLessThan(2000);
      }
    }
  });
});

describe("read it to me", () => {
  it("speaks only where speech synthesis exists", () => {
    expect(canSpeak()).toBe(false);
    expect(speak("Hello")).toBe(false);
    const spoken: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { lang = ""; rate = 1; constructor(readonly text: string) {} });
    vi.stubGlobal("speechSynthesis", { cancel: () => undefined, speak: (utterance: { text: string }) => spoken.push(utterance.text) });
    expect(canSpeak()).toBe(true);
    expect(speak("Catch the fish")).toBe(true);
    expect(spoken).toEqual(["Catch the fish"]);
    vi.unstubAllGlobals();
  });
});
