import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { MessageCircle, Send, Search } from "lucide-react";
import { formatDateTime } from "@/lib/formatters";
import ContactMessagesPanel from "@/components/admin/ContactMessagesPanel";

interface Msg {
  id: string;
  user_id: string;
  sender_id: string;
  from_admin: boolean;
  body: string;
  created_at: string;
}

const AdminSupportChat = () => {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [profiles, setProfiles] = useState<Record<string, { full_name: string; email: string }>>({});
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const { data } = await supabase
      .from("support_messages")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(2000);
    const list = (data as Msg[]) || [];
    setMsgs(list);
    const ids = [...new Set(list.map((m) => m.user_id))];
    if (ids.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("user_id, full_name, email")
        .in("user_id", ids);
      const map: Record<string, { full_name: string; email: string }> = {};
      (profs || []).forEach((p: any) => {
        map[p.user_id] = { full_name: p.full_name || "Customer", email: p.email || "" };
      });
      setProfiles(map);
    }
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("support-admin")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages" },
        (payload) => setMsgs((prev) => [...prev, payload.new as Msg])
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [active, msgs]);

  const threads = useMemo(() => {
    const map = new Map<string, { last: Msg; count: number; unread: number }>();
    msgs.forEach((m) => {
      const cur = map.get(m.user_id);
      if (!cur) map.set(m.user_id, { last: m, count: 1, unread: !m.from_admin ? 1 : 0 });
      else {
        cur.count++;
        if (!m.from_admin) cur.unread++;
        if (new Date(m.created_at) > new Date(cur.last.created_at)) cur.last = m;
      }
    });
    return Array.from(map.entries())
      .map(([uid, v]) => ({ uid, ...v }))
      .filter((t) => {
        if (!search) return true;
        const p = profiles[t.uid];
        const q = search.toLowerCase();
        return (
          t.uid.includes(q) ||
          (p?.full_name || "").toLowerCase().includes(q) ||
          (p?.email || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at));
  }, [msgs, profiles, search]);

  const activeMsgs = useMemo(
    () => msgs.filter((m) => m.user_id === active),
    [msgs, active]
  );

  const reply = async () => {
    if (!user || !active) return;
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    const { error } = await supabase.from("support_messages").insert({
      user_id: active,
      sender_id: user.id,
      from_admin: true,
      body,
    });
    setSending(false);
    if (error) {
      toast.error("Failed to send");
      return;
    }
    setDraft("");
  };

  return (
    <div className="space-y-4">
      <ContactMessagesPanel />
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4 h-[70vh] min-h-[420px]">
      <div className="rounded-xl border bg-card overflow-hidden flex flex-col">
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search…"
              className="w-full rounded-lg border bg-background pl-7 pr-2 py-1.5 text-xs outline-none focus:border-primary"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {threads.length === 0 && (
            <p className="p-4 text-center text-xs text-muted-foreground">No conversations yet</p>
          )}
          {threads.map((t) => {
            const p = profiles[t.uid];
            return (
              <button
                key={t.uid}
                onClick={() => setActive(t.uid)}
                className={`w-full text-left px-3 py-2 border-b hover:bg-muted/40 ${
                  active === t.uid ? "bg-primary/5 border-l-2 border-l-primary" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm truncate">{p?.full_name || "Customer"}</p>
                  {t.unread > 0 && (
                    <span className="rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">
                      {t.unread}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground truncate">{t.last.body}</p>
                <p className="text-[10px] text-muted-foreground">{formatDateTime(t.last.created_at)}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border bg-card flex flex-col overflow-hidden">
        {!active ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2">
            <MessageCircle className="h-10 w-10 opacity-50" />
            <p className="text-sm">Select a conversation</p>
          </div>
        ) : (
          <>
            <div className="border-b p-3">
              <p className="font-semibold text-sm">{profiles[active]?.full_name || "Customer"}</p>
              <p className="text-xs text-muted-foreground">{profiles[active]?.email}</p>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/20">
              {activeMsgs.map((m) => (
                <div key={m.id} className={`flex ${m.from_admin ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                      m.from_admin
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-background border text-foreground rounded-bl-sm"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-0.5 text-[9px] ${m.from_admin ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                      {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                reply();
              }}
              className="flex gap-2 border-t bg-background p-2"
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 1000))}
                placeholder="Reply…"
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
          </>
        )}
      </div>
      </div>
    </div>
  );
};

export default AdminSupportChat;
