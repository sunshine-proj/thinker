/** Remembers the states drawn during the latest shot, so it can be watched again (ROADMAP task 238). */
export interface ReplayRecorder<State> {
  /** `key` changes when a new shot starts; `time` is simulated seconds. */
  record(state: State, key: number, time: number): void;
  readonly seconds: number;
  /** The recorded state at `elapsed` seconds into the shot, or null if nothing was recorded. */
  at(elapsed: number): State | null;
  clear(): void;
}

export const MAX_REPLAY_FRAMES = 3600;

export function createReplayRecorder<State>(): ReplayRecorder<State> {
  let frames: { state: State; time: number }[] = [];
  let shot: number | null = null;
  const clear = () => {
    frames = [];
    shot = null;
  };
  return {
    record(state, key, time) {
      if (key !== shot) {
        frames = [];
        shot = key;
      }
      if (frames[frames.length - 1]?.time === time) return;
      frames.push({ state, time });
      if (frames.length > MAX_REPLAY_FRAMES) frames.shift();
    },
    get seconds() {
      return frames.length < 2 ? 0 : frames[frames.length - 1]!.time - frames[0]!.time;
    },
    at(elapsed) {
      const start = frames[0];
      if (!start) return null;
      const wanted = start.time + Math.max(0, elapsed);
      let found = start;
      for (const frame of frames) {
        if (frame.time > wanted) break;
        found = frame;
      }
      return found.state;
    },
    clear,
  };
}
