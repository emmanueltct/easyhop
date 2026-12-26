import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, MapPin, Store, Search } from "lucide-react";
import { motion } from "framer-motion";

interface Market {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  lat: number;
  lng: number;
  address: string | null;
  nearest_street: string | null;
  created_at: string;
  updated_at: string;
}

const emptyMarket = { name: "", description: "", image_url: "", lat: 0, lng: 0, address: "", nearest_street: "" };

const AdminMarketManagement = () => {
  const { user } = useAuth();
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState<Market | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [editingMarket, setEditingMarket] = useState<Market | null>(null);
  const [form, setForm] = useState(emptyMarket);
  const [gettingLocation, setGettingLocation] = useState(false);

  const fetchMarkets = async () => {
    setLoading(true);
    const { data } = await supabase.from("markets").select("*").order("created_at", { ascending: false });
    setMarkets((data as Market[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchMarkets(); }, []);

  const captureGPS = () => {
    if (!navigator.geolocation) { toast.error("Geolocation not supported"); return; }
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setForm(f => ({ ...f, lat, lng }));
        // Reverse geocode
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`);
          const data = await res.json();
          if (data?.display_name) {
            setForm(f => ({
              ...f,
              address: data.display_name,
              nearest_street: data.address?.road || data.address?.neighbourhood || "",
            }));
          }
        } catch { /* ignore geocoding failure */ }
        setGettingLocation(false);
      },
      () => { toast.error("Failed to get location"); setGettingLocation(false); }
    );
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Market name is required"); return; }
    if (editingMarket) {
      const { error } = await supabase.from("markets").update({
        name: form.name, description: form.description, image_url: form.image_url || null,
        lat: form.lat, lng: form.lng, address: form.address || null, nearest_street: form.nearest_street || null,
      }).eq("id", editingMarket.id);
      if (error) { toast.error(error.message); return; }
      await supabase.from("admin_activity_logs").insert({
        admin_id: user!.id, action: "market_update", details: { market_id: editingMarket.id, name: form.name },
      });
      toast.success("Market updated");
    } else {
      const { error } = await supabase.from("markets").insert({
        name: form.name, description: form.description, image_url: form.image_url || null,
        lat: form.lat, lng: form.lng, address: form.address || null, nearest_street: form.nearest_street || null,
      });
      if (error) { toast.error(error.message); return; }
      await supabase.from("admin_activity_logs").insert({
        admin_id: user!.id, action: "market_create", details: { name: form.name },
      });
      toast.success("Market created");
    }
    setModalOpen(false);
    setEditingMarket(null);
    setForm(emptyMarket);
    fetchMarkets();
  };

  const handleDelete = async () => {
    if (!deleteModal || !deleteReason.trim()) { toast.error("Reason is required"); return; }
    const { error } = await supabase.from("markets").delete().eq("id", deleteModal.id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id, action: "market_delete", reason: deleteReason, details: { market_id: deleteModal.id, name: deleteModal.name },
    });
    toast.success("Market deleted");
    setDeleteModal(null);
    setDeleteReason("");
    fetchMarkets();
  };

  const openEdit = (m: Market) => {
    setEditingMarket(m);
    setForm({ name: m.name, description: m.description, image_url: m.image_url || "", lat: m.lat, lng: m.lng, address: m.address || "", nearest_street: m.nearest_street || "" });
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditingMarket(null);
    setForm(emptyMarket);
    setModalOpen(true);
  };

  const filtered = markets.filter(m => m.name.toLowerCase().includes(search.toLowerCase()) || m.address?.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-4 items-start sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search markets..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="mr-2 h-4 w-4" /> Add Market</Button>
      </div>

      <div className="rounded-xl border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>GPS</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No markets found</TableCell></TableRow>
            ) : filtered.map((m, i) => (
              <motion.tr key={m.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b transition-colors hover:bg-muted/50">
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                      <Store className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{m.name}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{m.description}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">{m.address || "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{m.lat.toFixed(4)}, {m.lng.toFixed(4)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(m)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleteModal(m)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </TableCell>
              </motion.tr>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={(open) => { if (!open) { setModalOpen(false); setEditingMarket(null); } }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMarket ? "Edit Market" : "Add New Market"}</DialogTitle>
            <DialogDescription className="sr-only">Set the market details and delivery location.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Name *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Description</label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Image URL</label>
              <Input value={form.image_url} onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))} placeholder="https://..." />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Location</label>
              <Button type="button" variant="outline" className="w-full mt-1" onClick={captureGPS} disabled={gettingLocation}>
                <MapPin className="mr-2 h-4 w-4" /> {gettingLocation ? "Getting location..." : "Capture GPS Location"}
              </Button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input placeholder="Latitude" type="number" step="any" value={form.lat || ""} onChange={e => setForm(f => ({ ...f, lat: parseFloat(e.target.value) || 0 }))} />
                <Input placeholder="Longitude" type="number" step="any" value={form.lng || ""} onChange={e => setForm(f => ({ ...f, lng: parseFloat(e.target.value) || 0 }))} />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Full Address</label>
              <Input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Nearest Street</label>
              <Input value={form.nearest_street} onChange={e => setForm(f => ({ ...f, nearest_street: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={handleSave}>{editingMarket ? "Save Changes" : "Create Market"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Modal */}
      <Dialog open={!!deleteModal} onOpenChange={(open) => { if (!open) setDeleteModal(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Market</DialogTitle>
          </DialogHeader>
          <DialogDescription>Are you sure you want to delete <strong>{deleteModal?.name}</strong>? This will also remove all associated product listings.</DialogDescription>
          <Textarea placeholder="Enter reason for deletion (required)..." value={deleteReason} onChange={e => setDeleteReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={!deleteReason.trim()}>Delete Market</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminMarketManagement;
