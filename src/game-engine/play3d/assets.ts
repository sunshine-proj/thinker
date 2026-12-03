/**
 * Files a 3D game downloads besides its code (ROADMAP task 226). The formats are compressed ones the platform
 * decodes itself: GLB for models (with meshopt compression), WebP for textures and Opus or AAC for sound. Files live
 * in `public/game-assets/<game id>/`, at most 1.5 MB per game (checked by `npm run verify:performance`), and the
 * service worker caches them the first time they are fetched (PRD §12).
 */
export type AssetKind = "model" | "texture" | "audio";

export interface AssetFile {
  /** Path from the site root, under /game-assets/. */
  readonly path: string;
  readonly bytes: number;
  readonly kind: AssetKind;
}

export const ASSET_ROOT = "/game-assets/";

export async function loadAssets(
  files: readonly AssetFile[],
  onProgress: (fraction: number) => void,
  fetchFile: (path: string) => Promise<Response> = (path) => fetch(path),
): Promise<ReadonlyMap<string, ArrayBuffer>> {
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  let done = 0;
  const loaded = await Promise.all(
    files.map(async (file) => {
      if (!file.path.startsWith(ASSET_ROOT)) throw new RangeError(`Game files must live under ${ASSET_ROOT}: ${file.path}`);
      const response = await fetchFile(file.path);
      if (!response.ok) throw new Error(`Could not download ${file.path} (${response.status}).`);
      const data = await response.arrayBuffer();
      done += file.bytes;
      onProgress(total > 0 ? Math.min(1, done / total) : 1);
      return [file.path, data] as const;
    }),
  );
  onProgress(1);
  return new Map(loaded);
}
