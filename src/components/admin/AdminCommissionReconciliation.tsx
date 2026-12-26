import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, CheckCircle2, RefreshCw, Wrench, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { computeCommission, type CommissionRule, type PlatformFeesData } from "@/hooks/useCommissionCalculator";
import { exportToExcel } from "@/lib/report-export";

interface OrderRow {
  id: string;
  created_at: string;
  user_id: string;
  market_id: string | null;
  total: number;
  platform_fee: number | null;
  agent_commission: number | null;
  commission_snapshot: any;
  buyer_name?: string | null;
  order_item_statuses?: Array<{ product_id: string | null; seller_id: string | null; unit_price: number; quantity: number }>;
}

interface Mismatch {
  order: OrderRow;
  storedCommission: number;
  recomputedCommission: number;
  delta: number;
}

const TOLERANCE = 1; // RWF rounding

export default function AdminCommissionReconciliation() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [fees, setFees] = useState<PlatformFeesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Mismatch[]>([]);
  const [checked, setChecked] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: r }, { data: f }, { data: o }] = await Promise.all([
        supabase.from("commission_rules").select("*"),
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase
          .from("orders")
          .select("id,created_at,user_id,market_id,total,platform_fee,agent_commission,commission_snapshot,order_item_statuses!order_item_statuses_order_id_fkey(product_id,seller_id,unit_price,quantity)")
          .order("created_at", { ascending: false })
          .limit(500),
      ]);
      setRules((r as CommissionRule[]) || []);
      if (f) setFees({
        commission_mode: (f as any).commission_mode || "buyer",
        client_fee_percent: Number(f.client_fee_percent),
        seller_fee_percent: Number(f.seller_fee_percent),
        agent_commission_percent: Number(f.agent_commission_percent),
        commission_buyer_share: Number((f as any).commission_buyer_share || 100),
        commission_seller_share: Number((f as any).commission_seller_share || 0),
      });
      const rows = ((o as any[]) || []) as OrderRow[];
      const ids = Array.from(new Set(rows.map(r => r.user_id).filter(Boolean)));
      if (ids.length) {
        const { data: p } = await supabase.from("profiles").select("user_id,full_name,email").in("user_id", ids);
        const map: Record<string, string> = {};
        (p || []).forEach((x: any) => (map[x.user_id] = x.full_name || x.email || x.user_id.slice(0, 8)));
        rows.forEach(r => { r.buyer_name = map[r.user_id] || r.user_id.slice(0, 8); });
      }
      setOrders(rows);
      setLoading(false);
    })();
  }, []);

  const run = () => {
    if (!fees) return;
    setRunning(true);
    setResults([]);
    const found: Mismatch[] = [];
    let done = 0;
    for (const o of orders) {
      done++;
      setChecked(done);
      const items = (o.order_item_statuses || []).map(it => ({
        unitPrice: it.unit_price,
        quantity: it.quantity,
        marketId: o.market_id,
        sellerId: it.seller_id,
      }));
      if (!items.length) continue;
      const base = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const recomputed = computeCommission(fees, rules, base, o.market_id || undefined, items);
      const stored = Number(o.commission_snapshot?.total_commission ?? o.platform_fee ?? 0);
      const delta = Math.round(recomputed.totalCommission - stored);
      if (Math.abs(delta) > TOLERANCE) {
        found.push({ order: o, storedCommission: stored, recomputedCommission: recomputed.totalCommission, delta });
      }
    }
    setResults(found);
    setRunning(false);
    toast.success(`Reconciled ${orders.length} orders — ${found.length} mismatches`);
  };

  const summary = useMemo(() => {
    const totalDelta = results.reduce((s, r) => s + r.delta, 0);
    return { total: results.length, delta: totalDelta };
  }, [results]);

  const exportMismatches = () => {
    if (!results.length) return;
    exportToExcel(
      results,
      [
        { header: "Order", accessor: r => r.order.id.slice(0, 8) },
        { header: "Buyer", accessor: r => r.order.buyer_name || "—" },
        { header: "Date", accessor: r => new Date(r.order.created_at).toLocaleString() },
        { header: "Order Total", accessor: r => r.order.total },
        { header: "Stored Commission", accessor: r => r.storedCommission },
        { header: "Recomputed Commission", accessor: r => r.recomputedCommission },
        { header: "Delta (RWF)", accessor: r => r.delta },
      ],
      `commission-reconciliation-${new Date().toISOString().slice(0, 10)}`,
    );
  };

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-medium text-foreground text-base flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" /> Commission Reconciliation
          </h3>
          <p className="text-xs text-muted-foreground">
            Recompute commission for existing orders using current rules and flag mismatches vs. what was stored.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={run} disabled={loading || running || !fees}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
            {running ? `Checking ${checked}/${orders.length}` : `Run on last ${orders.length} orders`}
          </Button>
          <Button size="sm" variant="outline" onClick={exportMismatches} disabled={!results.length}>
            <Download className="mr-2 h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
      </div>

      {!!results.length && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Mismatches" value={summary.total.toLocaleString()} tone="warn" />
          <Stat label="Net Δ (RWF)" value={summary.delta.toLocaleString()} tone={summary.delta === 0 ? "ok" : "warn"} />
          <Stat label="Orders scanned" value={orders.length.toLocaleString()} />
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-semibold">Order</th>
              <th className="px-3 py-2 text-left font-semibold">Buyer</th>
              <th className="px-3 py-2 text-right font-semibold">Stored</th>
              <th className="px-3 py-2 text-right font-semibold">Recomputed</th>
              <th className="px-3 py-2 text-right font-semibold">Δ</th>
            </tr>
          </thead>
          <tbody>
            {results.map(m => (
              <tr key={m.order.id} className="border-b hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-xs">#{m.order.id.slice(0, 8)}</td>
                <td className="px-3 py-2">{m.order.buyer_name || "—"}</td>
                <td className="px-3 py-2 text-right">{m.storedCommission.toLocaleString()}</td>
                <td className="px-3 py-2 text-right">{m.recomputedCommission.toLocaleString()}</td>
                <td className="px-3 py-2 text-right">
                  <Badge variant="secondary" className={m.delta > 0 ? "bg-destructive/10 text-destructive" : "bg-accent/10 text-accent-foreground"}>
                    <AlertTriangle className="mr-1 h-3 w-3" />{m.delta > 0 ? "+" : ""}{m.delta.toLocaleString()}
                  </Badge>
                </td>
              </tr>
            ))}
            {!results.length && !running && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                <CheckCircle2 className="mx-auto h-8 w-8 opacity-30 mb-2 text-primary" />
                Run reconciliation to check stored vs. recomputed commissions.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" | "ok" }) {
  const cls = tone === "warn" ? "text-destructive" : tone === "ok" ? "text-primary" : "text-foreground";
  return (
    <div className="rounded border bg-card px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`text-sm font-semibold ${cls}`}>{value}</p>
    </div>
  );
}
