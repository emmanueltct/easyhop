// Firebase web SDK initialization.
// These config values are PUBLIC (same category as the Supabase anon key) — safe to commit.
import { initializeApp, getApps, getApp } from "firebase/app";
import { getMessaging, getToken, onMessage, isSupported, type Messaging } from "firebase/messaging";

export const firebaseConfig = {
  apiKey: "AIzaSyBlXMGS7pUh5JYCjKt4jfQsd0teqze1DB8",
  authDomain: "iostest-5a2eb.firebaseapp.com",
  projectId: "iostest-5a2eb",
  messagingSenderId: "1081038863934",
  appId: "1:1081038863934:web:eeea43b8c062a038959b6f",
};

export const VAPID_KEY =
  "BA_5iWaOWuHyrBnJKFhLx6PPaFE4dHVqNQqtFm23lczxCnBr7YbVF1vo5ZVysWPdUsl5WV1dZ8nG9DBW_tb8jmE";

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

let messagingInstance: Messaging | null = null;
let supportedChecked = false;
let supportedValue = false;

export async function fcmSupported(): Promise<boolean> {
  if (supportedChecked) return supportedValue;
  supportedChecked = true;
  try {
    supportedValue = (await isSupported()) && "serviceWorker" in navigator && "Notification" in window;
  } catch {
    supportedValue = false;
  }
  return supportedValue;
}

export async function getMessagingInstance(): Promise<Messaging | null> {
  if (!(await fcmSupported())) return null;
  if (!messagingInstance) messagingInstance = getMessaging(firebaseApp);
  return messagingInstance;
}

export async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    // Dedicated scope (Firebase SDK default) so this worker never replaces the
    // app service worker registered at scope "/".
    const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
      scope: "/firebase-cloud-messaging-push-scope",
    });
    await navigator.serviceWorker.ready;

    await navigator.serviceWorker.ready;
    return reg;
  } catch (e) {
    console.error("FCM SW register failed", e);
    return null;
  }
}

export async function requestFcmToken(): Promise<string | null> {
  const messaging = await getMessagingInstance();
  if (!messaging) return null;
  const reg = await registerFcmServiceWorker();
  if (!reg) return null;
  try {
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: reg,
    });
    return token || null;
  } catch (e) {
    console.error("getToken failed", e);
    return null;
  }
}

export async function onForegroundMessage(handler: (payload: any) => void) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, handler);
}
