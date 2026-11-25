import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./ds/styles.css";
import "./theme/manga.css";
import "./app/app.css";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { init } from "./app/data/store";
import { registerSW } from "./app/pwa";
import { toast } from "./app/ui/toast";
import { applyUpdate } from "./app/pwa";

registerSW(() => toast("A new version of Kas is ready", { action: { label: "Update", run: applyUpdate }, duration: Infinity }));

window.addEventListener("kas:save-error", () => toast("Couldn't save to this phone's storage. Export a backup now."));

init()
  .catch((err) => {
    console.error("[kas] failed to open storage", err);
    toast("Couldn't open storage. Private browsing can block it.");
  })
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
