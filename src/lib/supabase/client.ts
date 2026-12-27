import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Checks whether Supabase integration is explicitly enabled via feature flag
 * and has the required public environment variables configured.
 */
export function isSupabaseEnabled(): boolean {
  const flag =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_USE_SUPABASE"]) ||
    (typeof process !== "undefined" && process.env?.["USE_SUPABASE"]);

  if (flag !== "true") return false;

  const url =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_SUPABASE_URL"]) ||
    (typeof process !== "undefined" && process.env?.["SUPABASE_URL"]);

  const key =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_SUPABASE_PUBLISHABLE_KEY"]) ||
    (typeof process !== "undefined" && process.env?.["SUPABASE_PUBLISHABLE_KEY"]);

  return Boolean(url && key);
}

/**
 * Lazily returns the auto-generated Supabase client only when the feature flag
 * is enabled and credentials are present. Returns null otherwise so existing
 * routes and tests never fail when Supabase is disabled or unconfigured.
 */
export async function getSupabaseClient(): Promise<SupabaseClient<Database> | null> {
  if (!isSupabaseEnabled()) return null;
  const mod = await import("@/integrations/supabase/client");
  return mod.supabase;
}
