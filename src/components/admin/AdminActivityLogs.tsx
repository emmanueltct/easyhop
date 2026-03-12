import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ClipboardList, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface LogEntry {
  id: string;
  admin_id: string;
  action: string;
  affected_user_id: string | null;
  reason: string | null;
  details: any;
  created_at: string;
  admin_name?: string;
  affected_name?: string;
}

const PAGE_SIZE = 15;

const actionLabel: Record<string, { label: string; color: string }> = {
  role_change: { label: "Role Change", color: "bg-accent/10 text-accent-foreground" },
  user_deleted: { label: "User Deleted", color: "bg-destructive/10 text-destructive" },
  user_blacklisted: { label: "Blacklisted", color: "bg-destructive/10 text-destructive" },
  user_unblacklisted: { label: "Unblacklisted", color: "bg-primary/10 text-primary" },
  user_updated: { label: "User Updated", color: "bg-secondary/10 text-secondary-foreground" },
  cart_cleared: { label: "Cart Cleared", color: "bg-destructive/10 text-destructive" },
  cart_item_removed: { label: "Item Removed", color: "bg-muted text-muted-foreground" },
};

export default function AdminActivityLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    const { data: logsData } = await supabase
      .from("admin_activity_logs")
      .select("*")
      .order("created_at", { ascending: false });
    
    const { data: profiles } = await supabase.from("profiles").select("user_id, full_name");
    
    if (!logsData) { setLoading(false); return; }

    const enriched: LogEntry[] = logsData.map((log: any) => ({
      ...log,
      admin_name: profiles?.find((p: any) => p.user_id === log.admin_id)?.full_name || "Admin",
      affected_name: log.affected_user_id
        ? profiles?.find((p: any) => p.user_id === log.affected_user_id)?.full_name || "Deleted User"
        : null,
    }));
    setLogs(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchLogs(); }, []);

  const filtered = logs.filter(l => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      l.action.includes(s) ||
      l.admin_name?.toLowerCase().includes(s) ||
      l.affected_name?.toLowerCase().includes(s) ||
      l.reason?.toLowerCase().includes(s)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search logs..." className="pl-10" />
        </div>
        <span className="text-sm text-muted-foreground">{filtered.length} log{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Admin</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Action</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Affected User</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Reason</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Details</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(l => {
                const actionInfo = actionLabel[l.action] || { label: l.action, color: "bg-muted text-muted-foreground" };
                return (
                  <motion.tr
                    key={l.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="border-b hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{l.admin_name}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${actionInfo.color}`}>
                        {actionInfo.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-foreground">{l.affected_name || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-[200px] truncate">{l.reason || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs max-w-[200px] truncate">
                      {l.details ? JSON.stringify(l.details) : "—"}
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No logs found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
