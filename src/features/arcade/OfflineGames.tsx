import { useEffect, useState } from "react";
import { GAMES_3D } from "../../data/games/games3d";
import { HUB_GAMES } from "../../data/games/gamesHub";
import { browserOfflineEnvironment, downloadFiles, isReadyOffline, type OfflineEnvironment } from "../../services/pwa/offlineGames";

const filesOf = (id: string) => GAMES_3D[id]?.assets ?? [];

/** The ids of the games that work with no connection, refreshed when `version` changes. */
export function useOfflineGames(version = 0, environment: () => OfflineEnvironment = browserOfflineEnvironment): ReadonlySet<string> {
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    const current = environment();
    void Promise.all(HUB_GAMES.map(async (game) => ((await isReadyOffline(filesOf(game.id), current)) ? game.id : null))).then((ids) => {
      if (!cancelled) setReady(new Set(ids.filter((id) => id !== null)));
    });
    return () => {
      cancelled = true;
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new `version` asks for another look
  }, [version, environment]);
  return ready;
}

/** How many games are ready offline, and a button that downloads the files of the rest. */
export function OfflinePanel({ ready, onDownloaded, environment = browserOfflineEnvironment }: { readonly ready: ReadonlySet<string>; readonly onDownloaded: () => void; readonly environment?: () => OfflineEnvironment }) {
  const [progress, setProgress] = useState<string | null>(null);
  const installed = environment().installed;
  const missing = HUB_GAMES.length - ready.size;
  const download = async () => {
    try {
      await downloadFiles(Object.values(GAMES_3D).flatMap((game) => game.assets), environment(), (done, total) => setProgress(total ? `Downloading ${done} of ${total} files…` : null));
      setProgress("Download finished.");
      onDownloaded();
    } catch {
      setProgress("The download stopped. Check the connection and try again: what already arrived is kept.");
    }
  };
  return (
    <section aria-labelledby="offline-title" className="games-hub__offline">
      <h2 id="offline-title">Play offline</h2>
      <p>
        {!installed
          ? "Games are saved for offline play once the app has finished installing. Reload this page after the first visit."
          : missing === 0
            ? `All ${HUB_GAMES.length} games are ready to play with no connection.`
            : `${ready.size} of ${HUB_GAMES.length} games are ready to play with no connection.`}
      </p>
      {installed && missing > 0 && <button className="arcade-button" onClick={() => void download()} type="button">Download all games</button>}
      {progress && <p role="status">{progress}</p>}
    </section>
  );
}
