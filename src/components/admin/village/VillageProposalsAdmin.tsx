import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Check, X } from "lucide-react";

interface Proposal {
  id: string;
  vendor_id: string;
  name: string;
  default_unit: string;
  allow_amount_based: boolean;
  image_url: string | null;
  notes: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  vendor?: { name: string; business_name: string | null; phone: string };
}

const VillageProposalsAdmin = () => {
  const [items, setItems] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    let q = supabase
      .from("village_product_proposals")
      .select("*, vendor:village_vendors(name, business_name, phone)")
      .order("created_at", { ascending: false });
    if (filter !== "all") q = q.eq("status", filter);
    const { data, error } = await q;
    if (error) toast.error(error.message);
    setItems((data as any) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [filter]);

  const approve = async (id: string) => {
    const { error } = await supabase.rpc("village_approve_proposal", { _proposal_id: id });
    if (error) return toast.error(error.message);
    toast.success("Proposal approved — product created");
    load();
  };

  const reject = async (id: string) => {
    const reason = (reasons[id] || "").trim();
    if (!reason) return toast.error("Please provide a rejection reason");
    const { error } = await supabase
      .from("village_product_proposals")
      .update({ status: "rejected", rejection_reason: reason, reviewed_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Proposal rejected");
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["pending", "approved", "rejected", "all"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
            {f}
          </Button>
        ))}
      </div>

      {loading ? <p className="text-sm text-muted-foreground">Loading…</p> :
        items.length === 0 ? <p className="text-sm text-muted-foreground">No proposals.</p> :
        items.map((p) => (
          <Card key={p.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-3">
                {p.image_url && <img src={p.image_url} alt={p.name} className="w-16 h-16 object-cover rounded" />}
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Unit: {p.default_unit} {p.allow_amount_based && "· allows amount-based"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    By: {p.vendor?.business_name || p.vendor?.name} ({p.vendor?.phone})
                  </div>
                  {p.notes && <p className="text-sm mt-1">{p.notes}</p>}
                </div>
              </div>
              <Badge variant={p.status === "pending" ? "secondary" : p.status === "approved" ? "default" : "destructive"}>
                {p.status}
              </Badge>
            </div>

            {p.status === "pending" && (
              <div className="space-y-2 pt-2 border-t">
                <Textarea
                  placeholder="Rejection reason (required to reject)"
                  value={reasons[p.id] || ""}
                  onChange={(e) => setReasons((r) => ({ ...r, [p.id]: e.target.value }))}
                  rows={2}
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => approve(p.id)}>
                    <Check className="mr-1 h-4 w-4" /> Approve & create product
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => reject(p.id)}>
                    <X className="mr-1 h-4 w-4" /> Reject
                  </Button>
                </div>
              </div>
            )}
            {p.status === "rejected" && p.rejection_reason && (
              <p className="text-xs text-destructive">Reason: {p.rejection_reason}</p>
            )}
          </Card>
        ))}
    </div>
  );
};

export default VillageProposalsAdmin;
