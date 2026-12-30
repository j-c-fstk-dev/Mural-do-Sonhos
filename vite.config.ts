import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
import { darkTheme } from "./build/darkTheme.ts";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  css: {
    postcss: {
      plugins: [
        darkTheme({
          // The mural sheet is the person's artwork: it stays light.
          keepLight: [".free-paper", ".template-paper", ".book-page-title"],
          darkAgain: ["dialog"],
          // The step of now shines on the path at night, too.
          overrides: {
            "#ffc93f": "#dba62c",
            "#d09a17": "#94690a",
            "#5c4300": "#2e2100",
          },
        }),
      ],
    },
  },
  build: {
    rollupOptions: {
      // The app, and the sales page at /conheca/.
      input: {
        main: "index.html",
        conheca: "conheca/index.html",
        privacidade: "privacidade/index.html",
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: [
        "icons/flor-192.png",
        "icons/flor-512.png",
        "icons/flor-maskable-512.png",
        "icons/flor-apple-180.png",
        "icons/flor.svg",
      ],
      manifest: {
        id: "/",
        name: "Mural dos Sonhos",
        short_name: "Meus Sonhos",
        description:
          "Monte seu mural de sonhos com fotos, frases, figurinhas, templates e um modo livre.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        prefer_related_applications: false,
        background_color: "#faf8f4",
        theme_color: "#61506e",
        // Installed apps only notice a new icon when its address changes:
        // give the files new names whenever the drawing changes.
        icons: [
          { src: "/icons/flor-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/flor-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/flor-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,webp,woff2}"],
        navigateFallback: "/index.html",
        // The sales page is not part of the app offline.
        navigateFallbackDenylist: [/^\/conheca/, /^\/privacidade/],
        globIgnores: ["conheca/**", "privacidade/**"],
        cleanupOutdatedCaches: true,
        // Reminders: shows push messages and opens the app on a tap.
        importScripts: ["push-sw.js"],
      },
    }),
  ],
});
