import { create } from "zustand";
import { getPlayableGameIds } from "../data/games/gameCatalog";
import { findNewlyUnlocked } from "../game-engine/progression/achievements";
import { isLevelResult } from "../game-engine/progression/arcadeProgress";
import { resumableSessions, upgradeResults } from "../game-engine/progression/migration";
import { summarizeProgress, validateGameResult } from "../game-engine/progression/progress";
import {
  createProgressRepository,
  type ProgressRepository,
} from "../services/storage/progressRepository";
import type {
  GameResult,
  GameSession,
  RecordedPrediction,
  SavedExperiment,
  UnlockedAchievement,
  UserProgress,
} from "../types/progress";

export type NewExperiment = Omit<SavedExperiment, "id" | "createdAt">;

export interface ProgressState {
  readonly status: "idle" | "loading" | "ready";
  /** Results of whole games (what totals, achievements and challenges count). */
  readonly results: readonly GameResult[];
  /** Won and skipped levels of Games arcade games (ids `<game>@<level>`), kept apart from `results`. */
  readonly levelResults: readonly GameResult[];
  readonly experiments: readonly SavedExperiment[];
  readonly achievements: readonly UnlockedAchievement[];
  readonly predictions: readonly RecordedPrediction[];
  /** Achievements unlocked this session that have not been acknowledged yet. */
  readonly newlyUnlocked: readonly UnlockedAchievement[];
  readonly progress: UserProgress;
  /** Set when data could not be read or saved; everything still works in memory. */
  readonly persistenceError: string | null;
  hydrate(): Promise<void>;
  /** Re-reads everything from storage, for example after sync added records from another device. */
  reload(): Promise<void>;
  recordGameResult(result: GameResult): Promise<void>;
  saveExperiment(experiment: NewExperiment): Promise<SavedExperiment>;
  deleteExperiment(id: string): Promise<void>;
  /** Records (or replaces) a prediction made before a thought experiment or lab run. */
  recordPrediction(prediction: Omit<RecordedPrediction, "id" | "recordedAt">): Promise<RecordedPrediction>;
  loadSession(gameId: string): Promise<GameSession | null>;
  /** Every in-progress game this device can resume; sessions of replaced games are left out. */
  listSessions(): Promise<GameSession[]>;
  saveSession(gameId: string, data: unknown): Promise<void>;
  deleteSession(gameId: string): Promise<void>;
  acknowledgeAchievements(): void;
  clearProgress(): Promise<void>;
}

function describeError(error: unknown, action: string): string {
  const reason = error instanceof Error ? error.message : "unknown error";
  return `Progress could not be ${action} on this device (${reason}).`;
}

function createId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Notified when the learner deletes a saved experiment (used by sync to delete it remotely). */
export type ExperimentDeletionListener = (id: string) => void;

