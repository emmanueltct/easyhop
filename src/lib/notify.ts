// Helper to trigger notifications from the client.
// Wraps the notify-event edge function which substitutes templates and pushes.
import { supabase } from "@/integrations/supabase/client";

export interface NotifyArgs {
  event_key: string;
  user_ids: string[];
  /** Also notify everyone holding one of these roles (resolved server-side). */
  include_roles?: string[];
  variables?: Record<string, string | number>;
  dedup_key?: string;
  url_override?: string;
  title_override?: string;
  body_override?: string;
}

export async function notifyEvent(args: NotifyArgs): Promise<void> {
  if (!args.user_ids?.length && !args.include_roles?.length) return;
  try {
    await supabase.functions.invoke("notify-event", { body: args });
  } catch (e) {
    console.error("notifyEvent failed", e);
  }
}

export function shortOrderId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}
