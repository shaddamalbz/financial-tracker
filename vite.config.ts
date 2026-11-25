import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

/* Service worker build step (no PWA library).
   public/sw.template.js is copied to dist/sw.js with two values filled in:
   the list of every built file to precache, and a version hash of that list.
   A new build = a new hash = the browser sees a changed sw.js and offers
   the update. In dev there's no service worker at all. */
function serviceWorker(): Plugin {
  return {
    name: "kas-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const publicFiles = ["manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "favicon.svg"];
      const precache = ["./", ...files, ...publicFiles].map((f) => (f === "./" ? f : `./${f}`));
      const version = createHash("sha256").update(precache.join("\n")).update(String(Date.now())).digest("hex").slice(0, 10);
      const template = readFileSync("src/sw/sw.template.js", "utf8");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template.replaceAll("__PRECACHE__", JSON.stringify(precache)).replaceAll("__VERSION__", version),
      });
    },
  };
}

// Relative base: the app works from any folder (GitHub Pages /kas-app/, or a
// custom domain root) and the service worker scope follows it.
export default defineConfig({
  base: "./",
  plugins: [react(), serviceWorker()],
  server: { port: 5288 },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "0.0.0"),
  },
});
