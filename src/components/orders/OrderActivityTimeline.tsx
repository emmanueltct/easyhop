import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Circle, CheckCircle2, Truck, Package, UserCheck, ShoppingBag, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export interface OrderActivityLog {
  id: string;
  order_id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  old_status: string | null;
  new_status: string | null;
  note: string | null;
  metadata: any;
  created_at: string;
}

const actionIcon = (action: string) => {
  if (action === "order_created") return ShoppingBag;
  if (action === "agent_assigned") return UserCheck;
  if (action === "driver_assigned") return Truck;
  if (action === "item_status_changed") return Package;
  if (action === "status_changed") return CheckCircle2;
  return Circle;
};

const actionColor = (action: string, status?: string | null) => {
  if (status === "cancelled" || status === "refunded") return "text-destructive";
  if (status === "delivered" || status === "buyer_confirmed" || status === "completed") return "text-primary";
  if (action === "order_created") return "text-primary";
  return "text-muted-foreground";
};

interface Props {
  orderId: string;
  className?: string;
}

const OrderActivityTimeline = ({ orderId, className = "" }: Props) => {
  const [logs, setLogs] = useState<OrderActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const { data } = await supabase
        .from("order_activity_logs")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });
      if (!active) return;
      setLogs((data as any[]) || []);
      setLoading(false);
    };
    load();

    const ch = supabase
      .channel(`order-activity-${orderId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "order_activity_logs", filter: `order_id=eq.${orderId}` },
        (payload) => {
          setLogs((prev) => [...prev, payload.new as OrderActivityLog]);
        }
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm py-4">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading activity...
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm py-4">
        <AlertCircle className="h-4 w-4" /> No activity recorded yet.
      </div>
    );
  }

  return (
    <ol className={`relative border-l border-border ml-2 space-y-4 ${className}`}>
      {logs.map((log) => {
        const Icon = actionIcon(log.action);
        const color = actionColor(log.action, log.new_status);
        return (
          <li key={log.id} className="ml-4">
            <span
              className={`absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full bg-background ring-2 ring-border ${color}`}
            >
              <Icon className="h-2.5 w-2.5" />
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-sm font-medium ${color}`}>
                {log.note || log.action.replace(/_/g, " ")}
              </span>
              {log.new_status && (
                <Badge variant="outline" className="text-[10px] capitalize">
                  {log.new_status.replace(/_/g, " ")}
                </Badge>
              )}
            </div>
            <time className="block text-xs text-muted-foreground mt-0.5">
              {new Date(log.created_at).toLocaleString()}
            </time>
          </li>
        );
      })}
    </ol>
  );
};

export default OrderActivityTimeline;
