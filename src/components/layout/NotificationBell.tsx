import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Trash2, BellOff, BellRing, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePushSubscription } from "@/hooks/usePushSubscription";
import { playNotificationSound, isNotificationMuted, setNotificationMuted } from "@/lib/push";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";

interface Notification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  action_url?: string | null;
  category?: string | null;
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(isNotificationMuted());
  const { supported, permission, subscribed, enable, disable } = usePushSubscription();
  const initialLoad = useRef(true);

  const toggleMute = () => {
    const next = !muted;
    setNotificationMuted(next);
    setMuted(next);
    toast.success(next ? "Notification sounds muted" : "Notification sounds enabled");
  };

  const fetchNotifications = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    setNotifications((data as Notification[]) || []);
  };

  useEffect(() => {
    fetchNotifications();
    if (!user) return;
    const channel = supabase
      .channel("notifications-" + user.id)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (_payload) => {
          // De-duplicate: useFcm handles foreground toasts, and the FCM service worker
          // shows OS notifications when the page is hidden. We just play a sound and
          // refresh the unread list/badge here.
          if (!initialLoad.current) {
            playNotificationSound();
          }
          fetchNotifications();
        }
      )
      .subscribe();
    initialLoad.current = false;
    return () => { supabase.removeChannel(channel); };
  }, [user, navigate]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllRead = async () => {
    if (!user) return;
    await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const markRead = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const deleteNotification = async (id: string) => {
    await supabase.from("notifications").delete().eq("id", id);
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const handleClick = (n: Notification) => {
    if (!n.read) markRead(n.id);
    if (n.action_url) {
      setOpen(false);
      navigate(n.action_url);
    }
  };

  const handleEnablePush = async () => {
    const res = await enable();
    if (res.ok) {
      toast.success("Desktop notifications enabled");
    } else if (res.reason === "denied") {
      toast.error("Permission denied. Enable notifications in browser settings.");
    } else if (res.reason === "unsupported") {
      toast.error("Push notifications not supported in this browser");
    } else {
      toast.error("Could not enable notifications");
    }
  };

  if (!user) return null;

  const showEnablePrompt = supported && permission !== "denied" && !subscribed;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : "Notifications"
          }
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-xs font-bold text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[calc(100vw-1rem)] max-w-96 p-0" align="end" sideOffset={8} collisionPadding={8}>
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h4 className="font-semibold text-foreground text-sm">Notifications</h4>
          <div className="flex items-center gap-3">
            <button
              onClick={toggleMute}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
              aria-label={muted ? "Unmute notification sounds" : "Mute notification sounds"}
              title={muted ? "Unmute notification sounds" : "Mute notification sounds"}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? "Muted" : "Sound"}
            </button>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-xs text-primary hover:underline">Mark all read</button>
            )}
          </div>
        </div>

        {showEnablePrompt && (
          <div className="border-b bg-primary/5 px-4 py-3 flex items-start gap-2">
            <BellRing className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-medium text-foreground">Get desktop alerts</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Receive updates even when the tab is hidden.
                {typeof window !== "undefined" &&
                  !window.matchMedia?.("(display-mode: standalone)").matches &&
                  " Install the app for delivery when your browser is closed."}
              </p>
              <Button size="sm" className="mt-2 h-7 text-xs" onClick={handleEnablePush}>Enable</Button>
            </div>
          </div>
        )}
        {subscribed && (
          <div className="border-b px-4 py-2 flex items-center justify-between">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <BellRing className="h-3 w-3 text-primary" />
              {typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches
                ? "App alerts on (works when closed)"
                : "Desktop alerts on"}
            </span>
            <button onClick={disable} className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1">
              <BellOff className="h-3 w-3" /> Disable
            </button>
          </div>
        )}

        <div className="max-h-[350px] overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications</p>
          ) : (
            notifications.map(n => (
              <div
                key={n.id}
                className={`border-b px-4 py-3 cursor-pointer hover:bg-muted/50 ${!n.read ? "bg-primary/5" : ""} group`}
                onClick={() => handleClick(n)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{n.message}</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteNotification(n.id); }}
                    aria-label="Delete notification"
                    className="text-muted-foreground hover:text-destructive transition-colors ml-2 shrink-0 p-1 -m-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
