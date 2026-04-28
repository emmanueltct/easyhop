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
  const inflightRef = useRef<Promise<any> | null>(null);

  const syncSubscription = useCallback(async (endpointPayload: ReturnType<typeof subscriptionToPayload>) => {
    if (!user) return { ok: false as const, reason: "no-user" as const };

    // Serialize concurrent calls (auto-sync on login + manual enable) to avoid
    // 23505 duplicate-key races against push_subscriptions_endpoint_key.
    if (inflightRef.current) {
      try { await inflightRef.current; } catch {}
    }

    const run = (async () => {
      // Use a SECURITY DEFINER RPC that atomically reassigns the endpoint to the
      // current user. This avoids the RLS gap where a row owned by another user
      // (or a stale row) blocks the insert with a unique-constraint violation.
      const { error } = await supabase.rpc("upsert_push_subscription", {
        _endpoint: endpointPayload.endpoint,
        _p256dh: endpointPayload.p256dh,
        _auth: endpointPayload.auth,
        _user_agent: navigator.userAgent,
      });

      if (error) {
        console.error("push upsert error", error);
        return { ok: false as const, reason: "persist-failed" as const };
      }

      setSubscribed(true);
      return { ok: true as const };
    })();

    inflightRef.current = run;
    try {
      return await run;
    } finally {
      if (inflightRef.current === run) inflightRef.current = null;
    }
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
    if (!supported || !user || syncedRef.current) return undefined;
    syncedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const reg = await registerServiceWorker();
        if (cancelled || !reg) return;
        const sub = await reg.pushManager.getSubscription();
        if (cancelled) return;
        if (sub && typeof Notification !== "undefined" && Notification.permission === "granted") {
          const payload = subscriptionToPayload(sub);
          await syncSubscription(payload);
        }
      } catch (e) {
        console.error("push sync error", e);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported, user?.id]);

  return { supported, permission, subscribed, enable, disable };
}
