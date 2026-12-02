import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { findArcadeGame } from "../../data/games/arcadeCatalog";
import { useSimulationCanvas } from "../../hooks/useSimulationCanvas";
import { createMusicPlayer, playSound, readAudioSettings } from "../../services/audio/arcadeAudio";
import { playTone } from "../../services/audio/tonePlayer";
import { stopSpeaking } from "../../services/audio/speech";
import { subscribeMuted } from "../../services/audio/tonePlayer";
import type { SimulationSnapshot } from "../../simulation/engine";
import { useProgressStore } from "../../store/progressStore";
import type { GameDifficulty, GameResult } from "../../types/progress";
import { StarRating } from "../components/StarRating";
import {
  canSkipLevel,
  isStickerEarned,
  levelResultId,
  summarizeArcadeGame,
  type StickerDefinition,
} from "../progression/arcadeProgress";
import { CastPortrait } from "./art/ArtSvg";
import { artDetail, setArtDetail } from "./art/detail";
import { themeOf } from "./art/themes";
import { arcadeInput, createArcadeModel, initialArcadeParameters, isGoodGuess } from "./arcadeModel";
import { HowItWorks, LevelMap, ReadAloudButton, SoundSettings } from "./ArcadeScreens";
import {
  POINTER_DOWN,
  POINTER_UP,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  type ArcadeEngineState,
  type ArcadeGameDefinition,
  type ArcadeParameters,
  type ArcadePoint,
} from "./arcadeTypes";
import { CAST } from "./cast";
import { createFrameMonitor, initialDetail } from "./frameMonitor";

type Screen = "title" | "map" | "intro" | "play";

const GUESS_KEY_STEP = 20;
/** The clock, kept outside the component so render stays pure. */
const timestamp = () => new Date().toISOString();
const blurActive = () => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined);
const FORM_CONTROLS = "input, select, textarea, [contenteditable='true']";

function difficultyOf(level: number, count: number): GameDifficulty {
  const third = level / Math.max(1, count);
  return third < 1 / 3 ? "Beginner" : third < 2 / 3 ? "Intermediate" : "Advanced";
}

function drawMarker(context: CanvasRenderingContext2D, point: ArcadePoint, label: string, colour: string, plate: string, text: string): void {
  context.save();
  context.setLineDash([6, 5]);
  context.lineWidth = 3;
  context.strokeStyle = colour;
  context.beginPath();
  context.arc(point.x, point.y, 18, 0, 2 * Math.PI);
  context.stroke();
  context.setLineDash([]);
  context.beginPath();
  context.moveTo(point.x - 7, point.y);
  context.lineTo(point.x + 7, point.y);
  context.moveTo(point.x, point.y - 7);
  context.lineTo(point.x, point.y + 7);
  context.stroke();
  context.font = "700 14px 'DM Sans', 'Segoe UI', sans-serif";
  const width = context.measureText(label).width + 14;
  context.fillStyle = plate;
  context.beginPath();
  context.roundRect(point.x - width / 2, point.y - 46, width, 22, 11);
  context.fill();
  context.fillStyle = text;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, point.x, point.y - 35);
  context.restore();
}

function drawStage<State>(
  canvas: HTMLCanvasElement,
  snapshot: SimulationSnapshot<ArcadeEngineState<State>, ArcadeParameters>,
  definition: ArcadeGameDefinition<State>,
  reducedMotion: boolean,
  lowDetail: boolean,
): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) {
    return;
  }
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  // Low detail draws one canvas pixel per CSS pixel: a phone with a 3× screen fills 9× fewer pixels.
  const ratio = lowDetail ? 1 : window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
  context.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
  context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  const { game, time } = snapshot.state;
  const level = snapshot.parameters.level;
  definition.draw(context, game, arcadeInput(snapshot.parameters), { time, reducedMotion }, level);
  const theme = themeOf(definition.theme);
  const guess = snapshot.parameters.guess;
  if (guess) {
    drawMarker(context, guess, "Your guess", "#ffffff", theme.labelPlate, theme.labelText);
  }
  // Once the level is over, show where the guess should have gone.
  if (snapshot.status === "completed" && guess && definition.guess) {
    drawMarker(context, definition.guess.answer(game, level), "Real spot", "#ffd23f", "#1d2440", "#ffffff");
  }
}

