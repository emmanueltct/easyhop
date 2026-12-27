import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    allowedHosts: ["sb-66ssn7ovscry.vercel.run", "sb-uhwn2ccb1qv1.vercel.run"],
    hmr: {
      overlay: false,
    },
   
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      strategies: "generateSW",
      registerType: "autoUpdate",
      filename: "sw.js",
      // The manifest is hand-maintained at public/manifest.webmanifest
      manifest: false,
      injectRegister: null,
      devOptions: { enabled: false },
      includeAssets: ["sokofresh_favicon.ico", "icons/*.png", "manifest.webmanifest"],
      workbox: {
        // Keep every existing Web Push handler alive inside the generated SW.
        importScripts: ["/push-sw.js"],
        globPatterns: ["**/*.{js,css,html,woff,woff2,svg,png,ico}"],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        clientsClaim: true,
        skipWaiting: true,
        // Serve the precached app shell when a deep-link navigation is offline.
        // API requests are fetch requests, not navigations, and remain uncached.
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/rest\//, /^\/auth\//, /^\/functions\//, /^\/storage\//],
        runtimeCaching: [
          {
            // Same-origin hashed build assets only.
            urlPattern: ({ url, sameOrigin, request }) =>
              sameOrigin &&
              url.pathname.startsWith("/assets/") &&
              ["script", "style", "font", "image"].includes(request.destination),
            handler: "CacheFirst",
            options: {
              cacheName: "sokofresh-assets",
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com",
            handler: "CacheFirst",
            options: {
              cacheName: "sokofresh-fonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  optimizeDeps: {
    include: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
