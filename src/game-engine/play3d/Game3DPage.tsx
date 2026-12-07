import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { findArcadeGame } from "../../data/games/arcadeCatalog";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { createMusicPlayer, playSound, readAudioSettings } from "../../services/audio/arcadeAudio";
import { stopSpeaking } from "../../services/audio/speech";
import { playTone, subscribeMuted } from "../../services/audio/tonePlayer";
import { useProgressStore } from "../../store/progressStore";
import type { GameResult } from "../../types/progress";
import { CastPortrait } from "../../components/art/ArtSvg";
import { HowItWorks, LevelMap, ReadAloudButton } from "./ArcadeScreens";
import { POINTER_DOWN, POINTER_UP } from "./arcadeTypes";
import { CAST } from "../../components/art/cast";
import { StarRating } from "../components/StarRating";
import { canSkipLevel, summarizeArcadeGame } from "../progression/arcadeProgress";
import { levelRecord, recordLevelWin, stickersFromWin } from "../progression/levelRecording";
import { loadAssets } from "./assets";
import { NO_ORBIT, approachPose, cameraShot, placeSound, turnOrbit, type CameraMode, type CameraPose, type Orbit } from "./camera";
import { classifyGesture, type PointerSample } from "./gestures";
import { MatchSetupScreen, parseSavedMatch, type SavedMatch } from "./duel/MatchScreens";
import { addResult } from "./duel/record";
import { initialParameters3D, guessFor, isGoodGuess3D, type Parameters3D } from "./model";
import { createAutoQuality } from "./quality";
import { createReplayRecorder } from "./replay";
import { RotateHint } from "./RotateHint";
import { AppLink, GameSettings3D, GraphicsUnavailable } from "./screens3d";
import { chosenCosmetics, usePlay3DSettings, vibrate } from "./settings";
import { POINTER_TAP, type GameModule3D, type GameView, type MatchSetup, type PlanPoint } from "./types";
import { useGame3DEngine } from "./useGame3DEngine";

type Screen = "title" | "map" | "match" | "intro" | "play";

const GUESS_KEY_STEP = 0.2;
const timestamp = () => new Date().toISOString();
const blurActive = () => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined);
/** Keys the shell keeps for the camera; games may not bind them (checked in tests/quality). */
export const CAMERA_KEYS: Readonly<Record<string, { readonly yaw?: number; readonly zoom?: number; readonly overview?: boolean }>> = Object.freeze({
  q: { yaw: -0.2 },
  e: { yaw: 0.2 },
  z: { zoom: 0.85 },
  x: { zoom: 1.18 },
  c: { overview: true },
});

export function supportsWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

interface Press {
  readonly id: number;
  readonly claimed: boolean;
  samples: PointerSample[];
  last: { x: number; y: number };
}

/**
 * The 3D game shell (ROADMAP tasks 222–231): title screen, level map, in-scene guess, play with HUD and camera,
 * pause menu, results with replay, "How it works", settings and progress. Game rules and physics live in the game's
 * definition, which runs at a fixed step; its view only draws.
 */
