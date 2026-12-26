import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, Edit, LayoutGrid } from "lucide-react";
import { motion } from "framer-motion";

interface DynamicSection {
  id: string;
  section_type: string;
  title: string;
  content: any;
  image_url: string | null;
  sort_order: number;
  active: boolean;
}

export default function AdminDynamicSections() {
  const [sections, setSections] = useState<DynamicSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editSection, setEditSection] = useState<DynamicSection | null>(null);
  const [formType, setFormType] = useState("partners");
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formImage, setFormImage] = useState("");
  const [formOrder, setFormOrder] = useState(0);
  const [formActive, setFormActive] = useState(true);

  const fetchSections = async () => {
    setLoading(true);
    const { data } = await supabase.from("dynamic_sections").select("*").order("sort_order");
    setSections((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchSections(); }, []);

  const openCreate = () => {
    setEditSection(null);
    setFormType("partners"); setFormTitle(""); setFormContent(""); setFormImage(""); setFormOrder(sections.length); setFormActive(true);
    setDialogOpen(true);
  };

  const openEdit = (s: DynamicSection) => {
    setEditSection(s);
    setFormType(s.section_type); setFormTitle(s.title);
    setFormContent(typeof s.content === "string" ? s.content : JSON.stringify(s.content, null, 2));
    setFormImage(s.image_url || ""); setFormOrder(s.sort_order); setFormActive(s.active);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    let parsedContent: any;
    try { parsedContent = JSON.parse(formContent); } catch { parsedContent = { text: formContent }; }
    const payload = { section_type: formType, title: formTitle, content: parsedContent, image_url: formImage || null, sort_order: formOrder, active: formActive };
    if (editSection) {
      const { error } = await supabase.from("dynamic_sections").update(payload).eq("id", editSection.id);
      if (error) { toast.error("Failed to update"); return; }
      toast.success("Section updated");
    } else {
      const { error } = await supabase.from("dynamic_sections").insert(payload);
      if (error) { toast.error("Failed to create"); return; }
      toast.success("Section created");
    }
    setDialogOpen(false);
    fetchSections();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("dynamic_sections").delete().eq("id", id);
    toast.success("Section deleted");
    fetchSections();
  };

  const typeLabels: Record<string, string> = { partners: "Trusted Partners", clients: "Happy Clients", testimonials: "Testimonials" };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">Dynamic Sections</h2>
          <p className="text-sm text-muted-foreground">Partners, testimonials, and more for the homepage</p>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Section</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((s, i) => (
          <motion.div key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={`rounded-xl border bg-card p-5 shadow-sm ${!s.active ? "opacity-50" : ""}`}>
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs rounded-full bg-primary/10 px-2 py-0.5 text-primary font-medium">{typeLabels[s.section_type] || s.section_type}</span>
                <h3 className="mt-1 font-semibold text-foreground">{s.title}</h3>
              </div>
              {s.image_url && <img src={s.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" />}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Order: {s.sort_order} • {s.active ? "Active" : "Inactive"}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => openEdit(s)} className="flex-1"><Edit className="h-3 w-3 mr-1" /> Edit</Button>
              <Button size="sm" variant="outline" onClick={() => handleDelete(s.id)} className="text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button>
            </div>
          </motion.div>
        ))}
        {sections.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <LayoutGrid className="mx-auto h-12 w-12 opacity-20 mb-3" />
            <p>No dynamic sections yet</p>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editSection ? "Edit" : "Create"} Section</DialogTitle><DialogDescription className="sr-only">Configure the section type, content, image, and display order.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Type</Label>
              <Select value={formType} onValueChange={setFormType}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="partners">Trusted Partners</SelectItem>
                  <SelectItem value="clients">Happy Clients</SelectItem>
                  <SelectItem value="testimonials">Testimonials</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Title</Label><Input value={formTitle} onChange={e => setFormTitle(e.target.value)} className="mt-1" /></div>
            <div><Label>Content (JSON or text)</Label><Textarea value={formContent} onChange={e => setFormContent(e.target.value)} className="mt-1 font-mono text-xs" rows={5} /></div>
            <div><Label>Image URL</Label><Input value={formImage} onChange={e => setFormImage(e.target.value)} className="mt-1" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Sort Order</Label><Input type="number" value={formOrder} onChange={e => setFormOrder(Number(e.target.value))} className="mt-1" /></div>
              <div className="flex items-center justify-between pt-6"><Label>Active</Label><Switch checked={formActive} onCheckedChange={setFormActive} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editSection ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
