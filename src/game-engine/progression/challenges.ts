import type { GameResult, RecordedPrediction, SavedExperiment } from "../../types/progress";
import { finishedThoughtExperiments, getBestScore } from "./achievements";

export type ChallengeRequirement =
  | { readonly kind: "game-score"; readonly gameId: string; readonly minimumScore: number }
  | { readonly kind: "any-game" }
  /** Win one level (numbered from 1) of a 3D game; `before` is an equivalent result in the game it replaced. */
  | { readonly kind: "game-level"; readonly gameId: string; readonly level: number; readonly before?: { readonly gameId: string; readonly minimumScore: number } }
  | { readonly kind: "saved-experiments"; readonly count: number }
  /** A saved run of an experiment whose measurement lands within tolerance of a target (SI units). */
  | {
      readonly kind: "experiment-measurement";
      readonly experimentId: string;
      readonly measurementId: string;
      readonly target: number;
      readonly tolerance: number;
      /** An equivalent score in a game this experiment replaced. */
      readonly before?: { readonly gameId: string; readonly minimumScore: number };
      /** Saved parameters that must match, for example the particle. */
      readonly parameters?: Readonly<Record<string, string | number | boolean>>;
    }
  | { readonly kind: "thought-experiments"; readonly count: number }
  /** Win this many levels of any game in the Games arcade. */
  | { readonly kind: "arcade-levels"; readonly count: number };

export interface ChallengeDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly requirement: ChallengeRequirement;
  /** Path of the activity that helps complete the challenge. */
  readonly path: string;
}

export interface ChallengeContext {
  readonly results: readonly GameResult[];
  readonly experiments: readonly SavedExperiment[];
  readonly predictions?: readonly RecordedPrediction[];
  /** Won and skipped Games arcade levels (game ids `<game>@<level>`). */
  readonly levelResults?: readonly GameResult[];
}

const wonLevels = (context: ChallengeContext) =>
  (context.levelResults ?? []).filter((result) => result.completionStatus === "completed");

/** Wins as they were played: a merged game's level, also read as its replacement's, counts once. */
const playedLevels = (context: ChallengeContext) => wonLevels(context).filter((result) => !result.carriedOver);

function meetsMeasurement(
  experiment: SavedExperiment,
  requirement: Extract<ChallengeRequirement, { kind: "experiment-measurement" }>,
): boolean {
  if (experiment.experimentId !== requirement.experimentId) {
    return false;
  }
  const parametersMatch = Object.entries(requirement.parameters ?? {}).every(
    ([key, value]) => experiment.parameters[key] === value,
  );
  const measurement = experiment.results.find((result) => result.id === requirement.measurementId);
  return (
    parametersMatch &&
    measurement !== undefined &&
    measurement.value !== null &&
    Math.abs(measurement.value - requirement.target) <= requirement.tolerance
  );
}

function thoughtFinishTimes(predictions: readonly RecordedPrediction[] = []): Map<string, string> {
  const finished = finishedThoughtExperiments(predictions);
  return new Map(
    predictions
      .filter((prediction) => finished.has(prediction.activityId) && prediction.questionId === "variation")
      .map((prediction) => [prediction.activityId, prediction.recordedAt]),
  );
}

/** Local calendar day as YYYY-MM-DD, so "today" follows the learner's clock. */
export function toLocalDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isOnDay(isoTimestamp: string, dateKey: string): boolean {
  return toLocalDateKey(new Date(isoTimestamp)) === dateKey;
}

/** A challenge that moved to a new activity was met on a day when the game it used to name was played well enough. */
function metBeforeOnDay(before: { readonly gameId: string; readonly minimumScore: number } | undefined, context: ChallengeContext, dateKey: string): boolean {
  return before !== undefined && getBestScore(context.results.filter((result) => isOnDay(result.completedAt, dateKey)), before.gameId) >= before.minimumScore;
}

