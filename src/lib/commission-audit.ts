import { supabase } from "@/integrations/supabase/client";
import { invalidateCommissionCache } from "@/hooks/useCommissionCalculator";

export type CommissionAuditAction = "create" | "update" | "delete";

export async function logCommissionRuleChange(params: {
  action: CommissionAuditAction;
  ruleId?: string | null;
  marketId?: string | null;
  sellerId?: string | null;
  before?: any;
  after?: any;
  note?: string;
}) {
  try {
    const { data: userRes } = await supabase.auth.getUser();
    const actor = userRes?.user;
    let actorName: string | null = null;
    if (actor) {
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("user_id", actor.id)
        .maybeSingle();
      actorName = p?.full_name || p?.email || actor.email || null;
    }
    await supabase.from("commission_rule_audit_logs").insert({
      rule_id: params.ruleId ?? null,
      market_id: params.marketId ?? null,
      seller_id: params.sellerId ?? null,
      action: params.action,
      before: params.before ?? null,
      after: params.after ?? null,
      actor_id: actor?.id ?? null,
      actor_name: actorName,
      note: params.note ?? null,
    });
  } catch (err) {
    // Non-blocking — audit failures should not break rule changes
    console.warn("commission audit log failed", err);
  } finally {
    invalidateCommissionCache();
  }
}
