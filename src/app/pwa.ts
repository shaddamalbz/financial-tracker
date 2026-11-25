import { useSyncExternalStore } from "react";

/* Service worker client: registration + "update available" state.
   A new version installs in the background and waits; the app shows a
   toast, and only reloads when the user says so (never mid-entry). */

let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function registerSW(onUpdate: () => void) {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      const track = (sw: ServiceWorker | null) => {
        if (!sw) return;
        const check = () => {
          // "installed" while another worker controls the page = an update
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            waiting = sw;
            emit();
            onUpdate();
          }
        };
        sw.addEventListener("statechange", check);
        check();
      };
      track(reg.waiting);
      reg.addEventListener("updatefound", () => track(reg.installing));
      // Phones keep PWAs open for days: look for updates when it comes back
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    } catch (err) {
      console.warn("[kas] service worker registration failed", err);
    }
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}

export function applyUpdate() {
  waiting?.postMessage({ type: "SKIP_WAITING" });
}

export async function checkForUpdate(): Promise<boolean> {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return false;
  await reg.update();
  return !!(reg.waiting || reg.installing);
}

export function useUpdateReady() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => waiting !== null,
  );
}

/* Install prompt (Android Chrome). iOS has none: Share → Add to Home Screen. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let installEvent: BeforeInstallPromptEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e as BeforeInstallPromptEvent;
  emit();
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  emit();
});

export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function useCanInstall() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => installEvent !== null,
  );
}

export async function promptInstall() {
  if (!installEvent) return;
  await installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  emit();
}

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
