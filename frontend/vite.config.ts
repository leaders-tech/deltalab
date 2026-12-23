/*
This file configures the frontend build and tests. The site has two pages:
index.html is the landing page at "/", app.html is the React app for every other address (/login, /projects, ...).
Edit this file when Vite plugins, the page entries, frontend test setup, or build settings change.
Copy a config pattern here when you add another shared frontend build setting.
*/

import { defineConfig } from "vitest/config";
import { createLogger, loadEnv, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

/** In dev and preview, send app addresses like /projects/5 to app.html, the same way nginx does in production. */
function appFallback(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const path = (req.url ?? "/").split("?")[0];
    // Only page loads in the browser (they accept text/html); scripts, styles and API calls pass through unchanged.
    const wantsPage = (req.headers.accept ?? "").includes("text/html");
    const isAppPage = wantsPage && path !== "/" && path !== "/index.html" && !path.includes(".") && !/^\/(api|@)/.test(path);
    if (isAppPage) {
      req.url = "/app.html";
    }
    next();
  };
  return {
    name: "deltalab-app-fallback",
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_DEV_PROXY_TARGET?.trim();
  const baseLogger = createLogger();
  const logger = {
    ...baseLogger,
    error(message: string, options?: Parameters<typeof baseLogger.error>[1]) {
      const isKnownWsDisconnect =
        (message.includes("ws proxy error:") || message.includes("ws proxy socket error:")) && (message.includes("EPIPE") || message.includes("ECONNRESET"));

      if (isKnownWsDisconnect) {
        return;
      }
      baseLogger.error(message, options);
    },
  };

  return {
    customLogger: logger,
    appType: "mpa",
    plugins: [react(), appFallback()],
    build: {
      // three.js alone is about 0.6 MB; it is loaded only by the landing page and the lab. The physics engine of the
      // olympiad tables (Rapier, WebAssembly inside, about 4.3 MB, 1.7 MB gzipped) is its own chunk, loaded only there.
      chunkSizeWarningLimit: 4500,
      rollupOptions: {
        input: {
          landing: resolve(__dirname, "index.html"),
          app: resolve(__dirname, "app.html"),
        },
      },
    },
    server: proxyTarget
      ? {
          proxy: {
            "/api": {
              target: proxyTarget,
              changeOrigin: true,
            },
          },
        }
      : undefined,
    preview: proxyTarget
      ? {
          proxy: {
            "/api": {
              target: proxyTarget,
              changeOrigin: true,
            },
          },
        }
      : undefined,
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: "./vitest.setup.ts",
      exclude: ["tests/**", "node_modules/**", "dist/**"],
      // Tests skip CSS by default; landing.test.ts, accent.test.ts and others read these stylesheets as text ("?raw") to check
      // rules from reports.
      css: { include: [/landing\.css/, /app\.css/, /langSelect\.css/, /quickPanel\.css/, /tokens\.css/, /ui\.css/] },
    },
  };
});
