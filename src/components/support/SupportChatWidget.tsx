import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle, X, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { toast } from "sonner";

interface Msg {
  id: string;
  user_id: string;
  sender_id: string;
  from_admin: boolean;
  body: string;
  created_at: string;
  read_at?: string | null;
}

const STORAGE_KEY = "sokofresh.support.btn.pos";
const BTN_SIZE = 56;

const bottomInset = (width: number) => (width < 768 ? 96 : 20);

const SupportChatWidget = () => {
  const { user } = useAuth();
  const { isOpen: cartOpen } = useCart();
  const location = useLocation();
  // Keep the mobile shopping screens (and the profile hub) clear of the floating button; show it on orders.
  const hideOnMobileChat = !location.pathname.startsWith("/my-orders");
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 20, y: 100 };
    const defaultY = window.innerHeight - BTN_SIZE - bottomInset(window.innerWidth);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        return { x: saved.x, y: Math.min(saved.y, defaultY) };
      }
    } catch {}
    return {
      x: window.innerWidth - BTN_SIZE - 20,
      y: defaultY,
    };
  });
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const offsetRef = useRef({ x: 0, y: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);

  // Clamp position to viewport on resize
  const clamp = useCallback((x: number, y: number) => {
    const w = window.innerWidth - BTN_SIZE - 8;
    const h = window.innerHeight - BTN_SIZE - (window.innerWidth < 768 ? 88 : 8);
    return { x: Math.max(8, Math.min(w, x)), y: Math.max(8, Math.min(h, y)) };
  }, []);

  useEffect(() => {
    const onResize = () => setPos((p) => clamp(p.x, p.y));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  // Persist
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    } catch {}
  }, [pos]);

  // Drag handlers
  const onPointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    movedRef.current = false;
    offsetRef.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const nx = e.clientX - offsetRef.current.x;
    const ny = e.clientY - offsetRef.current.y;
    if (Math.abs(nx - pos.x) > 3 || Math.abs(ny - pos.y) > 3) movedRef.current = true;
    setPos(clamp(nx, ny));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (draggingRef.current) {
      draggingRef.current = false;
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      if (!movedRef.current) setOpen((o) => !o);
    }
  };

  // Load + subscribe
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("support_messages")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(200);
    setMsgs((data as Msg[]) || []);
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMsgs([]);
      return;
    }
    load();
    const ch = supabase
      .channel(`support-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          setMsgs((prev) => [...prev, payload.new as Msg]);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, load]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    if (open && user) {
      const unreadIds = msgs.filter((m) => m.from_admin && !m.read_at).map((m) => m.id);
      if (unreadIds.length) {
        const nowIso = new Date().toISOString();
        setMsgs((prev) => prev.map((m) => (unreadIds.includes(m.id) ? { ...m, read_at: nowIso } : m)));
        supabase
          .from("support_messages")
          .update({ read_at: nowIso })
          .in("id", unreadIds)
          .then(() => {});
      }
    }
  }, [open, msgs, user]);

  useEffect(() => {
    if (cartOpen) setOpen(false);
  }, [cartOpen]);

  const send = async () => {
    if (!user) {
      toast.error("Please sign in to chat with support");
      return;
    }
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    const { error } = await supabase.from("support_messages").insert({
      user_id: user.id,
      sender_id: user.id,
      from_admin: false,
      body,
    });
    setSending(false);
    if (error) {
      toast.error("Failed to send message");
      return;
    }
    setDraft("");
  };

  if (!user || cartOpen) return null;

  const unread = msgs.filter((m) => m.from_admin && !m.read_at).length;

  return (
    <>
      {/* Floating button */}
      <button
        aria-label="Chat with support"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{ left: pos.x, top: pos.y, width: BTN_SIZE, height: BTN_SIZE, touchAction: "none" }}
        className={`fixed ${open ? "z-[96]" : "z-40"} ${hideOnMobileChat ? "hidden md:flex" : "flex"} items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl hover:scale-105 transition-transform select-none`}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!open && unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread}
          </span>
        )}
      </button>

      {/* Chat panel */}
      {open && (
        <div
          className="fixed z-[95] bottom-4 right-4 sm:bottom-6 sm:right-6 w-[92vw] max-w-sm h-[70vh] max-h-[520px] rounded-2xl border bg-background shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between border-b bg-primary px-4 py-3 text-primary-foreground">
            <div>
              <p className="font-semibold text-sm">Chat with support</p>
              <p className="text-[10px] opacity-80">We usually reply within a few minutes</p>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-1 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/30">
            {msgs.length === 0 && (
              <p className="text-center text-xs text-muted-foreground py-8">
                Say hi 👋 — an admin will get back to you here.
              </p>
            )}
            {msgs.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.from_admin ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                    m.from_admin
                      ? "bg-background border text-foreground rounded-bl-sm"
                      : "bg-primary text-primary-foreground rounded-br-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-0.5 text-[9px] ${m.from_admin ? "text-muted-foreground" : "text-primary-foreground/70"}`}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex gap-2 border-t bg-background p-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 1000))}
              placeholder="Type a message…"
              className="flex-1 rounded-full border bg-muted/40 px-4 py-2 text-sm outline-none focus:border-primary focus:bg-background"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
              aria-label="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default SupportChatWidget;
