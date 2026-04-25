import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { fcmSupported, requestFcmToken, onForegroundMessage } from "@/lib/firebase";
import { toast } from "@/hooks/use-toast";

export function useFcm() {
  const { user } = useAuth();
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );
  const [token, setToken] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const syncedRef = useRef(false);

  useEffect(() => {
    fcmSupported().then(setSupported);
  }, []);

  const persistToken = useCallback(
    async (tk: string) => {
      if (!user) return;
      const { error } = await supabase
        .from("fcm_tokens")
        .upsert(
          {
            user_id: user.id,
            token: tk,
            device_type: "web",
            user_agent: navigator.userAgent,
            last_used_at: new Date().toISOString(),
          },
          { onConflict: "token" }
        );
      if (error) console.error("fcm token persist error", error);
    },
    [user]
  );

  const enable = useCallback(async () => {
    if (!supported) return { ok: false, reason: "unsupported" as const };
    if (!user) return { ok: false, reason: "no-user" as const };

    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
      setPermission(perm);
    }
    if (perm !== "granted") return { ok: false, reason: "denied" as const };

    const tk = await requestFcmToken();
    if (!tk) return { ok: false, reason: "token-failed" as const };
    setToken(tk);
    await persistToken(tk);
    return { ok: true as const };
  }, [supported, user, persistToken]);

  // Auto-sync existing token when permission already granted
  useEffect(() => {
    if (!supported || !user || syncedRef.current) return;
    if (Notification.permission !== "granted") return;
    syncedRef.current = true;
    (async () => {
      try {
        const tk = await requestFcmToken();
        if (tk) {
          setToken(tk);
          await persistToken(tk);
        }
      } catch (e) {
        console.error("fcm auto-sync error", e);
      }
    })();
  }, [supported, user, persistToken]);

  // Foreground messages → toast
  useEffect(() => {
    if (!supported || !user) return;
    let unsub: (() => void) | undefined;
    onForegroundMessage((payload) => {
      const title = payload?.notification?.title || payload?.data?.title || "Notification";
      const body = payload?.notification?.body || payload?.data?.body || "";
      toast({ title, description: body });
    }).then((u) => {
      if (typeof u === "function") unsub = u;
    });
    return () => {
      if (unsub) unsub();
    };
  }, [supported, user]);

  return { supported, permission, token, enable };
}
