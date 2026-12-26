import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, Edit, FolderTree } from "lucide-react";
import { motion } from "framer-motion";

interface Category {
  id: string;
  name: string;
  icon: string;
  description: string;
  image_url: string | null;
  created_at: string;
}

export default function AdminCategoryManagement() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [formName, setFormName] = useState("");
  const [formIcon, setFormIcon] = useState("🛒");
  const [formDesc, setFormDesc] = useState("");
  const [formImage, setFormImage] = useState("");

  const fetchCategories = async () => {
    setLoading(true);
    const { data } = await supabase.from("categories").select("*").order("name");
    setCategories((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchCategories(); }, []);

  const openCreate = () => {
    setEditCat(null);
    setFormName(""); setFormIcon("🛒"); setFormDesc(""); setFormImage("");
    setDialogOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditCat(cat);
    setFormName(cat.name); setFormIcon(cat.icon); setFormDesc(cat.description || ""); setFormImage(cat.image_url || "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) { toast.error("Name is required"); return; }
    const payload = { name: formName.trim(), icon: formIcon, description: formDesc, image_url: formImage || null };
    if (editCat) {
      const { error } = await supabase.from("categories").update(payload).eq("id", editCat.id);
      if (error) { toast.error("Failed to update"); return; }
      toast.success("Category updated");
    } else {
      const { error } = await supabase.from("categories").insert(payload);
      if (error) { toast.error("Failed to create"); return; }
      toast.success("Category created");
    }
    setDialogOpen(false);
    fetchCategories();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) { toast.error("Cannot delete: may have linked products"); return; }
    toast.success("Category deleted");
    fetchCategories();
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">Product Categories</h2>
          <p className="text-sm text-muted-foreground">Create, edit, and delete product categories</p>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Category</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {categories.map((cat, i) => (
          <motion.div key={cat.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                {cat.image_url ? (
                  <img src={cat.image_url} alt={cat.name} className="h-12 w-12 rounded-lg object-cover" />
                ) : (
                  <span className="text-3xl">{cat.icon}</span>
                )}
                <div>
                  <h3 className="font-semibold text-foreground">{cat.name}</h3>
                  {cat.description && <p className="text-xs text-muted-foreground line-clamp-2">{cat.description}</p>}
                </div>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => openEdit(cat)} className="flex-1"><Edit className="h-3 w-3 mr-1" /> Edit</Button>
              <Button size="sm" variant="outline" onClick={() => handleDelete(cat.id)} className="text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button>
            </div>
          </motion.div>
        ))}
        {categories.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <FolderTree className="mx-auto h-12 w-12 opacity-20 mb-3" />
            <p>No categories yet</p>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editCat ? "Edit" : "Create"} Category</DialogTitle><DialogDescription className="sr-only">Set the category name, icon, description, and image.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div><Label>Name</Label><Input value={formName} onChange={e => setFormName(e.target.value)} className="mt-1" /></div>
            <div><Label>Icon (emoji)</Label><Input value={formIcon} onChange={e => setFormIcon(e.target.value)} className="mt-1" placeholder="🛒" /></div>
            <div><Label>Description</Label><Textarea value={formDesc} onChange={e => setFormDesc(e.target.value)} className="mt-1" rows={3} /></div>
            <div><Label>Image URL</Label><Input value={formImage} onChange={e => setFormImage(e.target.value)} className="mt-1" placeholder="https://..." /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editCat ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
