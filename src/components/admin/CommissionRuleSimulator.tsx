import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Calculator, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  computeCommission,
  resolveRuleWithScope,
  commissionModeLabels,
  getCalculationMethodLabel,
  scopeLabels,
  type CommissionRule,
  type PlatformFeesData,
} from "@/hooks/useCommissionCalculator";

interface Market { id: string; name: string; }
interface Seller { id: string; label: string; }

export default function CommissionRuleSimulator() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [fees, setFees] = useState<PlatformFeesData | null>(null);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);

  const [marketId, setMarketId] = useState<string>("__none__");
  const [sellerId, setSellerId] = useState<string>("__none__");
  const [amount, setAmount] = useState<number>(5000);
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    (async () => {
      const [{ data: r }, { data: f }, { data: m }, { data: sr }] = await Promise.all([
        supabase.from("commission_rules").select("*"),
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("markets").select("id,name").order("name"),
        supabase.from("user_roles").select("user_id").eq("role", "seller"),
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
      setMarkets((m as Market[]) || []);
      const ids = ((sr as any[]) || []).map(x => x.user_id);
      if (ids.length) {
        const { data: profs } = await supabase.from("profiles").select("user_id,full_name,email").in("user_id", ids);
        setSellers(((profs as any[]) || []).map(p => ({ id: p.user_id, label: p.full_name || p.email || p.user_id.slice(0, 8) })));
      }
    })();
  }, []);

  const mId = marketId === "__none__" ? null : marketId;
  const sId = sellerId === "__none__" ? null : sellerId;

  const resolved = useMemo(() => resolveRuleWithScope(rules, mId, sId), [rules, mId, sId]);

  const result = useMemo(() => {
    if (!fees) return null;
    return computeCommission(fees, rules, amount * quantity, mId || undefined, [{
      unitPrice: amount,
      quantity,
      marketId: mId,
      sellerId: sId,
    }]);
  }, [fees, rules, amount, quantity, mId, sId]);

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <div>
        <h3 className="font-medium text-foreground text-base flex items-center gap-2">
          <Play className="h-4 w-4 text-primary" /> Commission Rule Simulator
        </h3>
        <p className="text-xs text-muted-foreground">
          Pick a market/seller and see exactly which rule applies and how the amount breaks down.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <Label className="text-xs">Market</Label>
          <Select value={marketId} onValueChange={setMarketId}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— Global —</SelectItem>
              {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Seller</Label>
          <Select value={sellerId} onValueChange={setSellerId}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— Any seller —</SelectItem>
              {sellers.map(s => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Unit Price (RWF)</Label>
          <Input type="number" value={amount} onChange={e => setAmount(Number(e.target.value) || 0)} className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Quantity</Label>
          <Input type="number" value={quantity} onChange={e => setQuantity(Math.max(1, Number(e.target.value) || 1))} className="mt-1" />
        </div>
      </div>

      <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Calculator className="h-4 w-4 text-primary" />
          <span className="font-semibold">Resolved rule</span>
          <Badge variant="secondary">{scopeLabels[resolved.scope]}</Badge>
        </div>
        {resolved.rule ? (
          <div className="text-xs text-muted-foreground space-y-1">
            <div>Rule ID: <code className="text-foreground">{resolved.rule.id.slice(0, 8)}</code></div>
            <div>Mode: <strong className="text-foreground">{commissionModeLabels[resolved.rule.commission_mode || ""] || resolved.rule.commission_mode || "—"}</strong></div>
            <div>Method: <strong className="text-foreground">{getCalculationMethodLabel(resolved.rule.rule_type, resolved.rule.commission_mode || undefined)}</strong></div>
            <details className="mt-1">
              <summary className="cursor-pointer text-foreground">Ranges</summary>
              <pre className="mt-1 rounded bg-background p-2 border overflow-auto max-h-40">{JSON.stringify(resolved.rule.ranges, null, 2)}</pre>
            </details>
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">No commission rule matches — falling back to system defaults from platform fees.</p>
        )}
      </div>

      {result && (
        <div className="rounded-lg border p-3 space-y-2 text-sm">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Seller Subtotal" value={(amount * quantity).toLocaleString()} />
            <Stat label="Total Commission" value={result.totalCommission.toLocaleString()} highlight />
            <Stat label="Buyer Pays" value={result.buyerPays.toLocaleString()} />
            <Stat label="Seller Receives" value={result.sellerReceives.toLocaleString()} />
            <Stat label="Agent Commission" value={result.agentCommission.toLocaleString()} />
            <Stat label="Platform Fee" value={result.platformFee.toLocaleString()} />
            <Stat label="Buyer Share %" value={`${result.buyerShare}%`} />
            <Stat label="Seller Share %" value={`${result.sellerShare}%`} />
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded border bg-card px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`text-sm font-semibold ${highlight ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
