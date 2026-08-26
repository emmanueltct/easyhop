import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Mail, Check, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/formatters";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  handled: boolean;
  created_at: string;
}

const ContactMessagesPanel = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHandled, setShowHandled] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("contact_messages")
      .select("id, name, email, message, handled, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) toast.error("Failed to load contact messages");
    setMessages((data as ContactMessage[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const markHandled = async (id: string) => {
    const { error } = await supabase
      .from("contact_messages")
      .update({ handled: true, handled_by: user?.id ?? null, handled_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      toast.error("Could not update the message");
      return;
    }
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, handled: true } : m)));
  };

  const visible = showHandled ? messages : messages.filter((m) => !m.handled);
  const pendingCount = messages.filter((m) => !m.handled).length;

  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Contact form enquiries</h3>
          {pendingCount > 0 && <Badge variant="destructive">{pendingCount} new</Badge>}
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowHandled((v) => !v)}>
          {showHandled ? "Show pending only" : "Show all"}
        </Button>
      </div>

      <div className="max-h-72 overflow-y-auto divide-y">
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No enquiries to review.</p>
        ) : (
          visible.map((m) => (
            <div key={m.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{m.name}</p>
                  <a
                    href={`mailto:${m.email}`}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    <Mail className="h-3 w-3" aria-hidden="true" /> {m.email}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{formatDateTime(m.created_at)}</span>
                  {m.handled ? (
                    <Badge variant="outline">Handled</Badge>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => markHandled(m.id)}>
                      <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Mark handled
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{m.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ContactMessagesPanel;
