import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client for background jobs ONLY. It bypasses RLS, so it must never be imported by
 * agent code, chat routes or client components, and its key must never use a NEXT_PUBLIC_ name.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}