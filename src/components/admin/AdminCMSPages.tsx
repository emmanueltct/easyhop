import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Edit, FileText, Eye, EyeOff } from "lucide-react";
import { motion } from "framer-motion";

interface CMSPage {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  badge_label: string | null;
  hero_image_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  is_visible: boolean;
  content: string;
  updated_at: string;
}

export default function AdminCMSPages() {
  const { user } = useAuth();
  const [pages, setPages] = useState<CMSPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editPage, setEditPage] = useState<CMSPage | null>(null);
  const [form, setForm] = useState<Partial<CMSPage>>({});

  const fetchPages = async () => {
    setLoading(true);
    const { data } = await supabase.from("cms_pages").select("*").order("slug");
    setPages((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchPages(); }, []);

  const openEdit = (page: CMSPage) => {
    setEditPage(page);
    setForm({ ...page });
  };

  const handleSave = async () => {
    if (!editPage) return;
    const { error } = await supabase.from("cms_pages").update({
      title: form.title,
      subtitle: form.subtitle,
      badge_label: form.badge_label,
      hero_image_url: form.hero_image_url,
      contact_email: form.contact_email,
      contact_phone: form.contact_phone,
      is_visible: form.is_visible,
      content: form.content,
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
    }).eq("id", editPage.id);
    if (error) { toast.error("Failed to update page"); return; }
    toast.success("Page updated");
    setEditPage(null);
    fetchPages();
  };

  const toggleVisibility = async (page: CMSPage) => {
    const { error } = await supabase.from("cms_pages").update({
      is_visible: !page.is_visible, updated_by: user?.id, updated_at: new Date().toISOString(),
    }).eq("id", page.id);
    if (error) { toast.error("Failed to update"); return; }
    toast.success(page.is_visible ? "Page hidden" : "Page visible");
    fetchPages();
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-foreground">CMS Pages</h2>
        <p className="text-sm text-muted-foreground">Edit About Us, Privacy Policy, Terms & Conditions. Toggle visibility to hide pages from visitors.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((page, i) => (
          <motion.div key={page.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <FileText className="h-5 w-5 text-primary" />
              <div className="flex-1">
                <h3 className="font-semibold text-foreground">{page.title}</h3>
                <p className="text-xs text-muted-foreground">/{page.slug}</p>
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${page.is_visible ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                {page.is_visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                {page.is_visible ? "Visible" : "Hidden"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-3 mb-3">{(page.subtitle || page.content || "").replace(/<[^>]*>/g, '').slice(0, 150)}...</p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{new Date(page.updated_at).toLocaleDateString()}</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => toggleVisibility(page)} title={page.is_visible ? "Hide" : "Show"}>
                  {page.is_visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button size="sm" variant="outline" onClick={() => openEdit(page)}><Edit className="h-3 w-3 mr-1" /> Edit</Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <Dialog open={!!editPage} onOpenChange={() => setEditPage(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit: {editPage?.title}</DialogTitle><DialogDescription className="sr-only">Edit this public page's visibility and content.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label className="text-sm">Visible to public</Label>
                <p className="text-xs text-muted-foreground">When off, the page shows a "not available" message.</p>
              </div>
              <Switch checked={!!form.is_visible} onCheckedChange={(v) => setForm({ ...form, is_visible: v })} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>Title</Label><Input value={form.title || ""} onChange={e => setForm({ ...form, title: e.target.value })} className="mt-1" /></div>
              <div><Label>Badge label</Label><Input value={form.badge_label || ""} onChange={e => setForm({ ...form, badge_label: e.target.value })} className="mt-1" /></div>
            </div>
            <div>
              <Label>Subtitle</Label>
              <Textarea value={form.subtitle || ""} onChange={e => setForm({ ...form, subtitle: e.target.value })} className="mt-1" rows={2} />
            </div>
            <div>
              <Label>Hero image URL</Label>
              <Input value={form.hero_image_url || ""} onChange={e => setForm({ ...form, hero_image_url: e.target.value })} className="mt-1" placeholder="https://..." />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>Contact email</Label><Input value={form.contact_email || ""} onChange={e => setForm({ ...form, contact_email: e.target.value })} className="mt-1" /></div>
              <div><Label>Contact phone</Label><Input value={form.contact_phone || ""} onChange={e => setForm({ ...form, contact_phone: e.target.value })} className="mt-1" /></div>
            </div>
            <div>
              <Label>Content (HTML — use &lt;h2&gt; for numbered sections)</Label>
              <Textarea value={form.content || ""} onChange={e => setForm({ ...form, content: e.target.value })} className="mt-1 font-mono text-xs" rows={15} />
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
