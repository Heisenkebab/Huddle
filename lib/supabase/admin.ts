import { createClient } from "@supabase/supabase-js";

import { Database } from "@/types/database.types";

/**
 * Secret-key client that bypasses RLS. Only import it from server code, and
 * check the caller's input first: RLS won't.
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
