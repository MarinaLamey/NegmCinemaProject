import { readFileSync } from "node:fs";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tmdbHandler from "./api/tmdb";

/** Serves /api/tmdb locally with the same handler Vercel runs in production. */
function tmdbApi(): Plugin {
  return {
    name: "tmdb-api",
    configureServer(server) {
      server.middlewares.use("/api/tmdb", (req, res) => void tmdbHandler(req, res));
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/tmdb", (req, res) => void tmdbHandler(req, res));
    },
  };
}

/** The security headers from vercel.json, so `npm run preview` enforces the same policy as production. */
function productionHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const all = config.headers.find((h) => h.source === "/(.*)");
  return Object.fromEntries((all?.headers ?? []).filter((h) => h.key !== "Strict-Transport-Security").map((h) => [h.key, h.value]));
}

export default defineConfig(({ mode }) => {
  // Load TMDB_API_KEY from .env for the local servers only. It is not prefixed with
  // VITE_, so Vite never puts it in the client bundle.
  const env = loadEnv(mode, process.cwd(), "");
  if (env.TMDB_API_KEY) process.env.TMDB_API_KEY = env.TMDB_API_KEY;

  return {
    plugins: [react(), tailwindcss(), tmdbApi()],
    preview: { headers: productionHeaders() },
    // The 3D seat page bundles three.js and its effects (~910 kB, 275 kB gzipped). It loads only on that
    // route, so the default 500 kB warning is expected noise in deploy logs.
    build: { chunkSizeWarningLimit: 1000 },
  };
});
