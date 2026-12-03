import type { AssetFile } from "../../game-engine/play3d/assets";

/**
 * Which games can be played with no connection (PRD §12, ROADMAP task 232). Every game's code is precached when the
 * app is installed; some 3D games also have files, which the service worker keeps in this cache.
 */
export const GAME_ASSET_CACHE = "game-assets";

export interface OfflineEnvironment {
  /** True once a service worker controls the page, so the precached code is served offline. */
  readonly installed: boolean;
  readonly caches: Pick<CacheStorage, "match" | "open"> | null;
}

export function browserOfflineEnvironment(): OfflineEnvironment {
  return {
    installed: typeof navigator !== "undefined" && "serviceWorker" in navigator && navigator.serviceWorker.controller !== null,
    caches: typeof caches === "undefined" ? null : caches,
  };
}

export async function missingFiles(files: readonly AssetFile[], environment: OfflineEnvironment): Promise<readonly AssetFile[]> {
  if (!environment.caches) return files;
  const found = await Promise.all(files.map((file) => environment.caches!.match(file.path)));
  return files.filter((_, i) => !found[i]);
}

export async function isReadyOffline(files: readonly AssetFile[], environment: OfflineEnvironment): Promise<boolean> {
  return environment.installed && (await missingFiles(files, environment)).length === 0;
}

/** Fetches every missing file into the cache, one at a time, so a lost connection keeps what already arrived. */
export async function downloadFiles(files: readonly AssetFile[], environment: OfflineEnvironment, onProgress: (done: number, total: number) => void = () => undefined): Promise<void> {
  if (!environment.caches) throw new Error("This browser cannot keep files for offline play.");
  const missing = await missingFiles(files, environment);
  const cache = await environment.caches.open(GAME_ASSET_CACHE);
  let done = 0;
  onProgress(done, missing.length);
  for (const file of missing) {
    await cache.add(file.path);
    done += 1;
    onProgress(done, missing.length);
  }
}
