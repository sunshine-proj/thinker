import { useCallback, useEffect, useRef, useState } from "react";
import { SimulationEngine, type SimulationSnapshot } from "../../simulation/engine";
import { createModel3D, initialParameters3D, type EngineState3D, type Parameters3D } from "./model";
import type { GameDefinition3D } from "./types";

const REACT_UPDATE_INTERVAL_MS = 100;

export type Snapshot3D<State> = SimulationSnapshot<EngineState3D<State>, Parameters3D>;

/**
 * Runs a 3D game on the fixed-step SimulationEngine (ROADMAP task 223). React sees a throttled snapshot; the render
 * loop reads the live engine through `engineRef`. The game pauses itself when the page is hidden.
 */
export function useGame3DEngine<State>(definition: GameDefinition3D<State>) {
  const engineRef = useRef<SimulationEngine<EngineState3D<State>, Parameters3D> | null>(null);
  const [model] = useState(() => createModel3D(definition));
  const [snapshot, setSnapshot] = useState<Snapshot3D<State>>(() => {
    const parameters = initialParameters3D(0);
    return { state: model.createInitialState(parameters), parameters, status: "ready", timeSeconds: 0, droppedTimeSeconds: 0, error: null };
  });

  useEffect(() => {
    const engine = new SimulationEngine(model, initialParameters3D(0), { fixedTimeStepSeconds: definition.timing.fixedTimeStepSeconds, timeScale: definition.timing.timeScale ?? 1, maxFrameDeltaSeconds: 0.1, maxSubSteps: 12 });
    engineRef.current = engine;
    let lastUpdate = 0;
    let lastStatus = "";
    const unsubscribe = engine.subscribe((next) => {
      const now = performance.now();
      if (next.status !== lastStatus || next.status !== "running" || now - lastUpdate >= REACT_UPDATE_INTERVAL_MS) {
        lastUpdate = now;
        lastStatus = next.status;
        setSnapshot(next);
      }
    });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") engine.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
    };
  }, [model, definition]);

  const controls = {
    start: useCallback(() => engineRef.current?.start(), []),
    pause: useCallback(() => engineRef.current?.pause(), []),
    resume: useCallback(() => {
      if (engineRef.current?.getSnapshot().status === "paused") engineRef.current.resume();
    }, []),
    /** Applies new input; `reset` starts the level again with it. */
    apply: useCallback((parameters: Parameters3D, reset = false) => engineRef.current?.setParameters(parameters, { reset }), []),
  };
  return { engineRef, snapshot, ...controls };
}
