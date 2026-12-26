import { useEffect, useState, useRef } from "react";
import { BellRing, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { usePushSubscription } from "@/hooks/usePushSubscription";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const ONBOARDING_KEY = "engagement-onboarding-shown";
const FIRST_NOTIF_KEY = "engagement-first-notif-shown";

type Trigger = "onboarding" | "first-notification" | null;

export default function EngagementPrompt() {
  const { user } = useAuth();
  const { supported, permission, subscribed, enable } = usePushSubscription();
  const { installed, canInstall, promptInstall, dismissedRecently, markDismissed } = usePWAInstall();
  const [trigger, setTrigger] = useState<Trigger>(null);
  const channelRef = useRef<any>(null);
  const checkedOnboardingRef = useRef(false);

  // Onboarding: show shortly after login if user hasn't seen it
  useEffect(() => {
    if (!user || checkedOnboardingRef.current) return;
    checkedOnboardingRef.current = true;

    const shown = localStorage.getItem(`${ONBOARDING_KEY}:${user.id}`);
    if (shown) return;
    if (dismissedRecently() && (subscribed || permission === "denied")) return;

    // Delay so it doesn't interrupt initial page load
    const t = setTimeout(() => {
      if (!subscribed || (!installed && canInstall)) {
        setTrigger("onboarding");
      } else {
        localStorage.setItem(`${ONBOARDING_KEY}:${user.id}`, "1");
      }
    }, 3500);
    return () => clearTimeout(t);
  }, [user, subscribed, installed, canInstall, permission, dismissedRecently]);

  // First-notification trigger: listen for first incoming notification
  useEffect(() => {
    if (!user) return;
    const key = `${FIRST_NOTIF_KEY}:${user.id}`;
    if (localStorage.getItem(key)) return;
    // Only meaningful if push isn't fully set up or app not installed
    if (subscribed && installed) {
      localStorage.setItem(key, "1");
      return;
    }

    const channel = supabase
      .channel(`engagement-first-notif-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          if (localStorage.getItem(key)) return;
          localStorage.setItem(key, "1");
          if (!subscribed || (!installed && canInstall)) {
            setTrigger("first-notification");
          }
        }
      )
      .subscribe();
    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, subscribed, installed, canInstall]);

  if (!user || !trigger) return null;

  const handleClose = () => {
    if (trigger === "onboarding" && user) {
      localStorage.setItem(`${ONBOARDING_KEY}:${user.id}`, "1");
    }
    if (!installed) markDismissed();
    setTrigger(null);
  };

  const handleEnableNotifications = async () => {
    const res = await enable();
    if (res.ok) {
      toast.success("Notifications enabled");
    } else if (res.reason === "denied") {
      toast.error("Permission denied. Enable in your browser settings.");
    } else if (res.reason === "unsupported") {
      toast.error("Not supported in this browser");
    }
  };

  const handleInstall = async () => {
    const res = await promptInstall();
    if (res.ok) {
      toast.success("App installed");
      handleClose();
    }
  };

  const showNotifAction = supported && !subscribed && permission !== "denied";
  const showInstallAction = !installed && canInstall;

  if (!showNotifAction && !showInstallAction) return null;

  const title =
    trigger === "first-notification"
      ? "Stay in the loop"
      : "Welcome — get the best experience";
  const description =
    trigger === "first-notification"
      ? "You just got a notification! Enable alerts and install the app so you never miss order updates."
      : "Enable notifications and install the app to get real-time order updates, even when your browser is closed.";

  return (
    <div className="fixed bottom-40 right-4 z-[60] w-[calc(100%-2rem)] max-w-sm animate-in slide-in-from-bottom-4 fade-in duration-300 md:bottom-6 md:right-24">
      <div className="rounded-xl border bg-background shadow-lg overflow-hidden">
        <div className="flex items-start gap-3 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <BellRing className="h-4 w-4 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          </div>
          <button
            onClick={handleClose}
            className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-2 border-t bg-muted/30 px-4 py-3">
          {showNotifAction && (
            <Button size="sm" className="flex-1 h-8 text-xs gap-1.5" onClick={handleEnableNotifications}>
              <BellRing className="h-3.5 w-3.5" />
              Enable Alerts
            </Button>
          )}
          {showInstallAction && (
            <Button
              size="sm"
              variant={showNotifAction ? "outline" : "default"}
              className="flex-1 h-8 text-xs gap-1.5"
              onClick={handleInstall}
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
