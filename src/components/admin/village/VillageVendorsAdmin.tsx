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
  commission_payer?: "buyer" | "vendor" | "shared" | "embedded";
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
  commission_payer: "buyer" as "buyer" | "vendor" | "shared" | "embedded",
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
      business_area_id: v.business_area_id,
      user_id: v.user_id || "",
      commission_mode: v.commission_mode || "global_percentage",
      commission_payer: v.commission_payer || "buyer",
      commission_percent: v.commission_percent ?? 5,
      commission_fixed_amount: v.commission_fixed_amount ?? 0,
      commission_rules: v.commission_rules || [],
      commission_buyer_share: v.commission_buyer_share ?? 50,
      commission_vendor_share: v.commission_vendor_share ?? 50,
    });
  };
  const saveEdit = async () => {
    if (!editId) return;
    if (edit.commission_payer === "shared") {
      const sum = Number(edit.commission_buyer_share) + Number(edit.commission_vendor_share);
      if (Math.abs(sum - 100) > 0.01) return toast.error("Buyer + vendor shares must equal 100%");
    }
    const payload = {
      name: edit.name,
      business_name: edit.business_name || null,
      phone: edit.phone,
      business_area_id: edit.business_area_id,
      user_id: edit.user_id?.trim() || null,
      commission_mode: edit.commission_mode,
      commission_payer: edit.commission_payer,
      commission_percent: edit.commission_percent,
      commission_fixed_amount: edit.commission_fixed_amount,
      commission_rules: edit.commission_rules,
      commission_buyer_share: edit.commission_buyer_share,
      commission_vendor_share: edit.commission_vendor_share,
    };
    const { error } = await supabase.from("village_vendors").update(payload).eq("id", editId);
    if (error) return toast.error(error.message);
    toast.success("Vendor updated — changes are live");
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
          <Select value={form.business_area_id} onValueChange={(v) => setForm({ ...form, business_area_id: v })}>
            <SelectTrigger><SelectValue placeholder="Business center *" /></SelectTrigger>
            <SelectContent>
              {areas.map((a) => <SelectItem key={a.id} value={a.id}>{areaLabel(a)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input placeholder="User account ID (optional, for self-management)" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} />
        </div>

        <div className="mt-4 border-t pt-4">
          <h4 className="font-semibold mb-2 text-sm">Commission settings</h4>
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground">Commission mode</label>
              <Select value={form.commission_mode} onValueChange={(val: any) => setForm({ ...form, commission_mode: val })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global_percentage">Global percentage</SelectItem>
                  <SelectItem value="tiered">Tiered (% or fixed by order range)</SelectItem>
                  <SelectItem value="fixed">Fixed amount</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Paid by</label>
              <Select value={form.commission_payer} onValueChange={(val: any) => setForm({ ...form, commission_payer: val })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="buyer">Buyer pays (added at checkout)</SelectItem>
                  <SelectItem value="vendor">Vendor pays (deducted from earnings)</SelectItem>
                  <SelectItem value="shared">Shared (split)</SelectItem>
                  <SelectItem value="embedded">Embedded in product price</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.commission_mode === "global_percentage" && (
              <div>
                <label className="text-xs text-muted-foreground">Commission %</label>
                <Input type="number" value={form.commission_percent} onChange={(e) => setForm({ ...form, commission_percent: Number(e.target.value) })} />
              </div>
            )}
            {form.commission_mode === "fixed" && (
              <div>
                <label className="text-xs text-muted-foreground">Fixed amount (RWF)</label>
                <Input type="number" value={form.commission_fixed_amount} onChange={(e) => setForm({ ...form, commission_fixed_amount: Number(e.target.value) })} />
              </div>
            )}

            {form.commission_payer === "shared" && (
              <>
                <div>
                  <label className="text-xs text-muted-foreground">Buyer share %</label>
                  <Input type="number" value={form.commission_buyer_share} onChange={(e) => {
                    const b = Number(e.target.value);
                    setForm({ ...form, commission_buyer_share: b, commission_vendor_share: Math.max(0, 100 - b) });
                  }} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Vendor share %</label>
                  <Input type="number" value={form.commission_vendor_share} onChange={(e) => {
                    const v = Number(e.target.value);
                    setForm({ ...form, commission_vendor_share: v, commission_buyer_share: Math.max(0, 100 - v) });
                  }} />
                </div>
              </>
            )}
          </div>

          {form.commission_mode === "tiered" && (
            <div className="mt-3">
              <label className="text-xs text-muted-foreground">Tier rules — add ranges with either a percentage or a fixed amount</label>
              <div className="space-y-2 mt-1">
                {form.commission_rules.map((r, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <Input className="col-span-3" type="number" placeholder="Min order" value={r.min_amount}
                      onChange={(e) => {
                        const rules = [...form.commission_rules];
                        rules[i] = { ...rules[i], min_amount: Number(e.target.value) };
                        setForm({ ...form, commission_rules: rules });
                      }} />
                    <Input className="col-span-3" type="number" placeholder="Max (blank=∞)" value={r.max_amount ?? ""}
                      onChange={(e) => {
                        const rules = [...form.commission_rules];
                        rules[i] = { ...rules[i], max_amount: e.target.value === "" ? null : Number(e.target.value) };
                        setForm({ ...form, commission_rules: rules });
                      }} />
                    <Input className="col-span-3" type="number" placeholder="Percent %" value={r.percent ?? ""}
                      onChange={(e) => {
                        const rules = [...form.commission_rules];
                        rules[i] = { ...rules[i], percent: e.target.value === "" ? undefined : Number(e.target.value), fixed: undefined };
                        setForm({ ...form, commission_rules: rules });
                      }} />
                    <Input className="col-span-2" type="number" placeholder="or Fixed" value={r.fixed ?? ""}
                      onChange={(e) => {
                        const rules = [...form.commission_rules];
                        rules[i] = { ...rules[i], fixed: e.target.value === "" ? undefined : Number(e.target.value), percent: undefined };
                        setForm({ ...form, commission_rules: rules });
                      }} />
                    <Button variant="ghost" size="sm" className="col-span-1" onClick={() => {
                      setForm({ ...form, commission_rules: form.commission_rules.filter((_, j) => j !== i) });
                    }}><X className="h-4 w-4" /></Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setForm({
                  ...form, commission_rules: [...form.commission_rules, { min_amount: 0, max_amount: null, percent: 0 }],
                })}><Plus className="h-4 w-4 mr-1" /> Add tier</Button>
              </div>
            </div>
          )}
        </div>

        <Button onClick={add} className="mt-3"><Plus className="h-4 w-4 mr-2" /> Add Vendor</Button>
        <p className="text-xs text-muted-foreground mt-2">Tip: vendors sign in with their phone and the one-time password shown when their account is created (share it securely). Commission can be edited later in the vendor pricing admin.</p>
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
                  <Select value={edit.business_area_id} onValueChange={(val) => setEdit({ ...edit, business_area_id: val })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{areas.map((a) => <SelectItem key={a.id} value={a.id}>{areaLabel(a)}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input value={edit.user_id} onChange={(e) => setEdit({ ...edit, user_id: e.target.value })} placeholder="User account ID" />

                  <div className="md:col-span-2 border-t pt-3 mt-1">
                    <h4 className="font-semibold mb-2 text-sm">Commission settings (applied immediately)</h4>
                    <div className="grid md:grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-muted-foreground">Mode</label>
                        <Select value={edit.commission_mode} onValueChange={(val: any) => setEdit({ ...edit, commission_mode: val })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="global_percentage">Global percentage</SelectItem>
                            <SelectItem value="tiered">Tiered (% or fixed by range)</SelectItem>
                            <SelectItem value="fixed">Fixed amount</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">Paid by</label>
                        <Select value={edit.commission_payer} onValueChange={(val: any) => setEdit({ ...edit, commission_payer: val })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="buyer">Buyer pays</SelectItem>
                            <SelectItem value="vendor">Vendor pays</SelectItem>
                            <SelectItem value="shared">Shared</SelectItem>
                            <SelectItem value="embedded">Embedded in price</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {edit.commission_mode === "global_percentage" && (
                        <div>
                          <label className="text-xs text-muted-foreground">Commission %</label>
                          <Input type="number" value={edit.commission_percent} onChange={(e) => setEdit({ ...edit, commission_percent: Number(e.target.value) })} />
                        </div>
                      )}
                      {edit.commission_mode === "fixed" && (
                        <div>
                          <label className="text-xs text-muted-foreground">Fixed amount (RWF)</label>
                          <Input type="number" value={edit.commission_fixed_amount} onChange={(e) => setEdit({ ...edit, commission_fixed_amount: Number(e.target.value) })} />
                        </div>
                      )}
                      {edit.commission_payer === "shared" && (
                        <>
                          <div>
                            <label className="text-xs text-muted-foreground">Buyer share %</label>
                            <Input type="number" value={edit.commission_buyer_share} onChange={(e) => {
                              const b = Number(e.target.value);
                              setEdit({ ...edit, commission_buyer_share: b, commission_vendor_share: Math.max(0, 100 - b) });
                            }} />
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">Vendor share %</label>
                            <Input type="number" value={edit.commission_vendor_share} onChange={(e) => {
                              const vv = Number(e.target.value);
                              setEdit({ ...edit, commission_vendor_share: vv, commission_buyer_share: Math.max(0, 100 - vv) });
                            }} />
                          </div>
                        </>
                      )}
                    </div>
                    {edit.commission_mode === "tiered" && (
                      <div className="mt-2">
                        <label className="text-xs text-muted-foreground">Tier rules</label>
                        <div className="space-y-2 mt-1">
                          {(edit.commission_rules || []).map((r: CommissionTierRule, i: number) => (
                            <div key={i} className="grid grid-cols-12 gap-2 items-center">
                              <Input className="col-span-3" type="number" placeholder="Min" value={r.min_amount}
                                onChange={(e) => {
                                  const rules = [...edit.commission_rules]; rules[i] = { ...rules[i], min_amount: Number(e.target.value) };
                                  setEdit({ ...edit, commission_rules: rules });
                                }} />
                              <Input className="col-span-3" type="number" placeholder="Max (∞)" value={r.max_amount ?? ""}
                                onChange={(e) => {
                                  const rules = [...edit.commission_rules]; rules[i] = { ...rules[i], max_amount: e.target.value === "" ? null : Number(e.target.value) };
                                  setEdit({ ...edit, commission_rules: rules });
                                }} />
                              <Input className="col-span-3" type="number" placeholder="Percent %" value={r.percent ?? ""}
                                onChange={(e) => {
                                  const rules = [...edit.commission_rules]; rules[i] = { ...rules[i], percent: e.target.value === "" ? undefined : Number(e.target.value), fixed: undefined };
                                  setEdit({ ...edit, commission_rules: rules });
                                }} />
                              <Input className="col-span-2" type="number" placeholder="or Fixed" value={r.fixed ?? ""}
                                onChange={(e) => {
                                  const rules = [...edit.commission_rules]; rules[i] = { ...rules[i], fixed: e.target.value === "" ? undefined : Number(e.target.value), percent: undefined };
                                  setEdit({ ...edit, commission_rules: rules });
                                }} />
                              <Button variant="ghost" size="sm" className="col-span-1" onClick={() => {
                                setEdit({ ...edit, commission_rules: edit.commission_rules.filter((_: any, j: number) => j !== i) });
                              }}><X className="h-4 w-4" /></Button>
                            </div>
                          ))}
                          <Button variant="outline" size="sm" onClick={() => setEdit({
                            ...edit, commission_rules: [...(edit.commission_rules || []), { min_amount: 0, max_amount: null, percent: 0 }],
                          })}><Plus className="h-4 w-4 mr-1" /> Add tier</Button>
                        </div>
                      </div>
                    )}
                  </div>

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
                      {v.phone} • {v.village_business_areas?.village_sectors?.village_districts?.name} / {v.village_business_areas?.village_sectors?.name} / {v.village_business_areas?.name}
                      {" • "}
                      {v.commission_mode === "fixed"
                        ? `${v.commission_fixed_amount ?? 0} RWF fixed`
                        : v.commission_mode === "tiered"
                          ? `tiered (${v.commission_rules?.length || 0} ranges)`
                          : `${v.commission_percent}%`}
                      {" commission • paid by "}
                      {v.commission_payer === "shared"
                        ? `shared ${v.commission_buyer_share ?? 50}/${v.commission_vendor_share ?? 50}`
                        : (v.commission_payer || "buyer")}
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
