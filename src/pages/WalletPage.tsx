import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import BuyerPurchaseReport from "@/components/reports/BuyerPurchaseReport";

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
    <Badge variant={m.variant} className="capitalize gap-1">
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
  const navigate = useNavigate();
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
    const availableNow = Math.max(0, balance - lockedBalance);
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

  // Available = current balance excluding locked sub-balance.
  // Note: pending withdrawals are ALREADY deducted from `balance` via the
  // `withdrawal_pending` ledger entry, so we must NOT subtract them again.
  const available = Math.max(0, balance - lockedBalance);
  const isBuyer = role === "buyer" || !role;
  const isPlatformAdmin = role === "admin" && totalCommission > 0;

  return (
    <>
      <Header />
      <main className="container py-8 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Wallet className="h-7 w-7 text-primary" />
              My Wallet
            </h1>
             <p className="text-muted-foreground">
              {isBuyer
                ? "Refund credits, withdrawals, and balance history"
                : "Earnings, withdrawals, and balance history"}
            </p>
          </div>
          {(
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="lg" disabled={available <= 0}>
                  <ArrowUp className="mr-2 h-4 w-4" />
                  Request withdrawal
                </Button>
              </DialogTrigger>
              <DialogContent>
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
                    />
                  </div>
                  <div>
                    <Label>Mobile money phone or account</Label>
                    <Input
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="07XX XXX XXX"
                    />
                  </div>
                  <div>
                    <Label>Notes (optional)</Label>
                    <Textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Anything we should know"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={submitWithdrawal} disabled={submitting}>
                    {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {submitting ? "Submitting..." : "Submit request"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Available balance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatPrice(available)}</div>
              <p className="text-xs text-muted-foreground mt-1">Withdrawable now</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" /> Locked sub-balance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatPrice(lockedBalance)}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {isBuyer ? "Pending refund approvals" : "Held for pending approvals"}
              </p>
            </CardContent>
          </Card>
          {isBuyer ? (
            <>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">Refund credits</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatPrice(totalRefundCredits)}</div>
                  <p className="text-xs text-muted-foreground mt-1">Approved refunds</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">Total balance</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatPrice(totalEarnings + totalRefundCredits)}</div>
                  <p className="text-xs text-muted-foreground mt-1">Earnings + refunds</p>
                </CardContent>
              </Card>
            </>
          ) : (
            <>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">Total earnings</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatPrice(totalEarnings)}</div>
                  <p className="text-xs text-muted-foreground mt-1">From product sales</p>
                </CardContent>
              </Card>
              {isPlatformAdmin ? (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5" /> Platform commission
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatPrice(totalCommission)}</div>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-muted-foreground">Pending withdrawals</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatPrice(pendingWithdrawals)}</div>
                    <p className="text-xs text-muted-foreground mt-1">Total paid: {formatPrice(totalPaidOut)}</p>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>

        <Tabs defaultValue="ledger">
          <TabsList>
            <TabsTrigger value="ledger">Ledger</TabsTrigger>
            <TabsTrigger value="withdrawals">Withdrawals</TabsTrigger>
            {isBuyer && <TabsTrigger value="purchases">My purchases</TabsTrigger>}
          </TabsList>

          {isBuyer && (
            <TabsContent value="purchases">
              <BuyerPurchaseReport />
            </TabsContent>
          )}

          <TabsContent value="ledger">
            <Card>
              <CardHeader>
                <CardTitle>Transaction history</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="text-muted-foreground">Loading...</div>
                ) : ledger.length === 0 ? (
                  <div className="text-muted-foreground">No transactions yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-left text-xs uppercase text-muted-foreground border-b">
                        <tr>
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Type</th>
                          <th className="py-2 pr-4">Description</th>
                          <th className="py-2 pr-4 text-right">Amount</th>
                          <th className="py-2 pr-4 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.map((e) => (
                          <tr key={e.id} className={`border-b last:border-0 ${e.locked ? "opacity-70" : ""}`}>
                            <td className="py-2 pr-4 whitespace-nowrap">
                              {new Date(e.created_at).toLocaleString()}
                            </td>
                            <td className="py-2 pr-4">
                              <Badge variant={e.locked ? "secondary" : "outline"} className="gap-1">
                                {e.locked && <Lock className="h-3 w-3" />}
                                {entryLabel(e.entry_type)}
                              </Badge>
                            </td>
                            <td className="py-2 pr-4">{e.description}</td>
                            <td
                              className={`py-2 pr-4 text-right font-mono ${
                                e.locked ? "text-muted-foreground" : e.amount >= 0 ? "text-primary" : "text-destructive"
                              }`}
                            >
                              {e.amount >= 0 ? "+" : ""}
                              {formatPrice(e.amount)}
                            </td>
                            <td className="py-2 pr-4 text-right font-mono font-semibold">
                              {formatPrice(e.balance_after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="withdrawals">
            <Card>
              <CardHeader>
                <CardTitle>Withdrawal requests</CardTitle>
              </CardHeader>
              <CardContent>
                {withdrawals.length === 0 ? (
                  <div className="text-muted-foreground">No withdrawals yet.</div>
                ) : (
                  <div className="space-y-3">
                    {withdrawals.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between flex-wrap gap-3 rounded-lg border p-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <ArrowDown className="h-4 w-4 text-muted-foreground" />
                            <span className="font-semibold">{formatPrice(w.amount)}</span>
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
                            disabled={cancelling === w.id}
                            onClick={() => cancelWithdrawal(w.id)}
                          >
                            {cancelling === w.id && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                            Cancel
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
      <Footer />
    </>
  );
};

export default WalletPage;
