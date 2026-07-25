import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Layers, Store, User, Globe } from "lucide-react";
import {
  commissionModeLabels,
  getCalculationMethodLabel,
  scopeLabels,
  type AppliedRuleSummary,
  type RuleScope,
} from "@/hooks/useCommissionCalculator";

interface Props {
  appliedRules?: AppliedRuleSummary[] | any[];
  fallbackMode?: string;
  fallbackMethod?: string;
}

const scopeIcon: Record<RuleScope, any> = {
  "seller-in-market": User,
  market: Store,
  global: Globe,
  default: Layers,
};

const scopeColor: Record<RuleScope, string> = {
  "seller-in-market": "bg-primary/10 text-primary",
  market: "bg-accent/10 text-accent-foreground",
  global: "bg-muted text-muted-foreground",
  default: "bg-muted text-muted-foreground",
};

export default function CommissionBreakdown({ appliedRules, fallbackMode, fallbackMethod }: Props) {
  const [marketNames, setMarketNames] = useState<Record<string, string>>({});
  const [sellerNames, setSellerNames] = useState<Record<string, string>>({});

  const rules: AppliedRuleSummary[] = Array.isArray(appliedRules) ? appliedRules : [];

  useEffect(() => {
    const marketIds = Array.from(new Set(rules.map(r => r.marketId).filter(Boolean))) as string[];
    const sellerIds = Array.from(new Set(rules.map(r => r.sellerId).filter(Boolean))) as string[];
    (async () => {
      if (marketIds.length) {
        const { data } = await supabase.from("markets").select("id,name").in("id", marketIds);
        const m: Record<string, string> = {};
        (data || []).forEach((x: any) => (m[x.id] = x.name));
        setMarketNames(m);
      }
      if (sellerIds.length) {
        const { data } = await supabase.from("profiles").select("user_id,full_name,email").in("user_id", sellerIds);
        const m: Record<string, string> = {};
        (data || []).forEach((x: any) => (m[x.user_id] = x.full_name || x.email || x.user_id.slice(0, 8)));
        setSellerNames(m);
      }
    })();
  }, [JSON.stringify(rules.map(r => `${r.marketId}|${r.sellerId}`))]);

  if (!rules.length) {
    return (
      <div className="rounded-lg border p-3 text-xs text-muted-foreground">
        No commission rule breakdown was captured for this order.
        {fallbackMode && (
          <span className="ml-1">Mode: <strong>{commissionModeLabels[fallbackMode] || fallbackMode}</strong>{fallbackMethod ? ` · ${getCalculationMethodLabel(fallbackMethod, fallbackMode)}` : ""}</span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <Layers className="h-3.5 w-3.5 text-primary" /> Applied commission rules
      </div>
      <div className="space-y-2">
        {rules.map((r, i) => {
          const scope = (r.scope || "default") as RuleScope;
          const Icon = scopeIcon[scope];
          const scopeText =
            scope === "seller-in-market"
              ? `${sellerNames[r.sellerId || ""] || (r.sellerId || "").slice(0, 8)} @ ${marketNames[r.marketId || ""] || (r.marketId || "").slice(0, 8)}`
              : scope === "market"
                ? marketNames[r.marketId || ""] || (r.marketId || "").slice(0, 8)
                : "Global default";
          return (
            <div key={i} className="rounded-md border bg-muted/30 p-2 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Badge className={`gap-1 ${scopeColor[scope]}`} variant="secondary">
                    <Icon className="h-3 w-3" />{scopeLabels[scope]}
                  </Badge>
                  <span className="text-foreground font-medium">{scopeText}</span>
                </div>
                <span className="font-semibold text-primary">
                  {Number(r.commissionTotal || 0).toLocaleString()} RWF
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                <span>Mode: <strong className="text-foreground">{commissionModeLabels[r.mode] || r.mode}</strong></span>
                <span>Method: <strong className="text-foreground">{getCalculationMethodLabel(r.method, r.mode)}</strong></span>
                {r.ruleId ? <span>Rule: <code className="text-foreground">{String(r.ruleId).slice(0, 8)}</code></span> : <span className="italic">System default</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
