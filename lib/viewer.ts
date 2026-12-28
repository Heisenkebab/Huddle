import { createClient } from "@/lib/supabase/server";

/** Not signed in, an anonymous guest who joined a trip, or a full account */
export type Viewer = "visitor" | "guest" | "account";

export async function getViewer(): Promise<Viewer> {
  const supabase = await createClient();
  // An error means the session is no longer valid, so they have to sign in
  const { data } = await supabase.auth.getClaims();
  if (!data) return "visitor";
  return data.claims.is_anonymous ? "guest" : "account";
}