export function createProgressStore(
  repository: ProgressRepository,
  deletionListeners: ReadonlySet<ExperimentDeletionListener> = new Set(),
) {
  let hydration: Promise<void> | null = null;

  return create<ProgressState>((set, get) => {
    /** Unlocks and persists any achievements the current data now earns. */
    const unlockAchievements = async (): Promise<void> => {
      const { results, experiments, achievements, predictions } = get();
      const unlocked = findNewlyUnlocked(
        { results, experiments, predictions, playableGameIds: getPlayableGameIds() },
        new Set(achievements.map((achievement) => achievement.achievementId)),
      );
      if (unlocked.length === 0) {
        return;
      }

      const unlockedAt = new Date().toISOString();
      const added = unlocked.map((definition) => ({
        achievementId: definition.id,
        title: definition.title,
        description: definition.description,
        unlockedAt,
      }));
      set((state) => ({
        achievements: [...state.achievements, ...added],
        newlyUnlocked: [...state.newlyUnlocked, ...added],
      }));
      try {
        await Promise.all(added.map((a) => repository.saveAchievement(a)));
      } catch (error) {
        set({ persistenceError: describeError(error, "saved") });
      }
    };

    return {
      status: "idle",
      results: [],
      levelResults: [],
      experiments: [],
      achievements: [],
      predictions: [],
      newlyUnlocked: [],
      progress: summarizeProgress([]),
      persistenceError: null,

      hydrate() {
        hydration ??= (async () => {
          set({ status: "loading" });
          try {
            const [results, experiments, achievements, predictions] = await Promise.all([
              repository.listGameResults(),
              repository.listSavedExperiments(),
              repository.listAchievements(),
              repository.listPredictions(),
            ]);
            const upgraded = upgradeResults(results);
            const gameResults = upgraded.filter((result) => !isLevelResult(result));
            set({
              status: "ready",
              results: gameResults,
              levelResults: upgraded.filter(isLevelResult),
              experiments,
              achievements,
              predictions,
              progress: summarizeProgress(gameResults),
              persistenceError: null,
            });
          } catch (error) {
            set({
              status: "ready",
              persistenceError: describeError(error, "loaded"),
            });
          }
        })();
        return hydration;
      },

      async reload() {
        await hydration;
        hydration = null;
        await get().hydrate();
        await unlockAchievements();
      },

      async recordGameResult(result) {
        validateGameResult(result);
        // Load stored results first so the saved result is not counted twice.
        await get().hydrate();
        if (isLevelResult(result)) {
          set({ levelResults: [...get().levelResults, result] });
          try {
            await repository.saveGameResult(result);
          } catch (error) {
            set({ persistenceError: describeError(error, "saved") });
          }
          return;
        }
        const results = [...get().results, result];
        set({ results, progress: summarizeProgress(results) });
        try {
          await repository.saveGameResult(result);
        } catch (error) {
          set({ persistenceError: describeError(error, "saved") });
        }
        await unlockAchievements();
      },

      async saveExperiment(newExperiment) {
        if (!newExperiment.experimentId.trim() || !newExperiment.experimentName.trim()) {
          throw new RangeError("An experiment needs an id and a name.");
        }
        await get().hydrate();
        const experiment: SavedExperiment = {
          ...newExperiment,
          id: createId(),
          createdAt: new Date().toISOString(),
        };
        set({ experiments: [...get().experiments, experiment] });
        try {
          await repository.saveExperiment(experiment);
        } catch (error) {
          set({ persistenceError: describeError(error, "saved") });
        }
        await unlockAchievements();
        return experiment;
      },

      async deleteExperiment(id) {
        deletionListeners.forEach((listener) => listener(id));
        set({
          experiments: get().experiments.filter((experiment) => experiment.id !== id),
        });
        try {
          await repository.deleteExperiment(id);
        } catch (error) {
          set({ persistenceError: describeError(error, "updated") });
        }
      },

      async recordPrediction(newPrediction) {
        if (!newPrediction.activityId.trim() || !newPrediction.questionId.trim()) {
          throw new RangeError("A prediction needs an activity and a question.");
        }
        await get().hydrate();
        const prediction: RecordedPrediction = {
          ...newPrediction,
          id: `${newPrediction.activityId}:${newPrediction.questionId}`,
          recordedAt: new Date().toISOString(),
        };
        set({
          predictions: [
            ...get().predictions.filter((existing) => existing.id !== prediction.id),
            prediction,
          ],
        });
        try {
          await repository.savePrediction(prediction);
        } catch (error) {
          set({ persistenceError: describeError(error, "saved") });
        }
        await unlockAchievements();
        return prediction;
      },

      async loadSession(gameId) {
        try {
          return await repository.loadSession(gameId);
        } catch (error) {
          set({ persistenceError: describeError(error, "loaded") });
          return null;
        }
      },

      async listSessions() {
        try {
          return resumableSessions(await repository.listSessions());
        } catch (error) {
          set({ persistenceError: describeError(error, "loaded") });
          return [];
        }
      },

      async saveSession(gameId, data) {
        try {
          await repository.saveSession({
            gameId,
            savedAt: new Date().toISOString(),
            data,
          });
        } catch (error) {
          set({ persistenceError: describeError(error, "saved") });
        }
      },

      async deleteSession(gameId) {
        try {
          await repository.deleteSession(gameId);
        } catch (error) {
          set({ persistenceError: describeError(error, "updated") });
        }
      },

      acknowledgeAchievements() {
        set({ newlyUnlocked: [] });
      },

      async clearProgress() {
        set({
          results: [],
          levelResults: [],
          experiments: [],
          achievements: [],
          predictions: [],
          newlyUnlocked: [],
          progress: summarizeProgress([]),
        });
        try {
          await repository.clear();
          set({ persistenceError: null });
        } catch (error) {
          set({ persistenceError: describeError(error, "cleared") });
        }
      },
    };
  });
}

/** The device's repository, shared by the store and by background services such as sync. */
export const progressRepository = createProgressRepository();
export const experimentDeletionListeners = new Set<ExperimentDeletionListener>();
export const useProgressStore = createProgressStore(progressRepository, experimentDeletionListeners);
