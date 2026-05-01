import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";

/** Admin view of all buyer tracking links generated via the Track page. */
const VillageTrackingLinksAdmin = () => {
  const [links, setLinks] = useState<any[]>([]);

  const load = async () => {
    const { data } = await supabase
      .from("village_tracking_links")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    setLinks(data || []);
  };
  useEffect(() => { load(); }, []);

  const linkUrl = (token: string) => `${window.location.origin}/village/track?t=${token}`;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Buyer tracking links ({links.length})</h3>
        <Button size="sm" variant="outline" onClick={load}>Refresh</Button>
      </div>
      <div className="space-y-2">
        {links.map((l) => (
          <div key={l.id} className="border rounded p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-medium">{l.buyer_phone}</div>
              <div className="text-xs text-muted-foreground">
                Created {new Date(l.created_at).toLocaleString()} · Opens: {l.open_count}
                {l.last_opened_at && <> · Last opened {new Date(l.last_opened_at).toLocaleString()}</>}
              </div>
              <div className="text-xs font-mono break-all text-muted-foreground mt-1">{linkUrl(l.token)}</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(linkUrl(l.token)); toast.success("Copied"); }}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={linkUrl(l.token)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a>
              </Button>
            </div>
          </div>
        ))}
        {links.length === 0 && <p className="text-center text-muted-foreground py-6">No tracking links generated yet.</p>}
      </div>
    </Card>
  );
};

export default VillageTrackingLinksAdmin;
