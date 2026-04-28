import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CheckCircle2, XCircle, DollarSign, Wallet, Download, Loader2, ArrowUp, History, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { formatPrice } from "@/lib/formatters";
import { exportToExcel, exportToPDF } from "@/lib/report-export";

interface WalletRow {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  balance: number;
  total_earnings: number;
  total_paid: number;
  pending: number;
}

interface WithdrawalRow {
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
  created_at: string;
  updated_at?: string;
  initiated_by?: string | null;
  initiator_role?: string | null;
  user_name?: string;
  user_email?: string;
  user_role?: string;
  initiator_name?: string;
}

interface LedgerRow {
  id: string;
  user_id: string;
  entry_type: string;
  amount: number;
  balance_after: number;
  description: string;
  reference_type: string | null;
  reference_id: string | null;
  locked: boolean;
  created_at: string;
}

const AdminWalletManagement = () => {
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("pending");

  // Filters
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "amount_desc" | "amount_asc">("newest");

  // Action dialogs
  const [active, setActive] = useState<WithdrawalRow | null>(null);
  const [actionMode, setActionMode] = useState<"approve" | "reject" | "pay" | null>(null);
  const [reason, setReason] = useState("");
  const [txId, setTxId] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Admin-initiated withdrawal
  const [initiateOpen, setInitiateOpen] = useState(false);
  const [initiateForm, setInitiateForm] = useState({ user_id: "", amount: "", destination: "", notes: "" });
  const [initiating, setInitiating] = useState(false);

  // Per-user ledger drilldown
  const [ledgerUser, setLedgerUser] = useState<WalletRow | null>(null);
  const [ledgerRows, setLedgerRows] = useState<LedgerRow[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerType, setLedgerType] = useState<string>("all");

  // Platform commission summary
  const [platformBalance, setPlatformBalance] = useState(0);
  const [platformCommission, setPlatformCommission] = useState(0);
  const [platformPaidOut, setPlatformPaidOut] = useState(0);
  const [platformOwnerId, setPlatformOwnerId] = useState<string | null>(null);

  const openLedger = async (w: WalletRow) => {
    setLedgerUser(w);
    setLedgerType("all");
    setLedgerLoading(true);
    const { data } = await supabase
      .from("wallet_ledger")
      .select("*")
      .eq("user_id", w.user_id)
      .order("created_at", { ascending: false })
      .limit(500);
    setLedgerRows((data as LedgerRow[]) || []);
    setLedgerLoading(false);
  };


  const load = async () => {
    setLoading(true);

    // Withdrawals
    const { data: w } = await supabase
      .from("withdrawal_requests")
      .select("*")
      .order("created_at", { ascending: false });

    const userIds = Array.from(new Set((w || []).map((x) => x.user_id)));
    const initiatorIds = Array.from(new Set((w || []).map((x: any) => x.initiated_by).filter(Boolean)));
    const allIds = Array.from(new Set([...userIds, ...initiatorIds]));
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      allIds.length
        ? supabase.from("profiles").select("user_id, full_name, email").in("user_id", allIds)
        : Promise.resolve({ data: [] as any[] }),
      userIds.length
        ? supabase.from("user_roles").select("user_id, role").in("user_id", userIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const pMap = new Map((profiles || []).map((p: any) => [p.user_id, p]));
    const rMap = new Map((roles || []).map((r: any) => [r.user_id, r.role]));
    const enriched = (w || []).map((x: any) => ({
      ...x,
      user_name: pMap.get(x.user_id)?.full_name || "Unknown",
      user_email: pMap.get(x.user_id)?.email || "",
      user_role: rMap.get(x.user_id) || "user",
      initiator_name: x.initiated_by ? (pMap.get(x.initiated_by)?.full_name || "Admin") : (pMap.get(x.user_id)?.full_name || "User"),
    }));
    setWithdrawals(enriched);

    // Wallet summary across all users with ledger entries
    const { data: ledger } = await supabase
      .from("wallet_ledger")
      .select("user_id, entry_type, amount")
      .order("created_at", { ascending: true });

    const allUserIds = Array.from(new Set((ledger || []).map((l: any) => l.user_id)));
    const [{ data: allProfiles }, { data: allRoles }] = await Promise.all([
      allUserIds.length
        ? supabase.from("profiles").select("user_id, full_name, email").in("user_id", allUserIds)
        : Promise.resolve({ data: [] as any[] }),
      allUserIds.length
        ? supabase.from("user_roles").select("user_id, role").in("user_id", allUserIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const ap = new Map((allProfiles || []).map((p: any) => [p.user_id, p]));
    const ar = new Map((allRoles || []).map((r: any) => [r.user_id, r.role]));

    // Compute balances and totals
    const summary = new Map<string, WalletRow>();
    (ledger || []).forEach((row: any) => {
      let s = summary.get(row.user_id);
      if (!s) {
        s = {
          user_id: row.user_id,
          full_name: ap.get(row.user_id)?.full_name || "Unknown",
          email: ap.get(row.user_id)?.email || "",
          role: ar.get(row.user_id) || "user",
          balance: 0,
          total_earnings: 0,
          total_paid: 0,
          pending: 0,
        };
        summary.set(row.user_id, s);
      }
      s.balance += row.amount;
      if (row.entry_type === "earning" || row.entry_type === "refund_credit") s.total_earnings += row.amount;
      if (row.entry_type === "withdrawal_paid" || row.entry_type === "withdrawal_pending") {
        // pending shows up as negative; paid is 0 here, real "paid total" we infer from withdrawals below
      }
    });

    // Add pending and paid totals from withdrawals
    (w || []).forEach((x: any) => {
      const s = summary.get(x.user_id);
      if (!s) return;
      if (x.status === "pending" || x.status === "approved") s.pending += x.amount;
      if (x.status === "paid") s.total_paid += x.payment_amount ?? x.amount;
    });

    setWallets(Array.from(summary.values()).sort((a, b) => b.balance - a.balance));

    // Platform commission wallet — owner stored in platform_wallet_owner
    const { data: ownerRow } = await supabase
      .from("platform_wallet_owner")
      .select("owner_user_id")
      .eq("id", 1)
      .maybeSingle();
    const ownerId = (ownerRow as any)?.owner_user_id || null;
    setPlatformOwnerId(ownerId);
    if (ownerId) {
      const platformSummary = summary.get(ownerId);
      setPlatformBalance(platformSummary?.balance || 0);
      // Sum all commission entries across the system (platform earnings)
      const totalCommission = (ledger || [])
        .filter((r: any) => r.entry_type === "commission")
        .reduce((s: number, r: any) => s + r.amount, 0);
      setPlatformCommission(totalCommission);
      // Platform paid out via withdrawals
      const platformPaid = (w || [])
        .filter((x: any) => x.user_id === ownerId && x.status === "paid")
        .reduce((s: number, x: any) => s + (x.payment_amount ?? x.amount), 0);
      setPlatformPaidOut(platformPaid);
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("admin-wallets")
      .on("postgres_changes", { event: "*", schema: "public", table: "withdrawal_requests" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_ledger" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAction = (w: WithdrawalRow, mode: "approve" | "reject" | "pay") => {
    setActive(w);
    setActionMode(mode);
    setReason("");
    setTxId("");
    setPaidAmount(String(w.amount));
  };

  const submitAction = async () => {
    if (!active || !actionMode || !user) return;
    setSubmitting(true);
    let update: any = {};
    if (actionMode === "approve") {
      update = { status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() };
    } else if (actionMode === "reject") {
      if (!reason.trim()) {
        setSubmitting(false);
        return toast.error("Provide a rejection reason");
      }
      update = {
        status: "rejected",
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        rejection_reason: reason.trim(),
      };
    } else if (actionMode === "pay") {
      const pa = parseInt(paidAmount, 10);
      if (!pa || pa <= 0) {
        setSubmitting(false);
        return toast.error("Enter a valid paid amount");
      }
      if (!txId.trim()) {
        setSubmitting(false);
        return toast.error("Enter the payment transaction ID");
      }
      update = {
        status: "paid",
        paid_by: user.id,
        paid_at: new Date().toISOString(),
        payment_tx_id: txId.trim(),
        payment_amount: pa,
        ...(active.status === "pending"
          ? { reviewed_by: user.id, reviewed_at: new Date().toISOString() }
          : {}),
      };
    }
    const { error } = await supabase.from("withdrawal_requests").update(update).eq("id", active.id);
    setSubmitting(false);
    if (error) return toast.error(error.message);

    // Notify the user
    await supabase.functions.invoke("notify-event", {
      body: {
        event_key: `withdrawal.${actionMode === "pay" ? "paid" : actionMode === "approve" ? "approved" : "rejected"}`,
        user_ids: [active.user_id],
        variables: { amount: formatPrice(active.amount) },
        dedup_key: `withdrawal-${actionMode}-${active.id}`,
        url_override: "/wallet",
        title_override:
          actionMode === "pay"
            ? "Withdrawal paid"
            : actionMode === "approve"
            ? "Withdrawal approved"
            : "Withdrawal rejected",
        body_override:
          actionMode === "pay"
            ? `Your withdrawal of ${formatPrice(active.amount)} was paid.`
            : actionMode === "approve"
            ? `Your withdrawal of ${formatPrice(active.amount)} is approved and being processed.`
            : `Your withdrawal of ${formatPrice(active.amount)} was rejected: ${reason}`,
      },
    });

    toast.success("Done");
    setActive(null);
    setActionMode(null);
    load();
  };

  const filtered = (() => {
    let rows = filter === "all" ? withdrawals : withdrawals.filter((w) => w.status === filter);
    if (dateFrom) {
      const t = new Date(dateFrom).getTime();
      rows = rows.filter((w) => new Date(w.updated_at || w.created_at).getTime() >= t);
    }
    if (dateTo) {
      const t = new Date(dateTo).getTime() + 24 * 60 * 60 * 1000 - 1;
      rows = rows.filter((w) => new Date(w.updated_at || w.created_at).getTime() <= t);
    }
    rows = [...rows].sort((a, b) => {
      if (sortBy === "newest") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortBy === "oldest") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === "amount_desc") return b.amount - a.amount;
      return a.amount - b.amount;
    });
    return rows;
  })();

  const initiateWithdrawal = async () => {
    if (!user) return;
    const amt = parseInt(initiateForm.amount, 10);
    if (!initiateForm.user_id) return toast.error("Select a user");
    if (!amt || amt <= 0) return toast.error("Enter a valid amount");
    if (!initiateForm.destination.trim()) return toast.error("Enter the payment destination");
    setInitiating(true);
    const { error } = await supabase.from("withdrawal_requests").insert({
      user_id: initiateForm.user_id,
      amount: amt,
      payment_method: "mobile_money",
      payment_destination: initiateForm.destination.trim(),
      notes: initiateForm.notes.trim() || "Initiated by admin",
      initiated_by: user.id,
      initiator_role: "admin",
    });
    setInitiating(false);
    if (error) return toast.error(error.message);
    toast.success("Withdrawal initiated for user");
    setInitiateOpen(false);
    setInitiateForm({ user_id: "", amount: "", destination: "", notes: "" });
    load();
  };

  const liabilities = wallets.reduce((s, w) => s + Math.max(0, w.balance), 0);
  const totalPaid = wallets.reduce((s, w) => s + w.total_paid, 0);
  const totalPending = wallets.reduce((s, w) => s + w.pending, 0);

  const walletColumns = [
    { header: "User", accessor: "full_name" as const },
    { header: "Email", accessor: "email" as const },
    { header: "Role", accessor: "role" as const },
    { header: "Total earnings", accessor: "total_earnings" as const },
    { header: "Total paid", accessor: "total_paid" as const },
    { header: "Pending", accessor: "pending" as const },
    { header: "Balance", accessor: "balance" as const },
  ];

  return (
    <div className="space-y-6">
      {/* Platform commission wallet */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-primary" /> Platform commission wallet
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-xs text-muted-foreground">Total commission earned</div>
              <div className="text-2xl font-bold">{formatPrice(platformCommission)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Total withdrawn</div>
              <div className="text-2xl font-bold">{formatPrice(platformPaidOut)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Available balance</div>
              <div className="text-2xl font-bold text-primary">{formatPrice(platformBalance)}</div>
            </div>
          </div>
          {platformOwnerId && (
            <div className="mt-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const w = wallets.find((x) => x.user_id === platformOwnerId);
                  if (w) openLedger(w);
                  else toast.error("No ledger entries for the platform wallet yet");
                }}
              >
                <History className="mr-1 h-4 w-4" /> View platform ledger
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Outstanding liabilities</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatPrice(liabilities)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Total paid out</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatPrice(totalPaid)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Pending withdrawals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatPrice(totalPending)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" /> User wallets
          </CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => exportToExcel(wallets, walletColumns, "user-wallets")}>
              <Download className="mr-2 h-4 w-4" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportToPDF(wallets, walletColumns, "user-wallets", { title: "User Wallets" })}>
              <Download className="mr-2 h-4 w-4" /> PDF
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground border-b">
                <tr>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4 text-right">Earnings</th>
                  <th className="py-2 pr-4 text-right">Paid</th>
                  <th className="py-2 pr-4 text-right">Pending</th>
                  <th className="py-2 pr-4 text-right">Balance</th>
                  <th className="py-2 pr-4 text-right">Ledger</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w) => (
                  <tr key={w.user_id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-4">
                      <div className="font-medium">{w.full_name}</div>
                      <div className="text-xs text-muted-foreground">{w.email}</div>
                    </td>
                    <td className="py-2 pr-4 capitalize">{w.role}</td>
                    <td className="py-2 pr-4 text-right font-mono">{formatPrice(w.total_earnings)}</td>
                    <td className="py-2 pr-4 text-right font-mono">{formatPrice(w.total_paid)}</td>
                    <td className="py-2 pr-4 text-right font-mono">{formatPrice(w.pending)}</td>
                    <td className="py-2 pr-4 text-right font-mono font-semibold">{formatPrice(w.balance)}</td>
                    <td className="py-2 pr-4 text-right">
                      <Button size="sm" variant="ghost" onClick={() => openLedger(w)}>
                        <History className="mr-1 h-4 w-4" /> View
                      </Button>
                    </td>
                  </tr>
                ))}
                {wallets.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-muted-foreground">
                      No wallets yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" /> Withdrawal requests
            </CardTitle>
            <Button size="sm" onClick={() => setInitiateOpen(true)}>
              <ArrowUp className="mr-1 h-4 w-4" /> Initiate withdrawal
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <div className="w-40">
              <Label className="text-xs">Status</Label>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="all">All</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-40">
              <Label className="text-xs">From (update date)</Label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="w-40">
              <Label className="text-xs">To</Label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="w-44">
              <Label className="text-xs">Sort</Label>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="oldest">Oldest first</SelectItem>
                  <SelectItem value="amount_desc">Amount (high → low)</SelectItem>
                  <SelectItem value="amount_asc">Amount (low → high)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(dateFrom || dateTo) && (
              <Button variant="ghost" size="sm" onClick={() => { setDateFrom(""); setDateTo(""); }}>
                Clear dates
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-muted-foreground">Loading...</div>
          ) : filtered.length === 0 ? (
            <div className="text-muted-foreground">No requests in this status.</div>
          ) : (
            <div className="space-y-3">
              {filtered.map((w) => (
                <div
                  key={w.id}
                  className="rounded-lg border p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{formatPrice(w.amount)}</span>
                      <Badge variant="outline" className="capitalize">{w.status}</Badge>
                      <Badge variant="secondary" className="capitalize">{w.user_role}</Badge>
                      <Badge
                        variant={w.initiator_role === "admin" ? "default" : "outline"}
                        className="capitalize text-[10px]"
                      >
                        Initiated by {w.initiator_role === "admin" ? `Admin (${w.initiator_name})` : "User"}
                      </Badge>
                    </div>
                    <div className="text-sm">
                      <span className="font-medium">{w.user_name}</span>
                      <span className="text-muted-foreground"> · {w.user_email}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      To {w.payment_destination} · {new Date(w.created_at).toLocaleString()}
                      {w.updated_at && w.updated_at !== w.created_at && (
                        <> · updated {new Date(w.updated_at).toLocaleString()}</>
                      )}
                    </div>
                    {w.notes && <div className="text-xs">Note: {w.notes}</div>}
                    {w.payment_tx_id && (
                      <div className="text-xs text-muted-foreground">Tx: {w.payment_tx_id}</div>
                    )}
                    {w.rejection_reason && (
                      <div className="text-xs text-destructive">Rejected: {w.rejection_reason}</div>
                    )}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {w.status === "pending" && (
                      <>
                        <Button size="sm" onClick={() => openAction(w, "approve")}>
                          <CheckCircle2 className="mr-1 h-4 w-4" /> Approve
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => openAction(w, "reject")}>
                          <XCircle className="mr-1 h-4 w-4" /> Reject
                        </Button>
                      </>
                    )}
                    {(w.status === "pending" || w.status === "approved") && (
                      <Button size="sm" variant="default" onClick={() => openAction(w, "pay")}>
                        <DollarSign className="mr-1 h-4 w-4" /> Mark paid
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!active && !!actionMode} onOpenChange={(o) => !o && (setActive(null), setActionMode(null))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionMode === "approve" && "Approve withdrawal"}
              {actionMode === "reject" && "Reject withdrawal"}
              {actionMode === "pay" && "Record payment"}
            </DialogTitle>
            <DialogDescription>
              {active && `${active.user_name} · ${formatPrice(active.amount)}`}
            </DialogDescription>
          </DialogHeader>
          {actionMode === "reject" && (
            <div>
              <Label>Reason</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
          {actionMode === "pay" && (
            <div className="space-y-3">
              <div>
                <Label>Amount paid</Label>
                <Input type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
              </div>
              <div>
                <Label>Transaction ID</Label>
                <Input value={txId} onChange={(e) => setTxId(e.target.value)} placeholder="MoMo / bank reference" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setActive(null); setActionMode(null); }}>
              Cancel
            </Button>
            <Button onClick={submitAction} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {submitting ? "Working..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Per-user ledger drilldown — full balance traceability */}
      <Dialog open={!!ledgerUser} onOpenChange={(o) => !o && setLedgerUser(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" /> Wallet ledger — {ledgerUser?.full_name}
            </DialogTitle>
            <DialogDescription>
              Full audit trail of every transaction. Current balance:{" "}
              <span className="font-semibold text-foreground">{formatPrice(ledgerUser?.balance || 0)}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <Label className="text-xs">Filter by type</Label>
              <Select value={ledgerType} onValueChange={setLedgerType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All entries</SelectItem>
                  <SelectItem value="earning">Earnings</SelectItem>
                  <SelectItem value="commission">Commission</SelectItem>
                  <SelectItem value="refund_credit">Refund credits</SelectItem>
                  <SelectItem value="withdrawal_pending">Withdrawals (pending)</SelectItem>
                  <SelectItem value="withdrawal_paid">Withdrawals (paid)</SelectItem>
                  <SelectItem value="withdrawal_reversed">Withdrawals (reversed)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-y-auto flex-1 -mx-6 px-6">
            {ledgerLoading ? (
              <div className="py-8 text-center text-muted-foreground">Loading ledger...</div>
            ) : ledgerRows.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">No ledger entries</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background text-left text-xs uppercase text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 pr-3 text-right">Balance after</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerRows
                    .filter((r) => ledgerType === "all" || r.entry_type === ledgerType)
                    .map((r) => {
                      const positive = r.amount >= 0;
                      return (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="py-2 pr-3 text-xs whitespace-nowrap">
                            {new Date(r.created_at).toLocaleString()}
                          </td>
                          <td className="py-2 pr-3">
                            <Badge variant="outline" className="capitalize text-[10px]">
                              {r.entry_type.replace(/_/g, " ")}
                            </Badge>
                            {r.locked && (
                              <Badge variant="secondary" className="ml-1 text-[10px]">locked</Badge>
                            )}
                          </td>
                          <td className="py-2 pr-3 text-xs">{r.description}</td>
                          <td
                            className={`py-2 pr-3 text-right font-mono font-semibold ${
                              positive ? "text-emerald-600" : "text-destructive"
                            }`}
                          >
                            {positive ? "+" : ""}
                            {formatPrice(r.amount)}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">{formatPrice(r.balance_after)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setLedgerUser(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Admin-initiated withdrawal */}
      <Dialog open={initiateOpen} onOpenChange={setInitiateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Initiate withdrawal for a user</DialogTitle>
            <DialogDescription>
              Create a withdrawal request on behalf of a user. It will be tracked as initiated by admin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>User</Label>
              <Select
                value={initiateForm.user_id}
                onValueChange={(v) => setInitiateForm((f) => ({ ...f, user_id: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Select a user with balance" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {wallets
                    .filter((w) => w.balance > 0)
                    .map((w) => (
                      <SelectItem key={w.user_id} value={w.user_id}>
                        {w.full_name} · {formatPrice(w.balance)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Amount (RWF)</Label>
              <Input
                type="number"
                value={initiateForm.amount}
                onChange={(e) => setInitiateForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </div>
            <div>
              <Label>Payment destination</Label>
              <Input
                placeholder="Mobile money number / account"
                value={initiateForm.destination}
                onChange={(e) => setInitiateForm((f) => ({ ...f, destination: e.target.value }))}
              />
            </div>
            <div>
              <Label>Notes (optional)</Label>
              <Textarea
                value={initiateForm.notes}
                onChange={(e) => setInitiateForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setInitiateOpen(false)}>Cancel</Button>
            <Button onClick={initiateWithdrawal} disabled={initiating}>
              {initiating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {initiating ? "Submitting..." : "Create withdrawal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminWalletManagement;
