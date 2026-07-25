import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { History, ChevronDown, ChevronUp, Plus, Pencil, Trash2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportToExcel } from "@/lib/report-export";

interface AuditLog {
  id: string;
  rule_id: string | null;
  market_id: string | null;
  seller_id: string | null;
  action: "create" | "update" | "delete";
  before: any;
  after: any;
  actor_name: string | null;
  note: string | null;
  created_at: string;
}

const PAGE = 20;

const actionMeta: Record<string, { label: string; icon: any; className: string }> = {
  create: { label: "Created", icon: Plus, className: "bg-primary/10 text-primary" },
  update: { label: "Updated", icon: Pencil, className: "bg-accent/10 text-accent-foreground" },
  delete: { label: "Deleted", icon: Trash2, className: "bg-destructive/10 text-destructive" },
};

export default function CommissionAuditHistory() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [marketNames, setMarketNames] = useState<Record<string, string>>({});
  const [sellerNames, setSellerNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [actor, setActor] = useState("");
  const [scope, setScope] = useState<"all" | "global" | "market" | "seller-in-market">("all");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("commission_rule_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      const rows = (data as AuditLog[]) || [];
      setLogs(rows);
      const marketIds = Array.from(new Set(rows.map(r => r.market_id).filter(Boolean))) as string[];
      const sellerIds = Array.from(new Set(rows.map(r => r.seller_id).filter(Boolean))) as string[];
      if (marketIds.length) {
        const { data: m } = await supabase.from("markets").select("id,name").in("id", marketIds);
        const map: Record<string, string> = {};
        (m || []).forEach((x: any) => (map[x.id] = x.name));
        setMarketNames(map);
      }
      if (sellerIds.length) {
        const { data: p } = await supabase.from("profiles").select("user_id,full_name,email").in("user_id", sellerIds);
        const map: Record<string, string> = {};
        (p || []).forEach((x: any) => (map[x.user_id] = x.full_name || x.email || x.user_id.slice(0, 8)));
        setSellerNames(map);
      }
      setLoading(false);
    })();
  }, []);

  const scopeLabel = (l: AuditLog) => {
    if (l.market_id && l.seller_id) return `${sellerNames[l.seller_id] || "Seller"} @ ${marketNames[l.market_id] || "Market"}`;
    if (l.market_id) return marketNames[l.market_id] || "Market";
    return "Global";
  };

  const scopeOf = (l: AuditLog): "global" | "market" | "seller-in-market" =>
    l.market_id && l.seller_id ? "seller-in-market" : l.market_id ? "market" : "global";

  const filtered = useMemo(() => {
    return logs.filter(l => {
      if (from && new Date(l.created_at) < new Date(from)) return false;
      if (to && new Date(l.created_at) > new Date(to + "T23:59:59")) return false;
      if (actor && !(l.actor_name || "").toLowerCase().includes(actor.toLowerCase())) return false;
      if (scope !== "all" && scopeOf(l) !== scope) return false;
      return true;
    });
  }, [logs, from, to, actor, scope]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const paginated = filtered.slice((page - 1) * PAGE, page * PAGE);

  const exportCsv = () => {
    exportToExcel(
      filtered,
      [
        { header: "When", accessor: r => new Date(r.created_at).toLocaleString() },
        { header: "Admin", accessor: r => r.actor_name || "" },
        { header: "Action", accessor: r => r.action },
        { header: "Scope", accessor: r => scopeOf(r) },
        { header: "Market", accessor: r => (r.market_id ? marketNames[r.market_id] || r.market_id : "") },
        { header: "Seller", accessor: r => (r.seller_id ? sellerNames[r.seller_id] || r.seller_id : "") },
        { header: "Before", accessor: r => (r.before ? JSON.stringify(r.before) : "") },
        { header: "After", accessor: r => (r.after ? JSON.stringify(r.after) : "") },
        { header: "Note", accessor: r => r.note || "" },
      ],
      `commission-audit-${new Date().toISOString().slice(0, 10)}`,
    );
  };

  if (loading) {
    return (
      <div className="rounded-xl border bg-card p-6 flex items-center gap-2 text-sm text-muted-foreground">
        <History className="h-4 w-4" /> Loading commission history…
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-medium text-foreground text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" /> Commission Rule History
          </h3>
          <p className="text-xs text-muted-foreground">Every commission rule change — who made it, when, and what changed.</p>
        </div>
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={!filtered.length}>
          <Download className="mr-2 h-3.5 w-3.5" /> Export CSV
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-4">
        <div>
          <label className="text-[10px] uppercase text-muted-foreground">From</label>
          <Input type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} />
        </div>
        <div>
          <label className="text-[10px] uppercase text-muted-foreground">To</label>
          <Input type="date" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} />
        </div>
        <div>
          <label className="text-[10px] uppercase text-muted-foreground">Admin</label>
          <Input placeholder="Search actor…" value={actor} onChange={e => { setActor(e.target.value); setPage(1); }} />
        </div>
        <div>
          <label className="text-[10px] uppercase text-muted-foreground">Scope</label>
          <Select value={scope} onValueChange={(v: any) => { setScope(v); setPage(1); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All scopes</SelectItem>
              <SelectItem value="global">Global</SelectItem>
              <SelectItem value="market">Market</SelectItem>
              <SelectItem value="seller-in-market">Seller-in-Market</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>


      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-semibold">When</th>
              <th className="px-3 py-2 text-left font-semibold">Admin</th>
              <th className="px-3 py-2 text-left font-semibold">Action</th>
              <th className="px-3 py-2 text-left font-semibold">Scope</th>
              <th className="px-3 py-2 text-right font-semibold w-16">Diff</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map(l => {
              const meta = actionMeta[l.action] || actionMeta.update;
              const Icon = meta.icon;
              const open = expanded === l.id;
              return (
                <>
                  <tr key={l.id} className="border-b hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-3 py-2 font-medium">{l.actor_name || "—"}</td>
                    <td className="px-3 py-2">
                      <Badge className={`gap-1 ${meta.className}`} variant="secondary">
                        <Icon className="h-3 w-3" />{meta.label}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{scopeLabel(l)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setExpanded(open ? null : l.id)}>
                        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </Button>
                    </td>
                  </tr>
                  {open && (
                    <tr key={l.id + "-detail"} className="border-b bg-muted/20">
                      <td colSpan={5} className="px-3 py-3">
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <p className="text-[11px] font-semibold text-muted-foreground uppercase mb-1">Before</p>
                            <pre className="text-xs bg-background rounded p-2 overflow-auto max-h-56 border">{l.before ? JSON.stringify(l.before, null, 2) : "—"}</pre>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-muted-foreground uppercase mb-1">After</p>
                            <pre className="text-xs bg-background rounded p-2 overflow-auto max-h-56 border">{l.after ? JSON.stringify(l.after, null, 2) : "—"}</pre>
                          </div>
                        </div>
                        {l.note && <p className="text-xs text-muted-foreground mt-2 italic">Note: {l.note}</p>}
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
            {paginated.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                <History className="mx-auto h-8 w-8 opacity-20 mb-2" />
                No changes recorded yet.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
