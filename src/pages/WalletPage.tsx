import { useState } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import PageIntro from "@/components/shared/PageIntro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Wallet, ArrowDown, ArrowUp, Clock, CheckCircle2, XCircle, Lock, Loader2, Briefcase } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatPrice } from "@/lib/formatters";
import { motion } from "framer-motion";

const statusBadge = (status: string) => {
  const map: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
    pending: { variant: "secondary", icon: Clock },
    approved: { variant: "default", icon: CheckCircle2 },
    paid: { variant: "default", icon: CheckCircle2 },
    rejected: { variant: "destructive", icon: XCircle },
    cancelled: { variant: "outline", icon: XCircle },
  };
  const m = map[status] || map.pending;
  const Icon = m.icon;
  return (
    <Badge variant={m.variant} className="gap-1 capitalize">
      <Icon className="h-3 w-3" />
      {status}
    </Badge>
  );
};

const entryLabel = (t: string) => {
  const map: Record<string, string> = {
    earning: "Earning",
    refund_credit: "Refund credit",
    refund_credit_locked: "Refund pending",
    commission: "Platform commission",
    withdrawal_pending: "Withdrawal hold",
    withdrawal_paid: "Withdrawal paid",
    withdrawal_reversed: "Withdrawal reversed",
    adjustment: "Adjustment",
  };
  return map[t] || t;
};