/** True when the requirement is met by everything the learner has ever done. */
export function isChallengeComplete(
  challenge: ChallengeDefinition,
  context: ChallengeContext,
): boolean {
  const { requirement } = challenge;
  switch (requirement.kind) {
    case "game-score":
      return (
        getBestScore(context.results, requirement.gameId) >=
        requirement.minimumScore
      );
    case "any-game":
      return context.results.some(
        (result) => result.completionStatus === "completed",
      );
    case "saved-experiments":
      return context.experiments.length >= requirement.count;
    case "experiment-measurement":
      return (
        context.experiments.some((experiment) => meetsMeasurement(experiment, requirement)) ||
        (requirement.before !== undefined && getBestScore(context.results, requirement.before.gameId) >= requirement.before.minimumScore)
      );
    case "thought-experiments":
      return finishedThoughtExperiments(context.predictions).size >= requirement.count;
    case "arcade-levels":
      return playedLevels(context).length >= requirement.count;
    case "game-level":
      return (
        wonLevels(context).some((result) => result.gameId === `${requirement.gameId}@${requirement.level}`) ||
        (requirement.before !== undefined && getBestScore(context.results, requirement.before.gameId) >= requirement.before.minimumScore)
      );
  }
}

/** True when the requirement was met by something done on the given local day. */
export function isChallengeCompleteOnDay(
  challenge: ChallengeDefinition,
  context: ChallengeContext,
  dateKey: string,
): boolean {
  const { requirement } = challenge;
  switch (requirement.kind) {
    case "game-score":
      return context.results.some(
        (result) =>
          result.gameId === requirement.gameId &&
          result.completionStatus === "completed" &&
          result.score >= requirement.minimumScore &&
          isOnDay(result.completedAt, dateKey),
      );
    case "any-game":
      return context.results.some(
        (result) =>
          result.completionStatus === "completed" &&
          isOnDay(result.completedAt, dateKey),
      );
    case "saved-experiments":
      return (
        context.experiments.filter((experiment) =>
          isOnDay(experiment.createdAt, dateKey),
        ).length >= requirement.count
      );
    case "experiment-measurement":
      return (
        context.experiments.some((experiment) => isOnDay(experiment.createdAt, dateKey) && meetsMeasurement(experiment, requirement)) ||
        metBeforeOnDay(requirement.before, context, dateKey)
      );
    case "thought-experiments":
      return (
        [...thoughtFinishTimes(context.predictions).values()].filter((at) => isOnDay(at, dateKey)).length >=
        requirement.count
      );
    case "arcade-levels":
      return playedLevels(context).filter((result) => isOnDay(result.completedAt, dateKey)).length >= requirement.count;
    case "game-level":
      return (
        wonLevels(context).some((result) => result.gameId === `${requirement.gameId}@${requirement.level}` && isOnDay(result.completedAt, dateKey)) ||
        metBeforeOnDay(requirement.before, context, dateKey)
      );
  }
}

/** Picks the same challenge for everyone on a given local day, rotating through the list. */
export function selectDailyChallenge(
  challenges: readonly ChallengeDefinition[],
  date: Date,
): ChallengeDefinition {
  if (challenges.length === 0) {
    throw new RangeError("At least one challenge is required.");
  }
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  return challenges[dayNumber % challenges.length] as ChallengeDefinition;
}

const DAY_MS = 86_400_000;

/**
 * Local days (YYYY-MM-DD, oldest first) on which the learner completed that day's daily
 * challenge: one daily sticker each in the sticker album. Days are checked from the
 * earliest recorded activity to `now`, at most `maximumDays` days back.
 */
export function dailyChallengeDays(
  challenges: readonly ChallengeDefinition[],
  context: ChallengeContext,
  now: Date,
  maximumDays = 366,
): string[] {
  const timestamps = [
    ...context.results.map((result) => result.completedAt),
    ...(context.levelResults ?? []).map((result) => result.completedAt),
    ...context.experiments.map((experiment) => experiment.createdAt),
    ...(context.predictions ?? []).map((prediction) => prediction.recordedAt),
  ]
    .map((iso) => Date.parse(iso))
    .filter((time) => Number.isFinite(time));
  if (timestamps.length === 0 || challenges.length === 0) {
    return [];
  }
  const earliest = Math.max(Math.min(...timestamps), now.getTime() - maximumDays * DAY_MS);
  const days: string[] = [];
  // Walk calendar days at local noon so daylight-saving changes cannot skip or repeat a day.
  const day = new Date(earliest);
  day.setHours(12, 0, 0, 0);
  const last = toLocalDateKey(now);
  for (let guard = 0; guard <= maximumDays + 1; guard += 1) {
    const key = toLocalDateKey(day);
    if (isChallengeCompleteOnDay(selectDailyChallenge(challenges, day), context, key)) {
      days.push(key);
    }
    if (key === last) {
      break;
    }
    day.setDate(day.getDate() + 1);
  }
  return days;
}
