import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ImagePlus, Link2, Loader2, X } from "lucide-react";
import { toast } from "sonner";

/** public_id is set only for Cloudinary uploads; linked images have public_id = null. */
export type UploadedImage = { url: string; public_id: string | null };

/** Uploads to Cloudinary with a server-signed request. Only a valid URL is ever returned. */
export async function uploadToCloudinary(file: File): Promise<UploadedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > 8 * 1024 * 1024) throw new Error("Image must be under 8 MB");
  const { data: sig, error } = await supabase.functions.invoke("cloudinary-sign", { body: {} });
  if (error || !sig?.signature) throw new Error(sig?.error || "Could not prepare the upload");
  const fd = new FormData();
  fd.append("file", file);
  fd.append("api_key", sig.api_key);
  fd.append("timestamp", String(sig.timestamp));
  fd.append("folder", sig.folder);
  fd.append("signature", sig.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloud_name}/image/upload`, { method: "POST", body: fd });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.secure_url) throw new Error(out?.error?.message || "Upload failed");
  return { url: out.secure_url, public_id: out.public_id };
}

/** Checks a pasted link really loads as an image. */
export function validateImageUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const u = new URL(url);
      if (!["http:", "https:"].includes(u.protocol)) return resolve(false);
    } catch { return resolve(false); }
    const img = new Image();
    const t = setTimeout(() => resolve(false), 10000);
    img.onload = () => { clearTimeout(t); resolve(img.naturalWidth > 0); };
    img.onerror = () => { clearTimeout(t); resolve(false); };
    img.src = url;
  });
}

/**
 * Safely removes a replaced seller image from Cloudinary. The server verifies the
 * caller owns the record and the asset is in their own folder and no longer used.
 */
export async function deleteReplacedSellerImage(kind: "listing" | "variation", id: string, publicId?: string | null) {
  if (!publicId) return;
  try {
    await supabase.functions.invoke("cloudinary-sign", { body: { action: "destroy", kind, id, public_id: publicId } });
  } catch { /* old image cleanup is best-effort */ }
}

interface Props {
  value: UploadedImage | null;
  fallbackUrl?: string | null;
  onChange: (img: UploadedImage | null) => void;
  compact?: boolean;
  hint?: string;
}

export default function SellerImageUpload({ value, fallbackUrl, onChange, compact, hint }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [link, setLink] = useState("");
  const preview = value?.url || fallbackUrl || null;
  const size = compact ? "h-14 w-14" : "h-20 w-20";

  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await uploadToCloudinary(f));
      toast.success("Photo uploaded");
    } catch (e: any) {
      toast.error(e.message || "Upload failed — please try again");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  const useLink = async () => {
    const url = link.trim();
    if (!url) return;
    setBusy(true);
    const ok = await validateImageUrl(url);
    setBusy(false);
    if (!ok) { toast.error("That link doesn't open as an image. Check the address and try again."); return; }
    onChange({ url, public_id: null });
    setLink("");
    toast.success("Image link added");
  };

  return (
    <div className="flex items-start gap-3">
      <div className={`${size} shrink-0 overflow-hidden rounded-lg border bg-muted`}>
        {preview && <img src={preview} alt="Product preview" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="inline-flex rounded-md border p-0.5 text-[11px]">
          <button type="button" onClick={() => setMode("upload")}
            className={`rounded px-2 py-0.5 ${mode === "upload" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Upload</button>
          <button type="button" onClick={() => setMode("link")}
            className={`rounded px-2 py-0.5 ${mode === "link" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Paste link</button>
        </div>
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex gap-2">
          {mode === "upload" ? (
            <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-1" />}
              {value ? "Change photo" : "Browse photo"}
            </Button>
          ) : (
            <>
              <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…/photo.jpg"
                className="h-8 text-xs" maxLength={500} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), useLink())} />
              <Button type="button" size="sm" variant="outline" onClick={useLink} disabled={busy || !link.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              </Button>
            </>
          )}
          {value && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)} aria-label="Remove photo">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          {hint ?? (value ? "Customers will see this photo for your listing." : "Optional — otherwise the default product photo is shown.")}
        </p>
      </div>
    </div>
  );
}
