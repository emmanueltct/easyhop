import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Send, Save } from "lucide-react";

type Template = {
  id: string;
  category: string;
  event_key: string;
  title_template: string;
  body_template: string;
  action_url_template: string;
  enabled: boolean;
};

type CategorySetting = {
  id: string;
  category: string;
  role: string;
  enabled: boolean;
};

type AuditLog = {
  id: string;
  user_id: string;
  category: string;
  event_key: string;
  title: string;
  body: string;
  created_at: string;
};

const CATEGORIES = ["order", "refund", "payment", "account", "admin"];
const ROLES = ["admin", "seller", "buyer", "agent", "driver"];

export default function AdminNotificationsManagement() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [settings, setSettings] = useState<CategorySetting[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [broadcast, setBroadcast] = useState({ role: "buyer", title: "", body: "", url: "" });
  const [sending, setSending] = useState(false);

  const load = async () => {
    const [{ data: t }, { data: s }, { data: l }] = await Promise.all([
      supabase.from("notification_templates").select("*").order("category"),
      supabase.from("notification_category_settings").select("*"),
      supabase.from("notification_audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    setTemplates((t as Template[]) || []);
    setSettings((s as CategorySetting[]) || []);
    setLogs((l as AuditLog[]) || []);
  };

  useEffect(() => { load(); }, []);

  const saveTemplate = async (tpl: Template) => {
    const { error } = await supabase.from("notification_templates").update({
      title_template: tpl.title_template,
      body_template: tpl.body_template,
      action_url_template: tpl.action_url_template,
      enabled: tpl.enabled,
    }).eq("id", tpl.id);
    if (error) toast.error("Failed to save"); else toast.success("Template saved");
  };

  const toggleSetting = async (category: string, role: string, enabled: boolean) => {
    const existing = settings.find(s => s.category === category && s.role === role);
    if (existing) {
      await supabase.from("notification_category_settings").update({ enabled }).eq("id", existing.id);
    } else {
      await supabase.from("notification_category_settings").insert({ category, role: role as any, enabled });
    }
    setSettings(prev => {
      const idx = prev.findIndex(s => s.category === category && s.role === role);
      if (idx >= 0) { const next = [...prev]; next[idx] = { ...next[idx], enabled }; return next; }
      return [...prev, { id: crypto.randomUUID(), category, role, enabled }];
    });
  };

  const sendBroadcast = async () => {
    if (!broadcast.title || !broadcast.body) { toast.error("Title and body required"); return; }
    setSending(true);
    try {
      const { data: roleRows } = await supabase.from("user_roles").select("user_id").eq("role", broadcast.role as any);
      const userIds = (roleRows || []).map(r => r.user_id);
      if (!userIds.length) { toast.error("No users with this role"); return; }
      await supabase.functions.invoke("notify-event", {
        body: {
          event_key: "admin.alert",
          user_ids: userIds,
          variables: { title: broadcast.title, body: broadcast.body },
          url_override: broadcast.url || "/",
          dedup_key: `broadcast-${Date.now()}`,
        },
      });
      toast.success(`Sent to ${userIds.length} ${broadcast.role}(s)`);
      setBroadcast({ ...broadcast, title: "", body: "", url: "" });
      load();
    } catch (e: any) {
      toast.error(e.message || "Failed to send");
    } finally {
      setSending(false);
    }
  };

  const isEnabled = (cat: string, role: string) =>
    settings.find(s => s.category === cat && s.role === role)?.enabled ?? true;

  return (
    <div className="space-y-6">
      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="categories">Categories × Roles</TabsTrigger>
          <TabsTrigger value="broadcast">Send Alert</TabsTrigger>
          <TabsTrigger value="logs">Audit Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="space-y-4">
          {templates.map(tpl => (
            <Card key={tpl.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted mr-2">{tpl.category}</span>
                    {tpl.event_key}
                  </CardTitle>
                  <Switch
                    checked={tpl.enabled}
                    onCheckedChange={(v) => setTemplates(prev => prev.map(p => p.id === tpl.id ? { ...p, enabled: v } : p))}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div>
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={tpl.title_template}
                    onChange={(e) => setTemplates(prev => prev.map(p => p.id === tpl.id ? { ...p, title_template: e.target.value } : p))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Body</Label>
                  <Textarea
                    value={tpl.body_template}
                    onChange={(e) => setTemplates(prev => prev.map(p => p.id === tpl.id ? { ...p, body_template: e.target.value } : p))}
                    rows={2}
                  />
                </div>
                <div>
                  <Label className="text-xs">Action URL</Label>
                  <Input
                    value={tpl.action_url_template}
                    onChange={(e) => setTemplates(prev => prev.map(p => p.id === tpl.id ? { ...p, action_url_template: e.target.value } : p))}
                  />
                </div>
                <div className="text-xs text-muted-foreground">
                  Use <code className="bg-muted px-1 rounded">{`{{variable}}`}</code> placeholders.
                </div>
                <Button size="sm" onClick={() => saveTemplate(tpl)}><Save className="h-3 w-3 mr-1" /> Save</Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    {ROLES.map(r => <TableHead key={r} className="text-center capitalize">{r}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {CATEGORIES.map(cat => (
                    <TableRow key={cat}>
                      <TableCell className="font-medium capitalize">{cat}</TableCell>
                      {ROLES.map(role => (
                        <TableCell key={role} className="text-center">
                          <Switch
                            checked={isEnabled(cat, role)}
                            onCheckedChange={(v) => toggleSetting(cat, role, v)}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="broadcast">
          <Card>
            <CardHeader><CardTitle className="text-base">Send custom alert</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Target role</Label>
                <select
                  className="w-full mt-1 h-10 px-3 rounded-md border border-input bg-background"
                  value={broadcast.role}
                  onChange={(e) => setBroadcast({ ...broadcast, role: e.target.value })}
                >
                  {ROLES.map(r => <option key={r} value={r} className="capitalize">{r}</option>)}
                </select>
              </div>
              <div><Label>Title</Label><Input value={broadcast.title} onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })} /></div>
              <div><Label>Message</Label><Textarea rows={3} value={broadcast.body} onChange={(e) => setBroadcast({ ...broadcast, body: e.target.value })} /></div>
              <div><Label>Action URL (optional)</Label><Input value={broadcast.url} placeholder="/" onChange={(e) => setBroadcast({ ...broadcast, url: e.target.value })} /></div>
              <Button onClick={sendBroadcast} disabled={sending}><Send className="h-4 w-4 mr-1" /> {sending ? "Sending..." : "Send"}</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>User</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No logs yet</TableCell></TableRow>
                  ) : logs.map(l => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs">{new Date(l.created_at).toLocaleString()}</TableCell>
                      <TableCell><span className="text-xs font-mono px-2 py-0.5 rounded bg-muted">{l.category}</span></TableCell>
                      <TableCell className="text-xs">{l.event_key}</TableCell>
                      <TableCell className="text-xs">{l.title}</TableCell>
                      <TableCell className="text-xs font-mono">{l.user_id.slice(0, 8)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
