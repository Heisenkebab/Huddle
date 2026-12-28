import { inject, vi } from "vitest";

// lib/supabase/admin.ts isn't mocked and reads these when creating its client
process.env.NEXT_PUBLIC_SUPABASE_URL = inject("supabaseUrl");
process.env.SUPABASE_SECRET_KEY = inject("supabaseSecretKey");

// Outside of Next there are no request cookies to read a session from, so
// server actions get a client for whoever signed in with signInAs()
vi.mock("@/lib/supabase/server", async () => {
  const { createServerSessionClient } = await import("./session");
  return { createClient: createServerSessionClient };
});
