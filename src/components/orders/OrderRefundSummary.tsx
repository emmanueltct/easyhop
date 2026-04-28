import { AlertCircle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { OrderRefundInfo } from "@/hooks/useOrderRefunds";

const statusMeta: Record<string, { label: string; cls: string; Icon: any }> = {
  pending: { label: "Refund pending approval", cls: "bg-amber-50 text-amber-800 border-amber-200", Icon: Clock },
  processing: { label: "Refund processing", cls: "bg-blue-50 text-blue-800 border-blue-200", Icon: Clock },
  refunded: { label: "Refunded — credited to wallet", cls: "bg-emerald-50 text-emerald-800 border-emerald-200", Icon: CheckCircle2 },
  rejected: { label: "Refund rejected", cls: "bg-muted text-muted-foreground border", Icon: XCircle },
};

export default function OrderRefundSummary({ refundInfo }: { refundInfo: OrderRefundInfo }) {
  if (refundInfo.loading || refundInfo.totalRefunded <= 0) return null;
  const meta = statusMeta[refundInfo.status || "pending"] || statusMeta.pending;
  const Icon = meta.Icon;

  return (
    <div className={`rounded-xl border p-3 ${meta.cls}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4" />
          {meta.label}
        </div>
        <span className="text-base font-bold">
          {refundInfo.totalRefunded.toLocaleString()} RWF
        </span>
      </div>
      {refundInfo.itemRefunds.length > 0 && (
        <div className="mt-2 space-y-1">
          {refundInfo.itemRefunds.map((it, i) => (
            <div key={i} className="flex items-start justify-between gap-2 rounded-lg bg-background/60 px-2 py-1.5 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-foreground truncate">
                  {it.product_name} <span className="text-muted-foreground">× {it.quantity}</span>
                </div>
                {it.reason && (
                  <div className="text-muted-foreground italic truncate">{it.reason}</div>
                )}
              </div>
              <span className="shrink-0 font-semibold text-destructive">
                -{(it.refund_amount || 0).toLocaleString()} RWF
              </span>
            </div>
          ))}
        </div>
      )}
      {refundInfo.status === "refunded" && (
        <p className="mt-2 text-[11px] opacity-80">
          This amount is now available in your wallet. You can request a withdrawal anytime.
        </p>
      )}
      {(refundInfo.status === "pending" || refundInfo.status === "processing") && (
        <p className="mt-2 text-[11px] opacity-80 flex items-start gap-1">
          <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
          Held as a locked sub-balance in your wallet until admin approval.
        </p>
      )}
    </div>
  );
}
