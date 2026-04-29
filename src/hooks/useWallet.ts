import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface LedgerEntry {
  id: string;
  user_id: string;
  entry_type: string;
  amount: number;
  balance_after: number;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  created_at: string;
  locked?: boolean;
}

export interface WithdrawalRequest {
  id: string;
  user_id: string;
  amount: number;
  status: string;
  payment_method: string;
  payment_destination: string;
  notes: string;
  rejection_reason: string | null;
  payment_tx_id: string | null;
  payment_amount: number | null;
  reviewed_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useWallet(userId?: string) {
  const { user } = useAuth();
  const targetId = userId || user?.id;
  const [balance, setBalance] = useState(0);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    const [{ data: l }, { data: w }] = await Promise.all([
      supabase
        .from("wallet_ledger")
        .select("*")
        .eq("user_id", targetId)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("withdrawal_requests")
        .select("*")
        .eq("user_id", targetId)
        .order("created_at", { ascending: false }),
    ]);
    const ledgerData = (l as LedgerEntry[]) || [];
    setLedger(ledgerData);
    setWithdrawals((w as WithdrawalRequest[]) || []);
    // Authoritative balance = sum of all UNLOCKED ledger entries.
    // (earnings + approved refund_credits + withdrawal holds/reversals/paid markers)
    // This automatically reflects: refunds becoming available once approved
    // and withdrawals reducing the balance.
    const computed = ledgerData
      .filter((e) => !e.locked)
      .reduce((s, e) => s + (e.amount || 0), 0);
    setBalance(computed);
    setLoading(false);
  }, [targetId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Realtime updates
  useEffect(() => {
    if (!targetId) return;
    const channel = supabase
      .channel(`wallet-${targetId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallet_ledger", filter: `user_id=eq.${targetId}` },
        () => refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "withdrawal_requests", filter: `user_id=eq.${targetId}` },
        () => refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [targetId, refresh]);

  // Total earnings = ONLY money gained from selling products (excludes refund credits)
  const totalEarnings = ledger
    .filter((e) => e.entry_type === "earning" && !e.locked)
    .reduce((s, e) => s + e.amount, 0);
  // Approved (unlocked) refund credits — buyer's refunded money now available
  const totalRefundCredits = ledger
    .filter((e) => e.entry_type === "refund_credit" && !e.locked)
    .reduce((s, e) => s + e.amount, 0);
  const totalCommission = ledger
    .filter((e) => e.entry_type === "commission")
    .reduce((s, e) => s + e.amount, 0);
  const lockedBalance = ledger
    .filter((e) => e.locked)
    .reduce((s, e) => s + e.amount, 0);
  const totalPaidOut = withdrawals
    .filter((w) => w.status === "paid")
    .reduce((s, w) => s + (w.payment_amount ?? w.amount), 0);
  const pendingWithdrawals = withdrawals
    .filter((w) => w.status === "pending" || w.status === "approved")
    .reduce((s, w) => s + w.amount, 0);

  return {
    balance,
    totalEarnings,
    totalRefundCredits,
    totalCommission,
    lockedBalance,
    totalPaidOut,
    pendingWithdrawals,
    ledger,
    withdrawals,
    loading,
    refresh,
  };
}
