import { getAudioContext, isMuted } from "./tonePlayer";

/**
 * Music and sound effects for the Games arcade (ROADMAP task 173). Everything is
 * synthesized with Web Audio, so it works offline with no audio files. Music and effects
 * have their own volumes, the app-wide mute switch silences both, and sound is never the
 * only feedback: every game shows the same information on screen and in text.
 */

export interface ArcadeAudioSettings {
  /** 0–1. */
  readonly music: number;
  /** 0–1. */
  readonly effects: number;
}

const KEY = "physics-playground.arcade-audio";
export const DEFAULT_AUDIO_SETTINGS: ArcadeAudioSettings = Object.freeze({ music: 0.5, effects: 0.8 });
const listeners = new Set<(settings: ArcadeAudioSettings) => void>();

const level = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

export function readAudioSettings(): ArcadeAudioSettings {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const record = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, unknown>;
    return { music: level(record.music, DEFAULT_AUDIO_SETTINGS.music), effects: level(record.effects, DEFAULT_AUDIO_SETTINGS.effects) };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export function writeAudioSettings(changes: Partial<ArcadeAudioSettings>): ArcadeAudioSettings {
  const current = readAudioSettings();
  const next = { music: level(changes.music, current.music), effects: level(changes.effects, current.effects) };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept only for this page view.
  }
  listeners.forEach((listener) => listener(next));
  return next;
}

export function subscribeAudioSettings(listener: (settings: ArcadeAudioSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Loudest gain any arcade sound uses, to protect hearing. */
const MAX_GAIN = 0.25;

interface Sweep {
  readonly from: number;
  readonly to: number;
  readonly seconds: number;
  readonly delay?: number;
  readonly type?: OscillatorType;
  readonly volume?: number;
}

export type SoundEffect = "tap" | "whoosh" | "splash" | "catch" | "star" | "win" | "lose" | "bounce" | "pop" | "rumble";

/** Each effect as frequency sweeps (Hz) plus an optional burst of filtered noise. */
export const SOUND_EFFECTS: Readonly<Record<SoundEffect, { readonly sweeps: readonly Sweep[]; readonly noise?: { readonly seconds: number; readonly filterHz: number; readonly volume: number } }>> = Object.freeze({
  tap: { sweeps: [{ from: 880, to: 880, seconds: 0.05, type: "triangle", volume: 0.5 }] },
  whoosh: { sweeps: [], noise: { seconds: 0.35, filterHz: 1400, volume: 0.6 } },
  splash: { sweeps: [{ from: 420, to: 120, seconds: 0.25, type: "sine", volume: 0.5 }], noise: { seconds: 0.45, filterHz: 900, volume: 0.9 } },
  catch: { sweeps: [{ from: 660, to: 990, seconds: 0.12, type: "triangle" }, { from: 990, to: 1320, seconds: 0.14, delay: 0.1, type: "triangle" }] },
  star: { sweeps: [{ from: 1320, to: 1760, seconds: 0.16, type: "sine", volume: 0.6 }] },
  win: {
    sweeps: [523, 659, 784, 1047].map((frequency, index) => ({ from: frequency, to: frequency, seconds: 0.16, delay: index * 0.12, type: "triangle" as const })),
  },
  lose: { sweeps: [{ from: 392, to: 330, seconds: 0.2, type: "triangle" }, { from: 311, to: 220, seconds: 0.35, delay: 0.2, type: "triangle" }] },
  bounce: { sweeps: [{ from: 200, to: 520, seconds: 0.12, type: "sine" }] },
  /** A short stretch of engine noise; repeated while an engine burns. */
  rumble: { sweeps: [{ from: 72, to: 58, seconds: 0.3, type: "sawtooth", volume: 0.2 }], noise: { seconds: 0.34, filterHz: 280, volume: 0.7 } },
  pop: { sweeps: [{ from: 600, to: 200, seconds: 0.08, type: "square", volume: 0.3 }] },
});

let noiseBuffer: AudioBuffer | null = null;
function noise(audio: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== audio.sampleRate) {
    noiseBuffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.5), audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** Where a sound comes from: `pan` −1 (left) to 1 (right), `gain` 0–1 for distance. */
export interface SoundPlacement {
  readonly pan?: number;
  readonly gain?: number;
}

function envelope(audio: AudioContext, start: number, seconds: number, peak: number, output: AudioNode): GainNode {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.03, seconds));
  gain.connect(output);
  return gain;
}

/** Plays a sound effect; returns false when muted, silenced or without Web Audio. */
export function playSound(effect: SoundEffect, placement: SoundPlacement = {}): boolean {
  const volume = readAudioSettings().effects * Math.min(1, Math.max(0, placement.gain ?? 1));
  if (isMuted() || volume === 0) {
    return false;
  }
  const audio = getAudioContext();
  if (!audio) {
    return false;
  }
  const recipe = SOUND_EFFECTS[effect];
  const now = audio.currentTime;
  let output: AudioNode = audio.destination;
  if (placement.pan && typeof audio.createStereoPanner === "function") {
    const panner = audio.createStereoPanner();
    panner.pan.value = Math.min(1, Math.max(-1, placement.pan));
    panner.connect(audio.destination);
    output = panner;
  }
  for (const sweep of recipe.sweeps) {
    const start = now + (sweep.delay ?? 0);
    const oscillator = audio.createOscillator();
    oscillator.type = sweep.type ?? "sine";
    oscillator.frequency.setValueAtTime(sweep.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, sweep.to), start + sweep.seconds);
    oscillator.connect(envelope(audio, start, sweep.seconds, MAX_GAIN * volume * (sweep.volume ?? 0.7), output));
    oscillator.start(start);
    oscillator.stop(start + sweep.seconds + 0.05);
  }
  if (recipe.noise) {
    const source = audio.createBufferSource();
    source.buffer = noise(audio);
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = recipe.noise.filterHz;
    source.connect(filter).connect(envelope(audio, now, recipe.noise.seconds, MAX_GAIN * volume * recipe.noise.volume, output));
    source.start(now);
    source.stop(now + recipe.noise.seconds + 0.05);
  }
  return true;
}

