import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  pushSupported,
  registerServiceWorker,
  subscribeToPush,
  subscriptionToPayload,
} from "@/lib/push";

export function usePushSubscription() {
  const { user } = useAuth();
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );
  const [subscribed, setSubscribed] = useState(false);
  const [supported] = useState<boolean>(pushSupported());
  const syncedRef = useRef(false);

  const syncSubscription = useCallback(async (endpointPayload: ReturnType<typeof subscriptionToPayload>) => {
    if (!user) return { ok: false as const, reason: "no-user" as const };

    // Delete any existing row(s) for this endpoint first (handles re-subscribe across users
    // and avoids both 23505 duplicate-key and RLS update violations), then insert fresh.
    await supabase.from("push_subscriptions").delete().eq("endpoint", endpointPayload.endpoint);

    const { error } = await supabase.from("push_subscriptions").insert({
      user_id: user.id,
      endpoint: endpointPayload.endpoint,
      p256dh: endpointPayload.p256dh,
      auth: endpointPayload.auth,
      user_agent: navigator.userAgent,
      last_used_at: new Date().toISOString(),
    });

    if (error) {
      console.error("push insert error", error);
      return { ok: false as const, reason: "persist-failed" as const };
    }

    setSubscribed(true);
    return { ok: true as const };
  }, [user]);

  useEffect(() => {
    syncedRef.current = false;
    setSubscribed(false);
    setPermission(typeof Notification !== "undefined" ? Notification.permission : "denied");
  }, [user?.id]);

  const enable = useCallback(async () => {
    if (!supported) return { ok: false, reason: "unsupported" as const };
    if (!user) return { ok: false, reason: "no-user" as const };

    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
      setPermission(perm);
    }
    if (perm !== "granted") return { ok: false, reason: "denied" as const };

    const reg = await registerServiceWorker();
    if (!reg) return { ok: false, reason: "sw-failed" as const };

    const sub = await subscribeToPush(reg);
    if (!sub) return { ok: false, reason: "subscribe-failed" as const };

    const payload = subscriptionToPayload(sub);
    return syncSubscription(payload);
  }, [supported, user, syncSubscription]);

  const disable = useCallback(async () => {
    if (!supported || !user) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
    setSubscribed(false);
  }, [supported, user]);

  // Auto-sync existing subscription on login (no prompt)
  useEffect(() => {
    if (!supported || !user || syncedRef.current) return;
    syncedRef.current = true;
    (async () => {
      try {
        const reg = await registerServiceWorker();
        if (!reg) return;
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") {
          const payload = subscriptionToPayload(sub);
          await syncSubscription(payload);
        }
      } catch (e) {
        console.error("push sync error", e);
      }
    })();
  }, [supported, user, syncSubscription]);

  return { supported, permission, subscribed, enable, disable };
}