/**
 * The arcade shell (ROADMAP task 170): a full-width 16:9 stage with a title screen, a level
 * map, a guess before each level, an in-stage HUD, a pause menu, a results screen and the
 * "How it works" panel. Physics runs in the game's pure step function at a fixed time step
 * on SimulationEngine; rendering happens on animation frames outside React.
 */
export function ArcadeGamePage<State>({ definition }: { readonly definition: ArcadeGameDefinition<State> }) {
  const entry = findArcadeGame(definition.id);
  const host = CAST[definition.host];
  const theme = themeOf(definition.theme);
  const inRouter = useInRouterContext();
  const model = useMemo(() => createArcadeModel(definition), [definition]);
  const levelResults = useProgressStore((state) => state.levelResults);
  const hydrate = useProgressStore((state) => state.hydrate);
  const recordGameResult = useProgressStore((state) => state.recordGameResult);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  const levelCount = definition.levels.length;
  const progress = summarizeArcadeGame(levelResults, definition.id, levelCount);

  const [screen, setScreen] = useState<Screen>("title");
  const [level, setLevel] = useState(0);
  const [showScience, setShowScience] = useState(false);
  /** Lost tries in a row per level, counted when the learner leaves a lost level. */
  const [lostTries, setLostTries] = useState<readonly number[]>(() => definition.levels.map(() => 0));
  /** Level results when the current level began, to tell which stickers a win adds. */
  const [resultsAtStart, setResultsAtStart] = useState<readonly GameResult[]>([]);
  const [fullscreen, setFullscreen] = useState(false);

  const parametersRef = useRef<ArcadeParameters>(initialArcadeParameters(0));
  const reducedMotionRef = useRef(false);
  const runningRef = useRef(false);
  const [frames] = useState(() => createFrameMonitor(artDetail() === "low" ? "low" : initialDetail(typeof navigator === "undefined" ? {} : (navigator as Navigator & { deviceMemory?: number }))));
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [music] = useState(createMusicPlayer);
  const recordedRef = useRef<string | null>(null);
  const lastSoundRef = useRef(0);
  const lastToneRef = useRef(0);

  const initialSnapshot = useMemo(() => {
    const parameters = initialArcadeParameters(0);
    return { state: model.createInitialState(parameters), parameters, status: "ready" as const, timeSeconds: 0, droppedTimeSeconds: 0, error: null };
  }, [model]);

  const simulation = useSimulationCanvas({
    model,
    initialParameters: initialSnapshot.parameters,
    initialSnapshot,
    engineOptions: {
      fixedTimeStepSeconds: definition.timing.fixedTimeStepSeconds,
      timeScale: definition.timing.timeScale ?? 1,
      maxFrameDeltaSeconds: 0.1,
      maxSubSteps: 64,
    },
    reducedMotionIntervalSeconds: 0.2,
    draw: (canvas, current) => {
      // Watch how fast frames really come while the level runs (not under reduced motion, which redraws slowly
      // on purpose) and drop to low detail for good if this device cannot keep up.
      if (runningRef.current && !reducedMotionRef.current && frames.frame(performance.now()) === "low" && artDetail() !== "low") setArtDetail("low");
      drawStage(canvas, current, definition, reducedMotionRef.current, frames.level === "low");
      for (const event of definition.sounds?.(current.state.game) ?? []) {
        if (event.id > lastSoundRef.current) {
          lastSoundRef.current = event.id;
          playSound(event.effect);
        }
      }
      for (const tone of definition.tones?.(current.state.game) ?? []) {
        if (tone.id > lastToneRef.current) {
          lastToneRef.current = tone.id;
          if (readAudioSettings().effects > 0) playTone({ frequency: tone.frequency, durationSeconds: tone.seconds, type: tone.type ?? "sine" });
        }
      }
    },
  });
  const { canvasRef, canvasError, snapshot, reducedMotion, start, pause: pauseEngine, resume: resumeEngine, setParameters } = simulation;
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    runningRef.current = snapshot.status === "running";
  }, [snapshot.status]);
  useEffect(() => {
    if (frames.level === "low") setArtDetail("low");
  }, [frames]);

  const game = snapshot.state.game;
  const verdict = snapshot.state.verdict;
  const finished = screen === "play" && snapshot.status === "completed";
  const paused = screen === "play" && snapshot.status === "paused";
  const won = finished && verdict.status === "won";
  const goodGuess = isGoodGuess(definition, game, level, snapshot.parameters.guess);
  const levelStars = won ? definition.stars(game, level, goodGuess) : 0;
  const lostNow = finished && !won;
  const triesLost = (lostTries[level] ?? 0) + (lostNow ? 1 : 0);
  const newStickers: readonly StickerDefinition[] = (() => {
    if (!won) return [];
    const before = summarizeArcadeGame(resultsAtStart, definition.id, levelCount);
    const after = summarizeArcadeGame(
      [...resultsAtStart, { gameId: levelResultId(definition.id, level), score: 0, difficulty: "Beginner", completionStatus: "completed", completedAt: "1970-01-01T00:00:00.000Z", stars: levelStars, maxStars: 3 }],
      definition.id,
      levelCount,
    );
    return (entry?.stickers ?? []).filter((sticker) => isStickerEarned(sticker.rule, after) && !isStickerEarned(sticker.rule, before));
  })();

  const apply = (next: ArcadeParameters, reset = false) => {
    parametersRef.current = next;
    setParameters(next, reset);
  };

  const stopMusic = () => music.stop();
  useEffect(() => {
    const stopWhenMuted = subscribeMuted((muted) => muted && music.stop());
    const onFullscreen = () => setFullscreen(document.fullscreenElement === shellRef.current && shellRef.current !== null);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      music.stop();
      stopSpeaking();
      stopWhenMuted();
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [music]);

  /** Leaving a lost level counts one lost try towards "skip this level". */
  const countLoss = () => {
    if (lostNow) {
      setLostTries((tries) => tries.map((value, index) => (index === level ? value + 1 : value)));
    }
  };

  const showScreen = (next: Screen) => {
    countLoss();
    stopMusic();
    setScreen(next);
  };

  const chooseLevel = (index: number) => {
    countLoss();
    stopMusic();
    setLevel(index);
    setShowScience(false);
    setResultsAtStart(levelResults);
    lastSoundRef.current = 0;
    lastToneRef.current = 0;
    apply(initialArcadeParameters(index), true);
    setScreen("intro");
  };

  const go = () => {
    playSound("tap");
    setScreen("play");
    start();
    music.start(definition.music);
    // Keys are read on the window; drop focus from the Go button so Space cannot press it again.
    blurActive();
  };

  const pause = () => {
    pauseEngine();
    stopMusic();
  };
  const resume = () => {
    resumeEngine();
    music.start(definition.music);
    blurActive();
  };

  const nextPlayableLevel = () => {
    const firstOpenUnwon = progress.won.findIndex((done, index) => !done && progress.unlocked[index]);
    return firstOpenUnwon === -1 ? 0 : firstOpenUnwon;
  };

  // Record the result once when a level ends: a win saves the level (and the whole game
  // once every level is won); a loss counts a try towards "skip this level".
  useEffect(() => {
    if (!finished) {
      recordedRef.current = null;
      return;
    }
    const key = `${snapshot.parameters.level}:${snapshot.timeSeconds}`;
    if (recordedRef.current === key) {
      return;
    }
    recordedRef.current = key;
    music.stop();
    if (verdict.status !== "won") {
      playSound("lose");
      return;
    }
    playSound("win");
    const completedAt = timestamp();
    const result: GameResult = {
      gameId: levelResultId(definition.id, level),
      score: levelStars * 100,
      difficulty: difficultyOf(level, levelCount),
      completionStatus: "completed",
      completedAt,
      stars: levelStars,
      maxStars: 3,
    };
    const after = summarizeArcadeGame([...levelResults, result], definition.id, levelCount);
    void recordGameResult(result).then(() => {
      if (after.levelsWon === levelCount) {
        return recordGameResult({
          gameId: definition.id,
          score: after.totalStars * 100,
          difficulty: "Advanced",
          completionStatus: "completed",
          completedAt,
          stars: after.totalStars,
          maxStars: after.maxStars,
        });
      }
      return undefined;
    });
  }, [finished, verdict.status, snapshot, level, levelStars, levelCount, levelResults, definition, recordGameResult, music]);

  // Move keyboard focus to the main button whenever a screen or panel opens.
  useEffect(() => {
    if (screen === "play" && !finished && !paused) {
      return;
    }
    shellRef.current?.querySelector<HTMLButtonElement>(".arcade-button--go, .arcade-map__node:not(:disabled)")?.focus();
  }, [screen, finished, paused]);

  const skipLevel = () => {
    void recordGameResult({
      gameId: levelResultId(definition.id, level),
      score: 0,
      difficulty: difficultyOf(level, levelCount),
      completionStatus: "abandoned",
      completedAt: timestamp(),
      stars: 0,
      maxStars: 3,
    });
    chooseLevel(level + 1);
  };

  const press = (id: string) => {
    const current = parametersRef.current;
    apply({ ...current, presses: { ...current.presses, [id]: (current.presses[id] ?? 0) + 1 } });
  };
  const hold = (id: string, down: boolean) => {
    const current = parametersRef.current;
    const held = new Set(current.held);
    if (down) held.add(id);
    else held.delete(id);
    if (held.size !== current.held.length) {
      apply({ ...current, held: [...held] });
    }
  };
  const placeGuess = (point: ArcadePoint) => {
    apply({ ...parametersRef.current, guess: { x: Math.round(point.x), y: Math.round(point.y) } });
    playSound("pop");
  };

  const keyHandler = useRef<(event: KeyboardEvent, down: boolean) => void>(() => undefined);
  useEffect(() => {
    keyHandler.current = (event, down) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(FORM_CONTROLS)) {
        return;
      }
      // Enter and Space keep their normal meaning on buttons and links.
      if (target?.closest("button, a") && (event.key === "Enter" || event.key === " ")) {
        return;
      }
      if (screen === "intro" && definition.guess && down && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const from = parametersRef.current.guess ?? definition.guess.start;
        const dx = event.key === "ArrowLeft" ? -GUESS_KEY_STEP : event.key === "ArrowRight" ? GUESS_KEY_STEP : 0;
        const dy = event.key === "ArrowUp" ? -GUESS_KEY_STEP : event.key === "ArrowDown" ? GUESS_KEY_STEP : 0;
        placeGuess({ x: Math.min(STAGE_WIDTH, Math.max(0, from.x + dx)), y: Math.min(STAGE_HEIGHT, Math.max(0, from.y + dy)) });
        return;
      }
      if (screen !== "play") {
        return;
      }
      if (down && (event.key === "Escape" || event.key === "p")) {
        event.preventDefault();
        if (snapshot.status === "running") pause();
        else if (snapshot.status === "paused") resume();
        return;
      }
      if (snapshot.status !== "running") {
        return;
      }
      const action = definition.actions.find((candidate) => candidate.keys.includes(event.key));
      if (!action) {
        return;
      }
      event.preventDefault();
      if (action.hold) hold(action.id, down);
      else if (down && !event.repeat) press(action.id);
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

  const stagePoint = (event: ReactPointerEvent<HTMLElement>): ArcadePoint | null => {
    // The picture is the canvas; on phones the stage also holds panels below it.
    const box = (canvasRef.current ?? event.currentTarget).getBoundingClientRect();
    if (box.width === 0 || box.height === 0) {
      return null;
    }
    return {
      x: Math.min(STAGE_WIDTH, Math.max(0, ((event.clientX - box.left) / box.width) * STAGE_WIDTH)),
      y: Math.min(STAGE_HEIGHT, Math.max(0, ((event.clientY - box.top) / box.height) * STAGE_HEIGHT)),
    };
  };
  const onStagePointer = (event: ReactPointerEvent<HTMLElement>) => {
    // Taps on overlay buttons and panels are not taps on the scene.
    if ((event.target as HTMLElement | null)?.closest?.("button, a, input, label, .arcade-panel, .arcade-banner, .arcade-overlay")) {
      return;
    }
    const point = stagePoint(event);
    if (!point) {
      return;
    }
    if (screen === "intro" && definition.guess) {
      if (event.type === "pointerdown") placeGuess(point);
      return;
    }
    if (screen !== "play" || snapshot.status !== "running") {
      return;
    }
    const current = parametersRef.current;
    if (event.type === "pointerdown") {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      apply({ ...current, pointer: { ...point, down: true }, presses: { ...current.presses, [POINTER_DOWN]: (current.presses[POINTER_DOWN] ?? 0) + 1 } });
    } else if (event.type === "pointerup" || event.type === "pointercancel") {
      apply({ ...current, pointer: { ...point, down: false }, presses: { ...current.presses, [POINTER_UP]: (current.presses[POINTER_UP] ?? 0) + 1 } });
    } else {
      apply({ ...current, pointer: { ...point, down: current.pointer?.down ?? false } });
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void shellRef.current?.requestFullscreen?.().catch(() => undefined);
    }
  };

  const hud = definition.hud(game, level);
  const currentLevel = definition.levels[level];
  const input = arcadeInput(snapshot.parameters);
  const gamesLink = inRouter ? <Link className="arcade-button arcade-button--quiet" to="/games">All games</Link> : <a className="arcade-button arcade-button--quiet" href="/games">All games</a>;
  const science = (
    <HowItWorks assumptions={definition.science.assumptions} formula={definition.science.formula} idea={definition.science.idea} items={definition.science.explain(game, level)} />
  );

  return (
    <div className={`arcade-page arcade-theme--${definition.theme}`}>
      <p className="arcade-page__crumbs">
        {inRouter ? <Link className="text-link" to="/games">Games</Link> : <a className="text-link" href="/games">Games</a>} · {definition.title}
      </p>
      <div className={`arcade-shell${fullscreen ? " arcade-shell--fullscreen" : ""}`} ref={shellRef}>
        <p className="arcade-rotate-hint">Tip: turn your phone sideways for a bigger stage.</p>
        <div
          aria-describedby="arcade-description arcade-help"
          aria-label={`${definition.title} stage`}
          className="arcade-stage"
          onPointerCancel={onStagePointer}
          onPointerDown={onStagePointer}
          onPointerMove={onStagePointer}
          onPointerUp={onStagePointer}
          aria-roledescription="game stage"
          role="group"
        >
          <canvas aria-hidden="true" className="arcade-stage__canvas" ref={canvasRef} />

          {screen === "play" && !finished && (
            <div className="arcade-hud">
              <span className="arcade-hud__pill">
                Level {level + 1} · {currentLevel?.title}
              </span>
              {hud.goal && (
                <span className="arcade-hud__pill">
                  {hud.goal.label}: {hud.goal.done} / {hud.goal.total}
                </span>
              )}
              {hud.lives !== undefined && (
                <span aria-label={`${hud.lives} of ${hud.maxLives ?? hud.lives} tries left`} className="arcade-hud__pill" role="img">
                  <span aria-hidden="true">{"♥".repeat(hud.lives)}<span className="arcade-hud__lost">{"♡".repeat(Math.max(0, (hud.maxLives ?? hud.lives) - hud.lives))}</span></span>
                </span>
              )}
              {hud.meter && (
                <span className="arcade-hud__pill arcade-hud__meter">
                  {hud.meter.label}
                  <span aria-hidden="true" className="arcade-hud__bar">
                    <span style={{ width: `${Math.round(Math.min(1, Math.max(0, hud.meter.value)) * 100)}%` }} />
                  </span>
                  {hud.meter.text}
                </span>
              )}
              {hud.score !== undefined && <span className="arcade-hud__pill">Score {hud.score}</span>}
              <button aria-label="Pause" className="arcade-hud__pause" onClick={() => (paused ? resume() : pause())} type="button">
                <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
              </button>
            </div>
          )}

          {screen === "play" && !finished && !paused && (
            <div className="arcade-touch">
              {definition.actions.filter((action) => action.touchButton).map((action) =>
                action.hold ? (
                  <button
                    className="arcade-touch__button"
                    key={action.id}
                    onPointerCancel={() => hold(action.id, false)}
                    onPointerDown={(event) => { event.stopPropagation(); hold(action.id, true); }}
                    onPointerLeave={() => hold(action.id, false)}
                    onPointerUp={(event) => { event.stopPropagation(); hold(action.id, false); }}
                    type="button"
                  >
                    {action.label}
                  </button>
                ) : (
                  <button
                    className="arcade-touch__button"
                    key={action.id}
                    onClick={() => press(action.id)}
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    type="button"
                  >
                    {action.label}
                  </button>
                ),
              )}
            </div>
          )}

          {screen === "title" && (
            <div aria-labelledby="arcade-title" className="arcade-overlay arcade-overlay--title" role="region">
              <div className="arcade-host">
                <CastPortrait id={definition.host} mood="happy" size={120} />
                <p className="arcade-bubble">
                  <strong>{host.name}:</strong> {entry?.tagline ?? host.hello}
                </p>
              </div>
              <h1 className="arcade-title" id="arcade-title">{definition.title}</h1>
              <p className="arcade-overlay__lead">{definition.howToPlay}</p>
              <p className="arcade-overlay__stars">
                <span aria-hidden="true">★</span> {progress.totalStars} of {progress.maxStars} stars · {progress.levelsWon} of {levelCount} levels won
              </p>
              <div className="arcade-panel__actions">
                <button className="arcade-button arcade-button--go" onClick={() => chooseLevel(nextPlayableLevel())} type="button">
                  {progress.levelsWon > 0 ? `Play level ${nextPlayableLevel() + 1}` : "Play"}
                </button>
                <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                <ReadAloudButton text={`${definition.title}. ${entry?.tagline ?? ""} ${definition.howToPlay}`} />
              </div>
            </div>
          )}

          {screen === "map" && (
            <div className="arcade-overlay">
              <LevelMap current={level} levels={definition.levels} onChoose={chooseLevel} onClose={() => setScreen("title")} progress={progress} />
            </div>
          )}

          {screen === "intro" && currentLevel && (
            <div aria-labelledby="arcade-level-title" className="arcade-banner" role="region">
              <div className="arcade-banner__text">
                <p className="arcade-banner__eyebrow">Level {level + 1} of {levelCount}</p>
                <h2 id="arcade-level-title">{currentLevel.title}</h2>
                <p>{currentLevel.goal}</p>
                {definition.guess && (
                  <p className="arcade-banner__guess">
                    <strong>Guess first:</strong> {definition.guess.prompt}{" "}
                    {snapshot.parameters.guess ? "Guess placed! Tap again to move it." : "(Arrow keys work too.)"} A good guess earns a bonus star.
                  </p>
                )}
              </div>
              <div className="arcade-panel__actions">
                <button className="arcade-button arcade-button--go" onClick={go} type="button">
                  {definition.guess && !snapshot.parameters.guess ? "Go without a guess" : "Go!"}
                </button>
                <button className="arcade-button arcade-button--quiet" onClick={() => showScreen("map")} type="button">Levels</button>
                <ReadAloudButton text={`${currentLevel.title}. ${currentLevel.goal} ${definition.guess?.prompt ?? ""}`} />
              </div>
            </div>
          )}

          {paused && (
            <div className="arcade-overlay">
              <div aria-labelledby="arcade-pause-title" className="arcade-panel" role="dialog">
                <div className="arcade-panel__header">
                  <h2 id="arcade-pause-title">Paused</h2>
                </div>
                <div className="arcade-panel__actions">
                  <button className="arcade-button arcade-button--go" onClick={resume} type="button">Resume</button>
                  <button className="arcade-button" onClick={() => chooseLevel(level)} type="button">Restart level</button>
                  <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                  <button aria-expanded={showScience} className="arcade-button" onClick={() => setShowScience((open) => !open)} type="button">How it works</button>
                  {gamesLink}
                </div>
                {showScience && science}
                <SoundSettings />
              </div>
            </div>
          )}

          {finished && (
            <div className="arcade-overlay arcade-overlay--results">
              <div aria-labelledby="arcade-result-title" className={`arcade-panel arcade-panel--result${won ? " arcade-panel--won" : ""}`} role="dialog">
                {won && !reducedMotion && (
                  <div aria-hidden="true" className="arcade-confetti">
                    {Array.from({ length: 14 }, (_, index) => <span key={index} style={{ ["--i" as string]: index }} />)}
                  </div>
                )}
                <div className="arcade-host">
                  <CastPortrait id={definition.host} mood={won ? "happy" : "oops"} size={96} />
                  <p className="arcade-bubble">
                    <strong>{host.name}:</strong> {won ? host.cheer : host.oops}
                  </p>
                </div>
                <h2 id="arcade-result-title">{won ? "Level complete!" : "Not this time"}</h2>
                <p role="status">{verdict.message}</p>
                {won && (
                  <p className="arcade-result__stars">
                    <StarRating max={3} stars={levelStars} />
                    {definition.guess && (
                      <span>{goodGuess ? " Bonus star for a great guess!" : snapshot.parameters.guess ? " Your guess was a little off: see the real spot on the stage." : " Guess next time for a bonus star."}</span>
                    )}
                  </p>
                )}
                {newStickers.length > 0 && (
                  <p className="arcade-result__sticker" role="status">
                    New sticker{newStickers.length > 1 ? "s" : ""}: {newStickers.map((sticker) => sticker.title).join(", ")}! See your album in Profile.
                  </p>
                )}
                <div className="arcade-panel__actions">
                  {won && level < levelCount - 1 && (
                    <button className="arcade-button arcade-button--go" onClick={() => chooseLevel(level + 1)} type="button">Next level</button>
                  )}
                  <button className={`arcade-button${won ? "" : " arcade-button--go"}`} onClick={() => chooseLevel(level)} type="button">
                    {won ? "Play again" : "Try again"}
                  </button>
                  {!won && canSkipLevel(triesLost, level, levelCount) && (
                    <button className="arcade-button" onClick={skipLevel} type="button">Skip this level</button>
                  )}
                  <button className="arcade-button" onClick={() => showScreen("map")} type="button">Level map</button>
                  <button aria-expanded={showScience} className="arcade-button arcade-button--quiet" onClick={() => setShowScience((open) => !open)} type="button">How it works</button>
                  <ReadAloudButton text={`${won ? "Level complete!" : "Not this time."} ${verdict.message}`} />
                </div>
                {showScience && science}
              </div>
            </div>
          )}

        </div>

        <div className="arcade-toolbar">
          <button className="arcade-button arcade-button--quiet" onClick={toggleFullscreen} type="button">
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
          {gamesLink}
        </div>
      </div>

      <p className="visually-hidden" id="arcade-help">{definition.howToPlay} Press Escape or P to pause.</p>
      <p className="visually-hidden" id="arcade-description">{definition.describe(game, input, level)}</p>
      <p aria-live="polite" className="visually-hidden">
        {screen === "play" && snapshot.status === "running" ? verdict.message : ""}
      </p>
      {reducedMotion && (
        <p className="arcade-page__note">Reduced motion is on: the stage updates five times a second and effects are calmer. The physics is the same.</p>
      )}
      {canvasError && <p className="lab-error" role="alert">The stage could not be drawn: {canvasError}</p>}
      <p className="arcade-page__note" style={{ ["--theme-accent" as string]: theme.accent }}>
        <strong>The physics:</strong> {definition.science.idea}
      </p>
    </div>
  );
}