export type MusicMood = "sunny" | "night" | "space" | "underwater";

export interface MusicNote {
  /** Start, in beats from the start of the loop. */
  readonly beat: number;
  readonly frequency: number;
  readonly beats: number;
  readonly voice: "bass" | "lead";
}

export interface MusicPattern {
  readonly tempo: number;
  readonly loopBeats: number;
  readonly notes: readonly MusicNote[];
}

/** Frequency of a note `semitones` above A4 (440 Hz) in twelve-tone equal temperament. */
export const noteFrequency = (semitones: number): number => 440 * 2 ** (semitones / 12);

/** Pentatonic scales (semitones from A4), so any notes played together sound friendly. */
const SCALES: Readonly<Record<MusicMood, readonly number[]>> = Object.freeze({
  sunny: [-9, -7, -5, -2, 0, 3, 5],
  night: [-12, -9, -7, -5, -2, 0, 3],
  space: [-14, -12, -9, -7, -4, -2, 1],
  underwater: [-10, -8, -5, -3, 0, 2, 4],
});

const MELODY_STEPS: readonly number[] = [0, 2, 4, 2, 3, 5, 4, 2, 0, 2, 4, 6, 5, 3, 2, 1];
const BASS_STEPS: readonly number[] = [0, 0, 3, 3];

/** A gentle 16-beat loop per mood: a bass note each bar and a lead note on each beat. */
export function musicPattern(mood: MusicMood): MusicPattern {
  const scale = SCALES[mood];
  const tempo = mood === "sunny" ? 112 : mood === "underwater" ? 84 : 92;
  const lead = MELODY_STEPS.map((step, beat): MusicNote => ({ beat, frequency: noteFrequency(scale[step % scale.length] as number), beats: 0.9, voice: "lead" }));
  const bass = BASS_STEPS.map((step, bar): MusicNote => ({ beat: bar * 4, frequency: noteFrequency((scale[step] as number) - 12), beats: 3.8, voice: "bass" }));
  return { tempo, loopBeats: MELODY_STEPS.length, notes: [...bass, ...lead] };
}

/**
 * Plays a mood's loop until stopped. Notes are scheduled a little ahead on the audio clock,
 * so the beat stays steady even when the page is busy.
 */
export function createMusicPlayer(): { start(mood: MusicMood): boolean; stop(): void; readonly playing: boolean } {
  let timer: ReturnType<typeof setInterval> | null = null;
  let output: GainNode | null = null;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (output) {
      const audio = output.context;
      output.gain.setTargetAtTime(0, audio.currentTime, 0.1);
      const node = output;
      setTimeout(() => node.disconnect(), 400);
    }
    output = null;
  };
  return {
    get playing() {
      return timer !== null;
    },
    start(mood) {
      stop();
      const volume = readAudioSettings().music;
      const audio = isMuted() || volume === 0 ? null : getAudioContext();
      if (!audio) {
        return false;
      }
      const pattern = musicPattern(mood);
      const secondsPerBeat = 60 / pattern.tempo;
      const master = audio.createGain();
      master.gain.value = 0.09 * volume;
      master.connect(audio.destination);
      output = master;
      const loopSeconds = pattern.loopBeats * secondsPerBeat;
      let loopStart = audio.currentTime + 0.1;
      let scheduledUntil = loopStart;
      const schedule = () => {
        const horizon = audio.currentTime + 0.6;
        while (scheduledUntil < horizon) {
          // A window can cross the end of the loop, so look at this repeat and the next.
          const windows = [loopStart, loopStart + loopSeconds];
          for (const note of pattern.notes.flatMap((candidate) => windows.map((base) => ({ candidate, start: base + candidate.beat * secondsPerBeat })))) {
            const { candidate: noteData, start } = note;
            if (start < scheduledUntil || start >= scheduledUntil + 0.25) continue;
            const oscillator = audio.createOscillator();
            oscillator.type = noteData.voice === "bass" ? "sine" : "triangle";
            oscillator.frequency.value = noteData.frequency;
            const gain = audio.createGain();
            const length = noteData.beats * secondsPerBeat;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(noteData.voice === "bass" ? 0.9 : 0.45, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
            oscillator.connect(gain).connect(master);
            oscillator.start(start);
            oscillator.stop(start + length + 0.05);
          }
          scheduledUntil += 0.25;
          if (scheduledUntil >= loopStart + loopSeconds) {
            loopStart += loopSeconds;
          }
        }
      };
      schedule();
      timer = setInterval(schedule, 200);
      return true;
    },
    stop,
  };
}
