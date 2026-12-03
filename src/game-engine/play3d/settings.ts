import { useState } from "react";
import type { QualityChoice } from "./quality";
import type { Cosmetic } from "./types";

/** Settings of the 3D games, kept on this device. Sound and music volumes live with the arcade audio. */
export interface Play3DSettings {
  readonly quality: QualityChoice;
  readonly vibration: boolean;
  /** Calmer camera and effects even when the system does not ask for reduced motion. */
  readonly calmMotion: boolean;
  readonly scienceView: boolean;
  /** Chosen cosmetic per game id. */
  readonly cosmetics: Readonly<Record<string, string>>;
}

const KEY = "physics-playground.play3d";
export const DEFAULT_PLAY3D_SETTINGS: Play3DSettings = Object.freeze({ quality: "auto", vibration: true, calmMotion: false, scienceView: false, cosmetics: {} });

export function readPlay3DSettings(): Play3DSettings {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const record = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, unknown>;
    const cosmetics = typeof record.cosmetics === "object" && record.cosmetics !== null ? Object.entries(record.cosmetics).filter((pair): pair is [string, string] => typeof pair[1] === "string") : [];
    return {
      quality: record.quality === "high" || record.quality === "medium" || record.quality === "low" ? record.quality : "auto",
      vibration: record.vibration !== false,
      calmMotion: record.calmMotion === true,
      scienceView: record.scienceView === true,
      cosmetics: Object.fromEntries(cosmetics),
    };
  } catch {
    return DEFAULT_PLAY3D_SETTINGS;
  }
}

export function writePlay3DSettings(next: Play3DSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept only for this page view.
  }
}

export function usePlay3DSettings(): readonly [Play3DSettings, (changes: Partial<Play3DSettings>) => void] {
  const [settings, setSettings] = useState(readPlay3DSettings);
  return [
    settings,
    (changes) =>
      setSettings((current) => {
        const next = { ...current, ...changes };
        writePlay3DSettings(next);
        return next;
      }),
  ];
}

/** Where a game's choice in a cosmetic group is stored; the first group uses the plain game id. */
export const cosmeticKey = (gameId: string, cosmetics: readonly Cosmetic[], group: string): string => (cosmetics[0]?.group === group ? gameId : `${gameId}:${group}`);

/** The cosmetic in use in each group: the stored one if it is unlocked, else the group's first. */
export function chosenCosmetics(gameId: string, cosmetics: readonly Cosmetic[], settings: Pick<Play3DSettings, "cosmetics">, stars: number): Readonly<Record<string, Cosmetic>> {
  const chosen: Record<string, Cosmetic> = {};
  for (const item of cosmetics) {
    const stored = settings.cosmetics[cosmeticKey(gameId, cosmetics, item.group)];
    if (!chosen[item.group] || (item.id === stored && stars >= item.stars)) chosen[item.group] = item;
  }
  return chosen;
}

export const canVibrate = (): boolean => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function vibrate(milliseconds: number, settings: Pick<Play3DSettings, "vibration">): boolean {
  return settings.vibration && canVibrate() ? navigator.vibrate(milliseconds) : false;
}
