import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, Ban, CheckCircle, Pencil, Check, X, KeyRound, Copy } from "lucide-react";
import { toast } from "sonner";

interface CommissionTierRule {
  min_amount: number;
  max_amount: number | null;
  percent?: number;
  fixed?: number;
}
interface Vendor {
  id: string; name: string; business_name: string | null; phone: string;
  business_area_id: string; commission_percent: number; blocked: boolean; user_id: string | null; must_change_password?: boolean;
  commission_mode?: "global_percentage" | "fixed" | "tiered";
  commission_payer?: "buyer" | "vendor" | "shared";
  commission_fixed_amount?: number;
  commission_rules?: CommissionTierRule[];
  commission_buyer_share?: number;
  commission_vendor_share?: number;
  village_business_areas?: { name: string; village_sectors?: { name: string; village_districts?: { name: string } } };
}
interface Area {
  id: string; name: string;
  sector_id: string;
  village_sectors?: { name: string; district_id: string; village_districts?: { name: string } };
}

const defaultCommission = {
  commission_mode: "global_percentage" as "global_percentage" | "fixed" | "tiered",
  commission_payer: "buyer" as "buyer" | "vendor" | "shared",
  commission_percent: 5,
  commission_fixed_amount: 0,
  commission_rules: [] as CommissionTierRule[],
  commission_buyer_share: 50,
  commission_vendor_share: 50,
};

