// Public VAPID key for Web Push (safe to expose).
// Must match the VAPID_PUBLIC_KEY secret used by the send-push edge function.
import { PUSH_SW_PATH } from "@/lib/pwa";

export const VAPID_PUBLIC_KEY =
  "BKXUuTjs8ISxuJKOW0ATBV86_zeBEUYLxOKEcMq_fdrw05Z_-x3mq7cVxZMsECKW8-R98v0oVCGb3kEFnfXUB4g";


function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  try {
    // In production this is the Workbox SW, which importScripts('/push-sw.js')
    // so push handlers live in the same single worker at scope "/".
    const reg = await navigator.serviceWorker.register(PUSH_SW_PATH, { scope: "/" });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (e) {
    console.error("SW registration failed", e);
    return null;
  }
}


export async function subscribeToPush(
  reg: ServiceWorkerRegistration
): Promise<PushSubscription | null> {
  try {
    const existing = await reg.pushManager.getSubscription();
    if (existing) return existing;
    const key = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    const buf = key.buffer.slice(
      key.byteOffset,
      key.byteOffset + key.byteLength
    ) as ArrayBuffer;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: buf,
    });
    return sub;
  } catch (e) {
    console.error("Push subscribe failed", e);
    return null;
  }
}

export function subscriptionToPayload(sub: PushSubscription) {
  const json = sub.toJSON();
  return {
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh ?? "",
    auth: json.keys?.auth ?? "",
  };
}

export const NOTIF_MUTE_KEY = "notif_sound_muted";

export function isNotificationMuted() {
  try { return localStorage.getItem(NOTIF_MUTE_KEY) === "1"; } catch { return false; }
}

export function setNotificationMuted(muted: boolean) {
  try { localStorage.setItem(NOTIF_MUTE_KEY, muted ? "1" : "0"); } catch {}
}

export function playNotificationSound() {
  if (isNotificationMuted()) return;
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.18);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.32);
  } catch {
    // no-op
  }
}