export function Game3DPage<State>({ module, graphics }: { readonly module: GameModule3D<State>; readonly graphics?: boolean }) {
  const { definition, createView } = module;
  const entry = findArcadeGame(definition.id);
  const host = CAST[definition.host];
  const levelCount = definition.levels.length;
  const levelResults = useProgressStore((state) => state.levelResults);
  const hydrate = useProgressStore((state) => state.hydrate);
  const recordGameResult = useProgressStore((state) => state.recordGameResult);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  const progress = summarizeArcadeGame(levelResults, definition.id, levelCount);

  const [supported] = useState(() => graphics ?? supportsWebGL());
  const [settings, changeSettings] = usePlay3DSettings();
  const systemReduced = usePrefersReducedMotion();
  const reducedMotion = systemReduced || settings.calmMotion;
  const { engineRef, snapshot, start, pause: pauseEngine, resume: resumeEngine, apply: applyEngine } = useGame3DEngine(definition);

  const [screen, setScreen] = useState<Screen>("title");
  const [level, setLevel] = useState(0);
  const [showScience, setShowScience] = useState(false);
  const [overview, setOverview] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [lostTries, setLostTries] = useState<readonly number[]>(() => definition.levels.map(() => 0));
  const [resultsAtStart, setResultsAtStart] = useState<readonly GameResult[]>([]);
  /** Best score against par for each level finished in this visit. */
  const [card, setCard] = useState<Readonly<Record<number, number>>>({});
  const [fullscreen, setFullscreen] = useState(false);
  const [graphicsLost, setGraphicsLost] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const [assets, setAssets] = useState<ReadonlyMap<string, ArrayBuffer> | null>(() => (module.assets?.length ? null : new Map()));
  const [loaded, setLoaded] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [padOpen, setPadOpen] = useState(false);
  /** Set while playing a duel rather than a level. */
  const [match, setMatch] = useState<MatchSetup | null>(null);
  const [saved, setSaved] = useState<SavedMatch | null>(null);
  const loadSession = useProgressStore((state) => state.loadSession);
  const saveSession = useProgressStore((state) => state.saveSession);
  const deleteSession = useProgressStore((state) => state.deleteSession);
  const savedTurnRef = useRef<number | null>(null);
  const arenas = definition.match?.arenas.length ?? 0;
  useEffect(() => {
    if (!arenas) return;
    let cancelled = false;
    void loadSession(definition.id).then((session) => {
      const found = parseSavedMatch(session?.data, arenas);
      if (!cancelled && found && definition.restore?.(found.state)) setSaved(found);
    });
    return () => {
      cancelled = true;
    };
  }, [loadSession, definition, arenas]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<GameView<State> | null>(null);
  const parametersRef = useRef<Parameters3D>(initialParameters3D(0));
  const orbitRef = useRef<Orbit>(NO_ORBIT);
  const poseRef = useRef<CameraPose | null>(null);
  const pressRef = useRef<Press | null>(null);
  const touchesRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureIdRef = useRef(0);
  const soundRef = useRef(0);
  const toneRef = useRef(0);
  const fpsRef = useRef<HTMLElement>(null);
  const replayStartRef = useRef<number | null>(null);
  const recordedRef = useRef<string | null>(null);
  const [recorder] = useState(() => createReplayRecorder<State>());
  const [music] = useState(createMusicPlayer);
  const [autoQuality] = useState(() => createAutoQuality(typeof navigator === "undefined" ? {} : (navigator as Navigator & { deviceMemory?: number })));

  const game = snapshot.state.current;
  const verdict = snapshot.state.verdict;
  const finished = screen === "play" && snapshot.status === "completed";
  const paused = screen === "play" && snapshot.status === "paused";
  const won = finished && verdict.status === "won";
  const asksGuess = guessFor(definition, level);
  const goodGuess = isGoodGuess3D(definition, game, level, snapshot.parameters.guess);
  const levelStars = won && !match ? definition.stars(game, level, goodGuess) : 0;
  const lostNow = finished && !won && !match;
  const triesLost = (lostTries[level] ?? 0) + (lostNow ? 1 : 0);
  const newStickers = won && !match ? stickersFromWin(entry?.stickers ?? [], resultsAtStart, definition.id, level, levelCount, levelStars) : [];
  const cosmetics = definition.cosmetics ?? [];
  const chosen = chosenCosmetics(definition.id, cosmetics, settings, progress.totalStars);
  /** Changes when a different cosmetic is chosen, which rebuilds the view. */
  const cosmeticChoice = Object.values(chosen).map((item) => item.id).join("+");
  const score = won && !match ? definition.scorecard?.(game, level) : undefined;
  /** The scorecard including the hole just finished; it is kept when the player moves on. */
  const scores = score ? { ...card, [level]: Math.min(score.used - score.par, card[level] ?? Infinity) } : card;
  const replayable = definition.worthReplaying?.(game, level) === true;
  const turn = definition.checkpoint?.(game) ?? null;

  /** Everything the render loop reads, refreshed after each React render. */
  const live = useRef({ screen, level, overview, replaying, reducedMotion, settings, won, chosen });
  useEffect(() => {
    live.current = { screen, level, overview, replaying, reducedMotion, settings, won, chosen };
  });

  useEffect(() => {
    if (!module.assets?.length) return;
    let cancelled = false;
    loadAssets(module.assets, (fraction) => !cancelled && setLoaded(fraction))
      .then((files) => !cancelled && setAssets(files))
      .catch((error: unknown) => !cancelled && setViewError(error instanceof Error ? error.message : "The game files could not be downloaded."));
    return () => {
      cancelled = true;
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `attempt` asks for another download
  }, [module, attempt]);

  // The 3D view and its render loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !supported || !assets) return;
    let view: GameView<State>;
    try {
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- read from the live ref; `cosmeticChoice` rebuilds
      view = createView({ canvas, quality: live.current.settings.quality === "auto" ? autoQuality.level : live.current.settings.quality, cosmetics: live.current.chosen, assets });
    } catch (error) {
      queueMicrotask(() => setViewError(error instanceof Error ? error.message : "The 3D scene could not be created."));
      return;
    }
    viewRef.current = view;
    const resize = () => view.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
    resize();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    const onLost = (event: Event) => {
      event.preventDefault();
      engineRef.current?.pause();
      setGraphicsLost(true);
    };
    const onRestored = () => {
      setGraphicsLost(false);
      setAttempt((value) => value + 1);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    let frame = 0;
    let counted = 0;
    let countedSince: number | null = null;
    let previousTime: number | null = null;
    let animation = 0;
    let shownLevel = -1;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const engine = engineRef.current;
      if (!engine || document.visibilityState === "hidden") return;
      const now3d = live.current;
      const dt = previousTime === null ? 0 : Math.min(0.1, (now - previousTime) / 1000);
      previousTime = now;
      const current = engine.getSnapshot();
      const running = current.status === "running";
      if (!now3d.reducedMotion) animation += dt;
      const quality = now3d.settings.quality === "auto" ? (running ? autoQuality.frame(now) : autoQuality.level) : now3d.settings.quality;
      view.setQuality(quality);
      // The science view reports the measured frame rate, so it can be checked on a real device.
      countedSince ??= now;
      counted += 1;
      if (now - countedSince >= 1000) {
        if (fpsRef.current) fpsRef.current.textContent = `${Math.round((counted * 1000) / (now - countedSince))} fps · ${quality} quality`;
        counted = 0;
        countedSince = now;
      }

      let { previous, current: state } = current.state;
      let alpha = engine.getInterpolationAlpha();
      const playingLevel = current.parameters.level;
      const key = definition.replayKey?.(state);
      if (running && key !== undefined) recorder.record(state, key, current.state.time);
      if (current.status === "completed" && key !== undefined) recorder.record(state, key, current.state.time);
      if (now3d.replaying) {
        replayStartRef.current ??= now;
        const elapsed = (now - replayStartRef.current) / 1000;
        const past = recorder.at(elapsed);
        if (past) {
          previous = past;
          state = past;
          alpha = 1;
        }
        if (elapsed > recorder.seconds + 1.2) {
          replayStartRef.current = null;
          setReplaying(false);
        }
      }

      const mode: CameraMode = now3d.replaying
        ? "replay"
        : now3d.screen !== "play" || now3d.overview || (current.status !== "completed" && definition.focus(state, playingLevel).whole)
          ? "overview"
          : current.status === "completed" && now3d.won
            ? "celebrate"
            : definition.focus(state, playingLevel).moving
              ? "follow"
              : "aim";
      const framing = definition.framing(playingLevel);
      const aspect = canvas.clientHeight > 0 ? canvas.clientWidth / canvas.clientHeight : 16 / 9;
      const goal = cameraShot(mode, definition.focus(state, playingLevel), framing, orbitRef.current, aspect, now3d.reducedMotion ? 0 : animation);
      const fresh = shownLevel !== playingLevel;
      shownLevel = playingLevel;
      // The camera holds still while the player drags in the scene, or the aim would chase itself.
      if (!poseRef.current || fresh || !pressRef.current?.claimed) poseRef.current = approachPose(poseRef.current ?? goal, goal, dt, fresh || now3d.reducedMotion || !poseRef.current);
      const pose = poseRef.current;

      const asked = guessFor(definition, playingLevel);
      const answering = asked && current.parameters.guess && current.status === "completed" && !now3d.replaying;
      view.render({
        previous,
        current: state,
        alpha,
        level: playingLevel,
        camera: pose,
        time: animation,
        reducedMotion: now3d.reducedMotion,
        guess: current.parameters.guess,
        answer: answering ? asked.answer(state, playingLevel) : null,
        aimPath: now3d.screen === "play" && running ? (definition.aimPreview?.(state, playingLevel) ?? []) : [],
        scienceView: now3d.settings.scienceView,
        celebrating: current.status === "completed" && now3d.won && !now3d.replaying,
      });

      for (const sound of definition.sounds?.(current.state.current) ?? []) {
        if (sound.id <= soundRef.current) continue;
        soundRef.current = sound.id;
        const placed = sound.at ? placeSound(pose, sound.at) : { pan: 0, gain: 1 };
        playSound(sound.effect, { pan: placed.pan, gain: placed.gain * (sound.gain ?? 1) });
        if (sound.vibrate) vibrate(sound.vibrate, now3d.settings);
      }

      for (const tone of definition.tones?.(current.state.current) ?? []) {
        if (tone.id <= toneRef.current) continue;
        toneRef.current = tone.id;
        if (readAudioSettings().effects > 0) playTone({ frequency: tone.frequency, durationSeconds: tone.seconds, type: tone.type ?? "sine" });
      }

      const hint = hintRef.current;
      if (hint) {
        const spec = running ? definition.controlHint?.(state, playingLevel) : null;
        hint.hidden = !spec;
        if (spec) {
          const from = view.screenPoint(spec.from);
          const to = view.screenPoint(spec.to);
          // The hand slides from the first point to the second and starts again; it stays at the end if motion is calm.
          const t = now3d.reducedMotion ? 1 : Math.min(1, (animation % 1.8) / 1.2);
          hint.style.left = `${((from.x + (to.x - from.x) * t + 1) / 2) * 100}%`;
          hint.style.top = `${((1 - (from.y + (to.y - from.y) * t)) / 2) * 100}%`;
        }
      }
    };
    frame = requestAnimationFrame(draw);

    const onWheel = (event: WheelEvent) => {
      if (live.current.screen !== "play") return;
      event.preventDefault();
      orbitRef.current = turnOrbit(orbitRef.current, 0, 0, event.deltaY > 0 ? 1.1 : 0.9);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      canvas.removeEventListener("wheel", onWheel);
      view.dispose();
      viewRef.current = null;
    };
    // The view is rebuilt only for a new ball colour or after the graphics context returns; everything else is read live.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `attempt` asks for a rebuild
  }, [supported, assets, createView, cosmeticChoice, attempt, definition, autoQuality, engineRef, recorder]);

  const apply = (next: Parameters3D, reset = false) => {
    parametersRef.current = next;
    applyEngine(next, reset);
  };

  useEffect(() => {
    const stopWhenMuted = subscribeMuted((muted) => muted && music.stop());
    const onFullscreen = () => setFullscreen(shellRef.current !== null && document.fullscreenElement === shellRef.current);
    const onVisibility = () => document.visibilityState === "hidden" && music.stop();
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      music.stop();
      stopSpeaking();
      stopWhenMuted();
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [music]);

  /** Leaving a finished level counts a lost try towards "skip this level", or keeps its score. */
  const leaveLevel = () => {
    if (lostNow) setLostTries((tries) => tries.map((value, index) => (index === level ? value + 1 : value)));
    if (score) setCard(scores);
  };
  const stopReplay = () => {
    replayStartRef.current = null;
    setReplaying(false);
  };
  const showScreen = (next: Screen) => {
    leaveLevel();
    stopReplay();
    music.stop();
    setScreen(next);
  };
  const chooseLevel = (index: number) => {
    leaveLevel();
    stopReplay();
    music.stop();
    recorder.clear();
    setLevel(index);
    setShowScience(false);
    setOverview(definition.startsWide?.(index) ?? false);
    setMatch(null);
    setResultsAtStart(levelResults);
    soundRef.current = 0;
    toneRef.current = 0;
    gestureIdRef.current = 0;
    orbitRef.current = NO_ORBIT;
    poseRef.current = null;
    pressRef.current = null;
    apply(initialParameters3D(index), true);
    setScreen("intro");
  };
  /** Starts a duel, new or saved, and goes straight to playing it. */
  const startMatch = (setup: MatchSetup, restore?: unknown) => {
    leaveLevel();
    stopReplay();
    recorder.clear();
    setLevel(0);
    setMatch(setup);
    setSaved(null);
    setShowScience(false);
    setOverview(false);
    gestureIdRef.current = 0;
    orbitRef.current = NO_ORBIT;
    poseRef.current = null;
    pressRef.current = null;
    savedTurnRef.current = null;
    const state = restore === undefined ? undefined : definition.restore?.(restore);
    // Sounds already heard in a saved match are not played again.
    soundRef.current = state ? (definition.sounds?.(state).at(-1)?.id ?? 0) : 0;
    apply({ ...initialParameters3D(0, null, setup), restore: state ?? undefined }, true);
    setScreen("play");
    start();
    music.start(definition.music);
    blurActive();
  };
  const restartMatch = () => match && startMatch(match);

  // An unfinished match is saved at the start of every turn.
  useEffect(() => {
    if (!match || screen !== "play" || turn === null || finished || savedTurnRef.current === turn) return;
    if (snapshot.parameters.match !== match) return;
    savedTurnRef.current = turn;
    void saveSession(definition.id, { version: 1, match, state: snapshot.state.current } satisfies SavedMatch);
  }, [match, screen, turn, finished, snapshot, saveSession, definition.id]);

  /** One tap from the title to playing: the level's goal is shown on the way, with "Go". */
  const nextPlayableLevel = () => {
    const open = progress.won.findIndex((done, index) => !done && progress.unlocked[index]);
    return open === -1 ? 0 : open;
  };
  const go = () => {
    playSound("tap");
    orbitRef.current = NO_ORBIT;
    setScreen("play");
    start();
    music.start(definition.music);
    blurActive();
  };
  const pause = () => {
    pauseEngine();
    music.stop();
  };
  const resume = () => {
    resumeEngine();
    music.start(definition.music);
    blurActive();
  };

  useEffect(() => {
    if (!finished) {
      recordedRef.current = null;
      return;
    }
    const key = `${snapshot.parameters.level}:${snapshot.timeSeconds}`;
    if (recordedRef.current === key) return;
    recordedRef.current = key;
    music.stop();
    if (match) {
      playSound(verdict.status === "won" ? "win" : "lose");
      if (match.opponent === "computer") addResult(definition.id, match.skill, verdict.status === "won");
      void deleteSession(definition.id);
      return;
    }
    if (verdict.status !== "won") {
      playSound("lose");
      return;
    }
    void recordLevelWin(recordGameResult, levelResults, definition.id, level, levelCount, levelStars, timestamp());
  }, [finished, verdict.status, snapshot, level, levelStars, levelCount, levelResults, definition, recordGameResult, music, match, deleteSession]);

  useEffect(() => {
    if ((screen === "play" && !finished && !paused) || replaying) return;
    shellRef.current?.querySelector<HTMLButtonElement>(".arcade-button--go, .arcade-map__node:not(:disabled)")?.focus({ preventScroll: screen === "title" });
  }, [screen, finished, paused, replaying]);

  const press = (id: string) => {
    const current = parametersRef.current;
    apply({ ...current, presses: { ...current.presses, [id]: (current.presses[id] ?? 0) + 1 } });
  };
  const hold = (id: string, down: boolean) => {
    const current = parametersRef.current;
    const held = new Set(current.held);
    if (down) held.add(id);
    else held.delete(id);
    if (held.size !== current.held.length) apply({ ...current, held: [...held] });
  };
  const placeGuess = (point: PlanPoint) => {
    apply({ ...parametersRef.current, guess: point });
    playSound("pop");
  };

  const keyHandler = useRef<(event: KeyboardEvent, down: boolean) => void>(() => undefined);
  useEffect(() => {
    keyHandler.current = (event, down) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, select, textarea, [contenteditable='true']")) return;
      if (target?.closest("button, a") && (event.key === "Enter" || event.key === " ")) return;
      const camera = CAMERA_KEYS[event.key.toLowerCase()];
      if (down && camera && (screen === "play" || screen === "intro") && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        if (camera.overview) setOverview((value) => !value);
        else orbitRef.current = turnOrbit(orbitRef.current, camera.yaw ?? 0, 0, camera.zoom ?? 1);
        return;
      }
      const asked = guessFor(definition, level);
      if (screen === "intro" && asked && down && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const from = parametersRef.current.guess ?? asked.start(level);
        const dx = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
        const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        // Arrow keys move the marker as seen on screen: the overview looks along −y on wide screens, +x on tall ones.
        const canvas = canvasRef.current;
        const tall = canvas !== null && canvas.clientHeight > canvas.clientWidth;
        placeGuess({ x: from.x + (tall ? -dy : dx) * GUESS_KEY_STEP, y: from.y + (tall ? dx : dy) * GUESS_KEY_STEP });
        return;
      }
      if (screen !== "play") return;
      if (down && (event.key === "Escape" || event.key === "p" || event.key === "P")) {
        event.preventDefault();
        if (snapshot.status === "running") pause();
        else if (snapshot.status === "paused") resume();
        return;
      }
      if (snapshot.status !== "running") return;
      const action = definition.actions.find((candidate) => candidate.keys.includes(event.key));
      if (!action) return;
      event.preventDefault();
      if (action.hold) hold(action.id, down);
      // Holding a key repeats it for fine adjustments; Space and Enter fire once.
      else if (down && !(event.repeat && (event.key === " " || event.key === "Enter"))) press(action.id);
    };
  });
  useEffect(() => {
    const down = (event: KeyboardEvent) => keyHandler.current(event, true);
    const up = (event: KeyboardEvent) => keyHandler.current(event, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [keyHandler]);

  const groundAt = (x: number, y: number): PlanPoint | null => {
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    return viewRef.current?.groundPoint(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2) ?? null;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.target !== canvasRef.current || (screen !== "play" && screen !== "intro") || replaying) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    touchesRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pressRef.current) return;
    const ground = groundAt(event.clientX, event.clientY);
    const claimed = screen === "play" && snapshot.status === "running" && ground !== null && definition.claimsPointer(engineRef.current?.getSnapshot().state.current ?? game, ground);
    pressRef.current = { id: event.pointerId, claimed, samples: [{ x: event.clientX, y: event.clientY, time: event.timeStamp }], last: { x: event.clientX, y: event.clientY } };
    if (claimed) {
      const current = parametersRef.current;
      apply({ ...current, pointer: { ground, down: true, claimed: true }, presses: { ...current.presses, [POINTER_DOWN]: (current.presses[POINTER_DOWN] ?? 0) + 1 } });
    }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const touches = touchesRef.current;
    const before = touches.get(event.pointerId);
    if (!before) return;
    // Two fingers pinch to zoom.
    const other = [...touches.entries()].find(([id]) => id !== event.pointerId)?.[1];
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = pressRef.current;
    if (other && !active?.claimed) {
      const was = Math.hypot(before.x - other.x, before.y - other.y);
      const is = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (is > 0) orbitRef.current = turnOrbit(orbitRef.current, 0, 0, was / is);
      return;
    }
    if (!active || active.id !== event.pointerId) return;
    active.samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
    if (active.claimed) apply({ ...parametersRef.current, pointer: { ground: groundAt(event.clientX, event.clientY), down: true, claimed: true } });
    else orbitRef.current = turnOrbit(orbitRef.current, (event.clientX - active.last.x) * 0.006, (event.clientY - active.last.y) * 0.004);
    active.last = { x: event.clientX, y: event.clientY };
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    touchesRef.current.delete(event.pointerId);
    const active = pressRef.current;
    if (!active || active.id !== event.pointerId) return;
    pressRef.current = null;
    const cancelled = event.type === "pointercancel";
    active.samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
    const gesture = cancelled ? null : classifyGesture(active.samples);
    if (active.claimed) {
      const current = parametersRef.current;
      gestureIdRef.current += 1;
      apply({
        ...current,
        // A cancelled press has no ground point, so nothing is launched.
        pointer: { ground: cancelled ? null : groundAt(event.clientX, event.clientY), down: false, claimed: true },
        gesture: gesture ? { id: gestureIdRef.current, value: gesture } : current.gesture,
        presses: { ...current.presses, [POINTER_UP]: (current.presses[POINTER_UP] ?? 0) + 1 },
      });
    } else if (gesture?.kind === "tap") {
      const ground = groundAt(event.clientX, event.clientY);
      if (!ground) return;
      if (screen === "intro" && guessFor(definition, level)) placeGuess(ground);
      else if (screen === "play" && snapshot.status === "running") {
        const current = parametersRef.current;
        apply({ ...current, pointer: { ground, down: false, claimed: false }, presses: { ...current.presses, [POINTER_TAP]: (current.presses[POINTER_TAP] ?? 0) + 1 } });
      }
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void shellRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  if (!supported) return <GraphicsUnavailable title={definition.title} />;

  const hud = definition.hud(game, level);
  const currentLevel = definition.levels[level];
  const pad = definition.pad?.(game) ?? null;
  const touchActions = definition.actions.filter((action) => action.touchButton && definition.available?.(game, action.id) !== false);
  const cardLevels = Object.values(scores);
  const overPar = cardLevels.reduce((sum, value) => sum + value, 0);
  const roundText = cardLevels.length > 0 ? `This visit: ${overPar === 0 ? "level par" : `${Math.abs(overPar)} ${overPar < 0 ? "under" : "over"} par`} over ${cardLevels.length} ${cardLevels.length === 1 ? "hole" : "holes"}.` : null;
  const settingsPanel = <GameSettings3D cosmetics={cosmetics} gameId={definition.id} onChange={changeSettings} settings={settings} stars={progress.totalStars} />;
  const science = <HowItWorks assumptions={definition.science.assumptions} formula={definition.science.formula} idea={definition.science.idea} items={definition.science.explain(game, level)} />;

  return (
    <div className="arcade-page play3d">
      <p className="arcade-page__crumbs">
        <AppLink className="text-link" to="/games">Games</AppLink> · {definition.title}
      </p>
      {/* The title screen shows its own heading; during play the page still needs one for screen readers. */}
      {screen !== "title" && <h1 className="visually-hidden">{definition.title}</h1>}
      <div className={`arcade-shell${fullscreen ? " arcade-shell--fullscreen" : ""}${screen === "title" ? "" : " arcade-shell--active"}`} ref={shellRef}>
        <div
          aria-describedby="play3d-description play3d-help"
          aria-label={`${definition.title} stage`}
          aria-roledescription="game stage"
          className={`play3d-stage${screen === "play" ? " play3d-stage--playing" : screen === "intro" || screen === "match" ? " play3d-stage--intro" : ""}`}
          role="group"
        >
          <div className="play3d-scene" onPointerCancel={onPointerEnd} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd}>
            <canvas aria-hidden="true" className="play3d-canvas" ref={canvasRef} />
            <div aria-hidden="true" className="play3d-hint-hand" hidden ref={hintRef}>👆</div>
          </div>

          {screen === "play" && !finished && (
            <div className="arcade-hud">
              <span className="arcade-hud__pill">{match ? "Match" : `Level ${level + 1} · ${currentLevel?.title}`}</span>
              {hud.goal && <span className="arcade-hud__pill">{hud.goal.label} {hud.goal.done} / {hud.goal.total}</span>}
              {definition.pills?.(game, level).map((text) => <span className="arcade-hud__pill" key={text}>{text}</span>)}
              {hud.lives !== undefined && (
                <span aria-label={`${hud.lives} of ${hud.maxLives ?? hud.lives} tries left`} className="arcade-hud__pill" role="img">
                  <span aria-hidden="true">{"♥".repeat(Math.max(0, hud.lives))}<span className="arcade-hud__lost">{"♡".repeat(Math.max(0, (hud.maxLives ?? hud.lives) - hud.lives))}</span></span>
                </span>
              )}
              {hud.meter && (
                <span className="arcade-hud__pill arcade-hud__meter">
                  {hud.meter.label}
                  <span aria-hidden="true" className="arcade-hud__bar"><span style={{ width: `${Math.round(Math.min(1, Math.max(0, hud.meter.value)) * 100)}%` }} /></span>
                  {hud.meter.text}
                </span>
              )}
              {!definition.fixedCamera && <button aria-pressed={overview} className="play3d-hud-button" onClick={() => setOverview((value) => !value)} type="button">{definition.overviewLabel ?? "Whole course"}</button>}
              <button aria-pressed={settings.scienceView} className="play3d-hud-button" onClick={() => changeSettings({ scienceView: !settings.scienceView })} type="button">Science view</button>
              <button aria-label="Pause" className="arcade-hud__pause" onClick={() => (paused ? resume() : pause())} type="button">
                <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
              </button>
            </div>
          )}

          {screen === "play" && !finished && !paused && settings.scienceView && (
            <aside aria-label="Science view" className="play3d-science">
              <dl>
                {definition.scienceView(game, level).map((item) => (
                  <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>
                ))}
                <div><dt>Frame rate</dt><dd ref={fpsRef}>measuring…</dd></div>
              </dl>
            </aside>
          )}

          {screen === "play" && !finished && !paused && (
            <div className="play3d-bottom">
              {definition.controlHint?.(game, level) && <p className="play3d-hint-text">{definition.controlHint(game, level)!.text}</p>}
              {/* The game's message in words; the same text is announced to screen readers. */}
              {definition.checkpoint && !definition.controlHint?.(game, level) && <p aria-hidden="true" className="play3d-message">{verdict.message}</p>}
              {pad && (
                <div aria-label={`${pad.label}: ${pad.text}`} className="play3d-pad" role="group">
                  {/* Folded away until wanted, so it does not cover the scene. */}
                  <button aria-expanded={padOpen} className="play3d-hud-button" onClick={() => setPadOpen((open) => !open)} type="button">{pad.label}: {pad.text}</button>
                  {padOpen && (
                    <div className="play3d-pad__grid">
                      {(["up", "left", "center", "right", "down"] as const).map((way) => (
                        <button aria-label={way === "center" ? `${pad.label}: centre` : `${pad.label}: ${way}`} className={`play3d-pad__button play3d-pad__button--${way}`} key={way} onClick={() => press(pad.actions[way])} type="button">
                          <span aria-hidden="true">{{ up: "▲", left: "◀", center: "○", right: "▶", down: "▼" }[way]}</span>
                        </button>
                      ))}
                      <span aria-hidden="true" className="play3d-pad__ball"><span style={{ left: `${50 + pad.x * 45}%`, top: `${50 - pad.y * 45}%` }} /></span>
                    </div>
                  )}
                </div>
              )}
              <div className="play3d-touch">
                {touchActions.map((action) => (
                  <button
                    className="arcade-touch__button play3d-touch__button"
                    key={action.id}
                    {...(action.hold
                      ? { onPointerDown: () => hold(action.id, true), onPointerUp: () => hold(action.id, false), onPointerCancel: () => hold(action.id, false), onPointerLeave: () => hold(action.id, false) }
                      : { onClick: () => press(action.id) })}
                    type="button"
                  >
                    {definition.actionLabel?.(game, action.id) ?? action.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {screen === "title" && (
            <div aria-labelledby="play3d-title" className="arcade-overlay arcade-overlay--title" role="region">
              <div className="arcade-host">
                <CastPortrait id={definition.host} mood="happy" size={96} />
                <p className="arcade-bubble"><strong>{host.name}:</strong> {entry?.tagline ?? host.hello}</p>
              </div>
              <h1 className="arcade-title" id="play3d-title">{definition.title}</h1>
              <p className="arcade-overlay__lead">{definition.howToPlay}</p>
              <p className="arcade-overlay__stars"><span aria-hidden="true">★</span> {progress.totalStars} of {progress.maxStars} stars · {progress.levelsWon} of {levelCount} levels won</p>
              {roundText && <p className="arcade-overlay__stars">{roundText}</p>}
              <div className="arcade-panel__actions">
                <button className="arcade-button arcade-button--go" disabled={!assets} onClick={() => chooseLevel(nextPlayableLevel())} type="button">
                  {progress.levelsWon > 0 ? `Play level ${nextPlayableLevel() + 1}` : "Play"}
                </button>
                <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                {definition.match && <button className="arcade-button" disabled={!assets} onClick={() => showScreen("match")} type="button">Play a match</button>}
                {saved && <button className="arcade-button" disabled={!assets} onClick={() => startMatch(saved.match, saved.state)} type="button">Resume match</button>}
                <ReadAloudButton text={`${definition.title}. ${entry?.tagline ?? ""} ${definition.howToPlay}`} />
              </div>
              {!assets && !viewError && <p role="status">Downloading the game: {Math.round(loaded * 100)}% <progress max={1} value={loaded} /></p>}
            </div>
          )}

          {screen === "map" && (
            <div className="arcade-overlay">
              <LevelMap current={level} levels={definition.levels} onChoose={chooseLevel} onClose={() => setScreen("title")} progress={progress} />
            </div>
          )}

          {paused && (
            <div className="arcade-overlay">
              <div aria-labelledby="play3d-pause-title" className="arcade-panel" role="dialog">
                <div className="arcade-panel__header"><h2 id="play3d-pause-title">Paused</h2></div>
                <div className="arcade-panel__actions">
                  <button className="arcade-button arcade-button--go" onClick={resume} type="button">Resume</button>
                  {match ? (
                    <>
                      <button className="arcade-button" onClick={restartMatch} type="button">Restart match</button>
                      <button className="arcade-button" onClick={() => showScreen("title")} type="button">Leave match</button>
                    </>
                  ) : (
                    <>
                      <button className="arcade-button" onClick={() => chooseLevel(level)} type="button">Restart level</button>
                      <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                    </>
                  )}
                  <button aria-expanded={showScience} className="arcade-button" onClick={() => setShowScience((open) => !open)} type="button">How it works</button>
                  <AppLink className="arcade-button arcade-button--quiet" to="/games">All games</AppLink>
                </div>
                {showScience && science}
                {settingsPanel}
              </div>
            </div>
          )}

          {finished && !replaying && match && (
            <div className="arcade-overlay arcade-overlay--results play3d-results">
              <div aria-labelledby="play3d-match-over" className="arcade-panel arcade-panel--result" role="dialog">
                <h2 id="play3d-match-over">Match over</h2>
                <p role="status">{verdict.message}</p>
                <div className="arcade-panel__actions">
                  <button className="arcade-button arcade-button--go" onClick={restartMatch} type="button">Rematch</button>
                  <button className="arcade-button" onClick={() => showScreen("match")} type="button">New match</button>
                  <button className="arcade-button" onClick={() => showScreen("title")} type="button">Title screen</button>
                  <button aria-expanded={showScience} className="arcade-button arcade-button--quiet" onClick={() => setShowScience((open) => !open)} type="button">How it works</button>
                </div>
                {showScience && science}
              </div>
            </div>
          )}

          {finished && !replaying && !match && (
            <div className="arcade-overlay arcade-overlay--results play3d-results">
              <div aria-labelledby="play3d-result-title" className={`arcade-panel arcade-panel--result${won ? " arcade-panel--won" : ""}`} role="dialog">
                <div className="arcade-host">
                  <CastPortrait id={definition.host} mood={won ? "happy" : "oops"} size={72} />
                  <p className="arcade-bubble"><strong>{host.name}:</strong> {won ? host.cheer : host.oops}</p>
                </div>
                <h2 id="play3d-result-title">{won ? "Level complete!" : "Not this time"}</h2>
                <p role="status">{verdict.message}</p>
                {won && (
                  <p className="arcade-result__stars">
                    <StarRating max={3} stars={levelStars} />
                    {asksGuess && snapshot.parameters.guess && <span>{goodGuess ? " Bonus star for a great guess!" : " Your guess was a little off: the diamond shows the real spot."}</span>}
                  </p>
                )}
                {won && roundText && <p>{roundText}</p>}
                {newStickers.length > 0 && <p className="arcade-result__sticker" role="status">New sticker{newStickers.length > 1 ? "s" : ""}: {newStickers.map((sticker) => sticker.title).join(", ")}! See your album in Profile.</p>}
                {lostNow && triesLost >= 2 && <p><strong>Hint:</strong> {definition.hint?.(level) ?? definition.science.idea}</p>}
                <div className="arcade-panel__actions">
                  {won && level < levelCount - 1 && <button className="arcade-button arcade-button--go" onClick={() => chooseLevel(level + 1)} type="button">Next level</button>}
                  <button className={`arcade-button${won ? "" : " arcade-button--go"}`} onClick={() => chooseLevel(level)} type="button">{won ? "Play again" : "Try again"}</button>
                  {replayable && <button className="arcade-button" onClick={() => { replayStartRef.current = null; setReplaying(true); }} type="button">Watch replay</button>}
                  {!won && canSkipLevel(triesLost, level, levelCount) && (
                    <button className="arcade-button" onClick={() => { void recordGameResult(levelRecord(definition.id, level, levelCount, 0, timestamp())); chooseLevel(level + 1); }} type="button">Skip this level</button>
                  )}
                  <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                  <button aria-expanded={showScience} className="arcade-button arcade-button--quiet" onClick={() => setShowScience((open) => !open)} type="button">How it works</button>
                </div>
                {showScience && science}
              </div>
            </div>
          )}

          {replaying && (
            <div className="play3d-bottom">
              <p className="play3d-hint-text" role="status">Replay</p>
              <button className="arcade-button" onClick={stopReplay} type="button">Skip replay</button>
            </div>
          )}

          {(graphicsLost || viewError) && (
            <div className="arcade-overlay">
              <div className="arcade-panel" role="alert">
                <h2>{viewError ? "The 3D scene stopped" : "Graphics paused"}</h2>
                <p>{viewError ?? "The device took the graphics away for a moment. The game is paused and will come back by itself."}</p>
                {viewError && <button className="arcade-button arcade-button--go" onClick={() => { setViewError(null); setAttempt((value) => value + 1); }} type="button">Try again</button>}
              </div>
            </div>
          )}
        </div>

        {screen === "match" && definition.match && (
          <MatchSetupScreen arenas={definition.match.arenas} gameId={definition.id} initial={match ?? { opponent: "computer", skill: "easy", arena: 0 }} onBack={() => showScreen("title")} onStart={(setup) => startMatch(setup)} summary={definition.match.summary} />
        )}

        {/* Under the stage, not over it: the whole course stays visible and tappable for the guess. */}
        {screen === "intro" && currentLevel && (
          <div aria-labelledby="play3d-level-title" className="arcade-panel play3d-banner" role="region">
            <div className="arcade-banner__text">
              <p className="arcade-banner__eyebrow">Level {level + 1} of {levelCount}</p>
              <h2 id="play3d-level-title">{currentLevel.title}</h2>
              <p>{currentLevel.goal}</p>
              {asksGuess && (
                <p className="arcade-banner__guess">
                  <strong>Guess first (optional):</strong> {asksGuess.prompt}{" "}
                  {snapshot.parameters.guess ? "Guess placed! Tap again to move it." : "(Arrow keys work too.)"}
                </p>
              )}
            </div>
            {/* A wide, flat stage is small on an upright phone (PRD §5.4). Shown there only, and never in the way. */}
            {definition.fixedCamera && <RotateHint />}
            <div className="arcade-panel__actions">
              <button className="arcade-button arcade-button--go" onClick={go} type="button">{asksGuess && !snapshot.parameters.guess ? "Go without a guess" : "Go!"}</button>
              <button className="arcade-button arcade-button--quiet" onClick={() => showScreen("map")} type="button">Levels</button>
              <ReadAloudButton text={`${currentLevel.title}. ${currentLevel.goal} ${asksGuess?.prompt ?? ""}`} />
            </div>
          </div>
        )}

        <div className="arcade-toolbar">
          <button className="arcade-button arcade-button--quiet" onClick={toggleFullscreen} type="button">{fullscreen ? "Exit full screen" : "Full screen"}</button>
          <AppLink className="arcade-button arcade-button--quiet" to="/games">All games</AppLink>
        </div>
      </div>

      <p className="visually-hidden" id="play3d-help">{definition.howToPlay} Q and E turn the camera, Z and X zoom, C shows the whole course. Press Escape or P to pause.</p>
      <p className="visually-hidden" id="play3d-description">{definition.describe(game, level)}</p>
      <p aria-live="polite" className="visually-hidden">{screen === "play" && snapshot.status === "running" ? verdict.message : ""}</p>
      {reducedMotion && <p className="arcade-page__note">Calm motion is on: the camera cuts instead of flying and there are no particle effects. The physics is the same.</p>}
      <p className="arcade-page__note"><strong>The physics:</strong> {definition.science.idea}</p>
    </div>
  );
}