const VillageVendorsAdmin = () => {
  const [areas, setAreas] = useState<Area[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [form, setForm] = useState({
    name: "", business_name: "", phone: "", business_area_id: "", user_id: "",
    ...defaultCommission,
  });
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>({});

  const load = async () => {
    const [a, v] = await Promise.all([
      supabase.from("village_business_areas").select("*, village_sectors(name, district_id, village_districts(name))").order("name"),
      supabase.from("village_vendors").select("*, village_business_areas(name, village_sectors(name, village_districts(name)))").order("created_at", { ascending: false }),
    ]);
    setAreas((a.data as Area[]) || []);
    setVendors((v.data as unknown as Vendor[]) || []);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!form.name || !form.phone || !form.business_area_id) return toast.error("Fill required fields");
    if (form.commission_payer === "shared") {
      const sum = Number(form.commission_buyer_share) + Number(form.commission_vendor_share);
      if (Math.abs(sum - 100) > 0.01) return toast.error("Buyer + vendor shares must equal 100%");
    }
    const payload: any = {
      name: form.name, business_name: form.business_name || null, phone: form.phone,
      business_area_id: form.business_area_id,
      commission_mode: form.commission_mode,
      commission_payer: form.commission_payer,
      commission_percent: form.commission_percent,
      commission_fixed_amount: form.commission_fixed_amount,
      commission_rules: form.commission_rules,
      commission_buyer_share: form.commission_buyer_share,
      commission_vendor_share: form.commission_vendor_share,
    };
    if (form.user_id.trim()) payload.user_id = form.user_id.trim();
    const { error } = await supabase.from("village_vendors").insert(payload);
    if (error) return toast.error(error.message);
    setForm({ name: "", business_name: "", phone: "", business_area_id: "", user_id: "", ...defaultCommission });
    load();
  };

  const startEdit = (v: Vendor) => {
    setEditId(v.id);
    setEdit({
      name: v.name, business_name: v.business_name || "", phone: v.phone,
      business_area_id: v.business_area_id, commission_percent: v.commission_percent,
      user_id: v.user_id || "",
    });
  };
  const saveEdit = async () => {
    if (!editId) return;
    const payload = { ...edit, user_id: edit.user_id?.trim() || null, business_name: edit.business_name || null };
    const { error } = await supabase.from("village_vendors").update(payload).eq("id", editId);
    if (error) return toast.error(error.message);
    setEditId(null); load();
  };

  const toggleBlock = async (v: Vendor) => {
    await supabase.from("village_vendors").update({ blocked: !v.blocked }).eq("id", v.id);
    load();
  };
  const del = async (id: string) => {
    if (!confirm("Delete vendor? Their offerings will be removed.")) return;
    await supabase.from("village_vendors").delete().eq("id", id);
    load();
  };

  const createLogin = async (v: Vendor) => {
    if (v.user_id) {
      toast.info("Vendor already has an account");
      return;
    }
    const last6 = String(v.phone || "").replace(/\D/g, "").slice(-6);
    if (!confirm(`Create a login account for ${v.name}?\n\nDefault password will be: ${last6}\nThe vendor will be asked to change it on first sign-in.`)) return;
    try {
      const { data, error } = await supabase.functions.invoke("village-create-vendor-auth", {
        body: { vendor_id: v.id },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success(`Account created. Password: ${(data as any)?.default_password}`);
      try {
        await navigator.clipboard.writeText(`Phone: ${v.phone}\nPassword: ${(data as any)?.default_password}`);
        toast.info("Login details copied to clipboard");
      } catch {}
      load();
    } catch (e: any) {
      toast.error(e.message || "Failed to create login");
    }
  };


  const areaLabel = (a: Area) =>
    `${a.village_sectors?.village_districts?.name || "?"} / ${a.village_sectors?.name || "?"} / ${a.name}`;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Add vendor</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <Input placeholder="Vendor name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Business name (optional)" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
          <Input placeholder="Phone *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input type="number" placeholder="Commission %" value={form.commission_percent} onChange={(e) => setForm({ ...form, commission_percent: Number(e.target.value) })} />
          <Select value={form.business_area_id} onValueChange={(v) => setForm({ ...form, business_area_id: v })}>
            <SelectTrigger><SelectValue placeholder="Business center *" /></SelectTrigger>
            <SelectContent>
              {areas.map((a) => <SelectItem key={a.id} value={a.id}>{areaLabel(a)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input placeholder="User account ID (optional, for self-management)" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} />
        </div>
        <Button onClick={add} className="mt-3"><Plus className="h-4 w-4 mr-2" /> Add Vendor</Button>
        <p className="text-xs text-muted-foreground mt-2">Tip: vendors sign in with their phone and a default password = last 6 digits of their phone (set up via the auth flow). Linking a user account ID lets the vendor self-manage their offerings.</p>
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Vendors ({vendors.length})</h3>
        <div className="space-y-2">
          {vendors.map((v) => (
            <div key={v.id} className="border rounded p-3">
              {editId === v.id ? (
                <div className="grid md:grid-cols-2 gap-2">
                  <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Name" />
                  <Input value={edit.business_name} onChange={(e) => setEdit({ ...edit, business_name: e.target.value })} placeholder="Business name" />
                  <Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="Phone" />
                  <Input type="number" value={edit.commission_percent} onChange={(e) => setEdit({ ...edit, commission_percent: Number(e.target.value) })} placeholder="Commission %" />
                  <Select value={edit.business_area_id} onValueChange={(val) => setEdit({ ...edit, business_area_id: val })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{areas.map((a) => <SelectItem key={a.id} value={a.id}>{areaLabel(a)}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input value={edit.user_id} onChange={(e) => setEdit({ ...edit, user_id: e.target.value })} placeholder="User account ID" />
                  <div className="flex gap-2 md:col-span-2">
                    <Button size="sm" onClick={saveEdit}><Check className="h-4 w-4 mr-1" />Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4 mr-1" />Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{v.business_name || v.name} {v.blocked && <Badge variant="destructive" className="ml-2">Blocked</Badge>}</div>
                    <div className="text-sm text-muted-foreground">
                      {v.phone} • {v.village_business_areas?.village_sectors?.village_districts?.name} / {v.village_business_areas?.village_sectors?.name} / {v.village_business_areas?.name} • {v.commission_percent}% commission
                      {v.user_id && <> • <span className="text-xs">linked</span></>}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {!v.user_id && (
                      <Button variant="default" size="sm" onClick={() => createLogin(v)} title="Create login account">
                        <KeyRound className="h-4 w-4 mr-1" /> Create login
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => startEdit(v)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="outline" size="sm" onClick={() => toggleBlock(v)}>
                      {v.blocked ? <CheckCircle className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => del(v.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default VillageVendorsAdmin;
