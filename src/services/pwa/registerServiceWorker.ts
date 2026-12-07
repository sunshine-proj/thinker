export interface ServiceWorkerCallbacks {
  /** The app shell has been cached; it now works offline. */
  readonly onOfflineReady: () => void;
  /** A new version is installed and waiting for the learner to reload. */
  readonly onUpdateReady: () => void;
}

/**
 * The browser does not always look for a new version by itself, and never while an installed app stays open, so ask
 * on start and each time the app comes back to the screen. Being offline is not an error.
 */
export function checkForUpdates(registration: Pick<ServiceWorkerRegistration, "update">): void {
  const check = () => {
    if (document.visibilityState === "visible" && navigator.onLine) void Promise.resolve(registration.update()).catch(() => undefined);
  };
  check();
  document.addEventListener("visibilitychange", check);
}

/**
 * Registers the generated service worker. Returns a function that activates a
 * waiting update and reloads, or null when service workers are unavailable.
 */
export async function registerServiceWorker(
  callbacks: ServiceWorkerCallbacks,
): Promise<(() => Promise<void>) | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  try {
    const { registerSW } = await import("virtual:pwa-register");
    return registerSW({
      onOfflineReady: callbacks.onOfflineReady,
      onNeedRefresh: callbacks.onUpdateReady,
      onRegisteredSW: (_url, registration) => registration && checkForUpdates(registration),
    });
  } catch (error) {
    console.error("The service worker could not be registered:", error);
    return null;
  }
}
