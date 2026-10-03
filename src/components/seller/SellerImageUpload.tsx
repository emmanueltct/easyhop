import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

export type UploadedImage = { url: string; public_id: string };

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

interface Props {
  value: UploadedImage | null;
  fallbackUrl?: string | null;
  onChange: (img: UploadedImage | null) => void;
}

export default function SellerImageUpload({ value, fallbackUrl, onChange }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const preview = value?.url || fallbackUrl || null;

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

  return (
    <div className="flex items-center gap-3">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border bg-muted">
        {preview && <img src={preview} alt="Product preview" className="h-full w-full object-cover" />}
      </div>
      <div className="space-y-1">
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-1" />}
            {value ? "Change photo" : "Upload my photo"}
          </Button>
          {value && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)} aria-label="Remove photo">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          {value ? "Customers will see your photo for your listing." : "Optional — otherwise the default product photo is shown."}
        </p>
      </div>
    </div>
  );
}
