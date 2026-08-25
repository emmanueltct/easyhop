// Single, guarded registrar for the app service worker (/sw.js).
// The generated Workbox SW importScripts('/push-sw.js'), so this same worker
// also handles Web Push events — there is only ever ONE worker in scope "/".

const APP_SW_PATH = "/sw.js";
// Dev/preview: the Workbox SW is not generated, so push uses the raw push worker.
export const PUSH_SW_PATH = import.meta.env.PROD ? APP_SW_PATH : "/push-sw.js";

export function swRegistrationBlocked(): boolean {
  if (typeof window === "undefined") return true;
  if (!import.meta.env.PROD) return true;
  if (window.self !== window.top) return true;

  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  if (new URLSearchParams(window.location.search).has("sw") &&
      new URLSearchParams(window.location.search).get("sw") === "off") return true;

  return false;
}

async function unregisterAppSw() {
  if (!("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    regs
      .filter((r) => (r.active?.scriptURL || r.waiting?.scriptURL || "").endsWith(APP_SW_PATH))
      .map((r) => r.unregister())
  );
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  if (swRegistrationBlocked()) {
    await unregisterAppSw().catch(() => {});
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register(APP_SW_PATH, { scope: "/" });
    // Pick up new deployments without a manual cache clear.
    reg.addEventListener("updatefound", () => {
      const sw = reg.installing;
      sw?.addEventListener("statechange", () => {
        if (sw.state === "installed" && navigator.serviceWorker.controller) {
          // autoUpdate + skipWaiting is configured; the next navigation is fresh.
          reg.update().catch(() => {});
        }
      });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    return reg;
  } catch (e) {
    console.error("App SW registration failed", e);
    return null;
  }
}
