import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Edit, FileText } from "lucide-react";
import { motion } from "framer-motion";

interface CMSPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  updated_at: string;
}

export default function AdminCMSPages() {
  const { user } = useAuth();
  const [pages, setPages] = useState<CMSPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editPage, setEditPage] = useState<CMSPage | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");

  const fetchPages = async () => {
    setLoading(true);
    const { data } = await supabase.from("cms_pages").select("*").order("slug");
    setPages((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchPages(); }, []);

  const openEdit = (page: CMSPage) => {
    setEditPage(page);
    setFormTitle(page.title);
    setFormContent(page.content);
  };

  const handleSave = async () => {
    if (!editPage) return;
    const { error } = await supabase.from("cms_pages").update({
      title: formTitle, content: formContent, updated_by: user?.id, updated_at: new Date().toISOString(),
    }).eq("id", editPage.id);
    if (error) { toast.error("Failed to update page"); return; }
    toast.success("Page updated");
    setEditPage(null);
    fetchPages();
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-foreground">CMS Pages</h2>
        <p className="text-sm text-muted-foreground">Edit About Us, Privacy Policy, Terms & Conditions</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((page, i) => (
          <motion.div key={page.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <FileText className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-semibold text-foreground">{page.title}</h3>
                <p className="text-xs text-muted-foreground">/{page.slug}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-3 mb-3">{page.content.replace(/<[^>]*>/g, '').slice(0, 150)}...</p>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Updated: {new Date(page.updated_at).toLocaleDateString()}</span>
              <Button size="sm" variant="outline" onClick={() => openEdit(page)}><Edit className="h-3 w-3 mr-1" /> Edit</Button>
            </div>
          </motion.div>
        ))}
      </div>

      <Dialog open={!!editPage} onOpenChange={() => setEditPage(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader><DialogTitle>Edit: {editPage?.title}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Title</Label><Input value={formTitle} onChange={e => setFormTitle(e.target.value)} className="mt-1" /></div>
            <div>
              <Label>Content (HTML supported)</Label>
              <Textarea value={formContent} onChange={e => setFormContent(e.target.value)} className="mt-1 font-mono text-xs" rows={15} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPage(null)}>Cancel</Button>
            <Button onClick={handleSave}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
