import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { useOrderFees, type OrderFeeType } from "@/hooks/useOrderFees";

const db = supabase as any;

export default function AdminOrderFees() {
  const { fees, reload } = useOrderFees();
  const [edits, setEdits] = useState<Record<string, Partial<OrderFeeType>>>({});
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");

  const val = <K extends keyof OrderFeeType>(f: OrderFeeType, k: K) => (edits[f.id]?.[k] ?? f[k]) as OrderFeeType[K];
  const edit = (id: string, patch: Partial<OrderFeeType>) => setEdits(e => ({ ...e, [id]: { ...e[id], ...patch } }));

  const save = async (f: OrderFeeType) => {
    const patch = edits[f.id];
    if (!patch) return;
    if (patch.amount != null && (!Number.isFinite(patch.amount) || patch.amount < 0)) return toast.error("Amount must be 0 or more");
    const { error } = await db.from("order_fee_types").update(patch).eq("id", f.id);
    if (error) return toast.error(error.message);
    setEdits(e => { const n = { ...e }; delete n[f.id]; return n; });
    toast.success(`${f.name} saved`); reload();
  };

  const add = async () => {
    const name = newName.trim();
    const amount = Math.round(Number(newAmount));
    if (!name || name.length > 60) return toast.error("Enter a fee name");
    if (!Number.isFinite(amount) || amount < 0) return toast.error("Enter a valid amount");
    const code = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + "_" + Date.now().toString(36);
    const { error } = await db.from("order_fee_types").insert({ name, code, amount, active: true, sort_order: fees.length });
    if (error) return toast.error(error.message);
    setNewName(""); setNewAmount(""); toast.success("Fee added"); reload();
  };

  const remove = async (f: OrderFeeType) => {
    if (!confirm(`Delete "${f.name}"? Past orders keep their recorded amount.`)) return;
    const { error } = await db.from("order_fee_types").delete().eq("id", f.id);
    if (error) return toast.error(error.message);
    reload();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Order fees (Packing fee & others)</CardTitle>
        <CardDescription>Added on top of every order, shown to customers before checkout and saved on each order.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {fees.map(f => (
          <div key={f.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_120px_160px_auto_auto] sm:items-center">
            <Input value={val(f, "name")} onChange={e => edit(f.id, { name: e.target.value })} aria-label="Fee name" />
            <Input type="number" min={0} value={val(f, "amount")} onChange={e => edit(f.id, { amount: Number(e.target.value) })} aria-label="Amount (RWF)" />
            <Select value={val(f, "applies_to")} onValueChange={(v: any) => edit(f.id, { applies_to: v })}>
              <SelectTrigger aria-label="Applies to"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All orders</SelectItem>
                <SelectItem value="delivery_only">Delivery orders only</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={val(f, "active")} onCheckedChange={v => edit(f.id, { active: v })} /> Active
            </label>
            <div className="flex gap-1">
              <Button size="sm" onClick={() => save(f)} disabled={!edits[f.id]} aria-label="Save fee"><Save className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => remove(f)} aria-label="Delete fee"><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
        <div className="grid gap-2 rounded-lg border border-dashed p-3 sm:grid-cols-[1fr_120px_auto]">
          <Input placeholder="New fee name (e.g. Cold-chain fee)" value={newName} onChange={e => setNewName(e.target.value)} />
          <Input type="number" min={0} placeholder="RWF" value={newAmount} onChange={e => setNewAmount(e.target.value)} />
          <Button onClick={add}><Plus className="h-4 w-4 mr-1" /> Add fee</Button>
        </div>
      </CardContent>
    </Card>
  );
}
