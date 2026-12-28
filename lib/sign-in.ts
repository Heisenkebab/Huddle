import { createClient } from "@/lib/supabase/client";

export type SignInError =
  "invalid_credentials" | "rate_limited" | "sign_in_failed";

/**
 * Only call it in the browser: Supabase limits attempts per IP address, and
 * through the server all visitors would share a single one.
 */
export async function signIn(
  email: string,
  password: string,
): Promise<SignInError | null> {
  try {
    const { error } = await createClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (!error) return null;
    if (error.code === "invalid_credentials") return "invalid_credentials";
    if (error.code === "over_request_rate_limit" || error.status === 429) {
      return "rate_limited";
    }
  } catch {
    // Same message as for any other failure
  }
  return "sign_in_failed";
}
