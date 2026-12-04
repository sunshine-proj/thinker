import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  build: {
    // Three.js is one chunk of its own: it is downloaded only when a 3D game opens and cached once for all of them.
    // Only the library is listed: a group also takes its modules' dependencies, so naming shared app code here would
    // make the 2D games download the engine. Budgets are checked by `npm run verify:performance`.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: "engine3d", test: /node_modules[\\/]three[\\/]/ }] } },
    },
    chunkSizeWarningLimit: 600,
  },
  plugins: [
    react(),
    // The service worker is a build-time concern; tests run without it.
    ...(mode === "test"
      ? []
      : [
          VitePWA({
            // Updates wait for the learner so an active experiment is never reloaded mid-run.
            registerType: "prompt",
            includeAssets: ["icons/apple-touch-icon.png"],
            manifest: {
              name: "Physics Playground",
              short_name: "Physics",
              description:
                "Learn physics by playing 3D games, building rockets, running experiments and discovering.",
              lang: "en",
              start_url: "/",
              scope: "/",
              display: "standalone",
              orientation: "any",
              background_color: "#f5f7fb",
              theme_color: "#596be0",
              categories: ["education", "science"],
              icons: [
                { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
                { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
                {
                  src: "/icons/icon-maskable-512.png",
                  sizes: "512x512",
                  type: "image/png",
                  purpose: "maskable",
                },
              ],
            },
            workbox: {
              // Everything the app needs is bundled, so the whole shell works offline.
              globPatterns: ["**/*.{js,css,html,png,svg,ico,webmanifest}"],
              // Client-side routes such as /worlds load the app shell when offline.
              navigateFallback: "/index.html",
              cleanupOutdatedCaches: true,
              // Files of 3D games (src/data/games/games3d.ts) are kept the first time they are fetched (PRD §12).
              runtimeCaching: [
                {
                  urlPattern: ({ url }) => url.pathname.startsWith("/game-assets/"),
                  handler: "CacheFirst",
                  options: { cacheName: "game-assets" },
                },
              ],
            },
          }),
        ]),
  ],
  resolve: {
    alias:
      mode === "test"
        ? [
            {
              find: "virtual:pwa-register",
              replacement: new URL("./tests/stubs/pwa-register.ts", import.meta.url).pathname,
            },
          ]
        : [],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    restoreMocks: true,
    // Several page tests walk a whole game; give them room when the machine is busy.
    testTimeout: 15_000,
  },
}));