const WalletPage = () => {
  const { user, role } = useAuth();
  const { balance, totalEarnings, totalRefundCredits, totalCommission, lockedBalance, totalPaidOut, pendingWithdrawals, ledger, withdrawals, loading, refresh } =
    useWallet();
  const [cancelling, setCancelling] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submitWithdrawal = async () => {
    if (!user) return;
    const amt = parseInt(amount, 10);
    if (!amt || amt <= 0) return toast.error("Enter a valid amount");
    const availableNow = Math.max(0, balance);
    if (amt > availableNow) {
      return toast.error(`Insufficient available balance (max ${formatPrice(availableNow)})`);
    }
    if (!destination.trim()) return toast.error("Enter the payment destination (phone or account)");
    setSubmitting(true);
    const { data, error } = await supabase
      .from("withdrawal_requests")
      .insert({
        user_id: user.id,
        amount: amt,
        payment_method: "mobile_money",
        payment_destination: destination.trim(),
        notes: notes.trim(),
      })
      .select()
      .single();
    setSubmitting(false);
    if (error) return toast.error(error.message);

    // Notify admins
    const { data: admins } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    const adminIds = (admins || []).map((a) => a.user_id);
    if (adminIds.length) {
      await supabase.functions.invoke("notify-event", {
        body: {
          event_key: "withdrawal.requested",
          user_ids: adminIds,
          variables: {
            amount: formatPrice(amt),
            user: user.email || "",
            role: role || "user",
          },
          dedup_key: `withdrawal-${data?.id}`,
          url_override: "/admin?tab=wallets",
          title_override: "New withdrawal request",
          body_override: `${role || "User"} requested ${formatPrice(amt)} to ${destination}`,
        },
      });
    }

    toast.success("Withdrawal request submitted");
    setOpen(false);
    setAmount("");
    setDestination("");
    setNotes("");
    refresh();
  };

  const cancelWithdrawal = async (id: string) => {
    setCancelling(id);
    const { error } = await supabase
      .from("withdrawal_requests")
      .update({ status: "cancelled" })
      .eq("id", id);
    setCancelling(null);
    if (error) return toast.error(error.message);
    toast.success("Withdrawal cancelled");
    refresh();
  };

  // Available balance = sum of all UNLOCKED ledger entries (earnings + approved
  // refund credits − withdrawals already paid/held). When a refund is approved,
  // its locked entry becomes unlocked and automatically increases this number.
  const available = Math.max(0, balance);
  const isBuyer = role === "buyer" || !role;
  const isPlatformAdmin = role === "admin" && totalCommission > 0;

  const statCards = isBuyer
    ? [
        { title: "Locked sub-balance", value: formatPrice(lockedBalance), note: "Pending refund approvals", icon: Lock },
        { title: "Refund credits", value: formatPrice(totalRefundCredits), note: "Approved refunds", icon: ArrowDown },
        { title: "Total balance", value: formatPrice(totalEarnings + totalRefundCredits), note: "Earnings + refunds", icon: Wallet },
      ]
    : [
        { title: "Locked sub-balance", value: formatPrice(lockedBalance), note: "Held for pending approvals", icon: Lock },
        { title: "Total earnings", value: formatPrice(totalEarnings), note: "From product sales", icon: ArrowUp },
        isPlatformAdmin
          ? { title: "Platform commission", value: formatPrice(totalCommission), note: "Collected commission", icon: Briefcase }
          : { title: "Pending withdrawals", value: formatPrice(pendingWithdrawals), note: `Total paid: ${formatPrice(totalPaidOut)}`, icon: ArrowDown },
      ];

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <Header />
      <main className="container space-y-6 py-6 sm:py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <PageIntro
            eyebrow="Wallet"
            title="My wallet"
            description={isBuyer ? "Refund credits, withdrawals, and balance history" : "Earnings, withdrawals, and balance history"}
            icon={Wallet}
            actions={
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" disabled={available <= 0} className="rounded-2xl">
                    <ArrowUp className="h-4 w-4" />
                    Request withdrawal
                  </Button>
                </DialogTrigger>
                <DialogContent className="rounded-2xl">
                  <DialogHeader>
                    <DialogTitle>Request a withdrawal</DialogTitle>
                    <DialogDescription>
                      Available: {formatPrice(available)}. Your request will be reviewed by an admin.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <div>
                      <Label>Amount</Label>
                      <Input
                        type="number"
                        min={1}
                        max={available}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0"
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label>Mobile money phone or account</Label>
                      <Input
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        placeholder="07XX XXX XXX"
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label>Notes (optional)</Label>
                      <Textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Anything we should know"
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="ghost" className="rounded-xl" onClick={() => setOpen(false)}>
                      Cancel
                    </Button>
                    <Button className="rounded-xl" onClick={submitWithdrawal} disabled={submitting}>
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {submitting ? "Submitting..." : "Submit request"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            }
          />
        </motion.div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-brand-ink p-5 text-primary-foreground shadow-card sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-foreground/70">Available balance</p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight">{formatPrice(available)}</p>
            <p className="mt-1.5 text-xs text-primary-foreground/70">Withdrawable now</p>
          </div>
          {statCards.map((card) => (
            <div key={card.title} className="rounded-2xl border border-border/70 bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{card.title}</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <card.icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">{card.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{card.note}</p>
            </div>
          ))}
        </div>

        <Tabs defaultValue="ledger">
          <TabsList className="h-11 rounded-full border border-border/70 bg-card p-1 shadow-soft">
            <TabsTrigger value="ledger" className="rounded-full px-5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-soft">Ledger</TabsTrigger>
            <TabsTrigger value="withdrawals" className="rounded-full px-5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-soft">Withdrawals</TabsTrigger>
          </TabsList>

          <TabsContent value="ledger">
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft">
              <div className="border-b border-border/70 px-5 py-4">
                <h2 className="text-base font-bold text-foreground">Transaction history</h2>
              </div>
              <div className="p-5">
                {loading ? (
                  <div className="text-muted-foreground">Loading...</div>
                ) : ledger.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">No transactions yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b text-left text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                        <tr>
                          <th className="py-2.5 pr-4 font-semibold">Date</th>
                          <th className="py-2.5 pr-4 font-semibold">Type</th>
                          <th className="py-2.5 pr-4 font-semibold">Description</th>
                          <th className="py-2.5 pr-4 text-right font-semibold">Amount</th>
                          <th className="py-2.5 pr-0 text-right font-semibold">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.map((e) => (
                          <tr key={e.id} className={`border-b border-border/60 last:border-0 ${e.locked ? "opacity-70" : ""}`}>
                            <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                              {new Date(e.created_at).toLocaleString()}
                            </td>
                            <td className="py-3 pr-4">
                              <Badge variant={e.locked ? "secondary" : "outline"} className="gap-1">
                                {e.locked && <Lock className="h-3 w-3" />}
                                {entryLabel(e.entry_type)}
                              </Badge>
                            </td>
                            <td className="py-3 pr-4 text-foreground">{e.description}</td>
                            <td
                              className={`py-3 pr-4 text-right font-mono ${
                                e.locked ? "text-muted-foreground" : e.amount >= 0 ? "text-primary" : "text-destructive"
                              }`}
                            >
                              {e.amount >= 0 ? "+" : ""}
                              {formatPrice(e.amount)}
                            </td>
                            <td className="py-3 pr-0 text-right font-mono font-semibold text-foreground">
                              {formatPrice(e.balance_after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="withdrawals">
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft">
              <div className="border-b border-border/70 px-5 py-4">
                <h2 className="text-base font-bold text-foreground">Withdrawal requests</h2>
              </div>
              <div className="p-5">
                {withdrawals.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">No withdrawals yet.</div>
                ) : (
                  <div className="space-y-3">
                    {withdrawals.map((w) => (
                      <div
                        key={w.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background p-3.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <ArrowDown className="h-4 w-4 text-primary" />
                            <span className="font-bold text-foreground">{formatPrice(w.amount)}</span>
                            {statusBadge(w.status)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(w.created_at).toLocaleString()} · to {w.payment_destination}
                          </div>
                          {w.payment_tx_id && (
                            <div className="text-xs text-muted-foreground">Tx: {w.payment_tx_id}</div>
                          )}
                          {w.rejection_reason && (
                            <div className="text-xs text-destructive">Rejected: {w.rejection_reason}</div>
                          )}
                        </div>
                        {w.status === "pending" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-xl"
                            disabled={cancelling === w.id}
                            onClick={() => cancelWithdrawal(w.id)}
                          >
                            {cancelling === w.id && <Loader2 className="h-3 w-3 animate-spin" />}
                            Cancel
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </main>
      <Footer />
    </div>
  );
};

export default WalletPage;
