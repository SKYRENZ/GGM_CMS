import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

/**
 * Server-only Supabase admin client using SUPABASE_SECRET_KEY.
 * Never import this in Client Components.
 */
export function createAdminSupabaseClient() {
  const { url } = getSupabaseConfig();
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!url || !secretKey) {
    return null;
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
