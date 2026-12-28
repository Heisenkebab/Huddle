"use server";

import { isValidEmail, isValidPassword } from "@/lib/account";
import { isInstancePasswordCorrect } from "@/lib/instance-password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ActionResult } from "@/types/action-result";

/**
 * Creates a permanent account and signs it in. Goes through the admin client
 * because the before-user-created hook rejects sign-ups from the browser.
 */
export async function createAccount(
  email: string,
  password: string,
  instancePassword?: string,
): Promise<ActionResult> {
  if (!isValidEmail(email)) return { success: false, error: "email_invalid" };
  if (!isValidPassword(password)) {
    return { success: false, error: "password_too_short" };
  }
  // Before the duplicate check, so outsiders can't probe for registered emails
  if (!isInstancePasswordCorrect(instancePassword)) {
    return { success: false, error: "instance_password_invalid" };
  }

  try {
    const credentials = { email: email.trim(), password };
    const { error: createError } =
      await createAdminClient().auth.admin.createUser({
        ...credentials,
        email_confirm: true,
        // The trip insert policy only lets accounts with this flag create trips
        app_metadata: { created_by_server: true },
      });
    if (createError?.code === "email_exists") {
      return { success: false, error: "email_taken" };
    }
    if (createError) throw createError;

    const supabase = await createClient();
    const { error: signInError } =
      await supabase.auth.signInWithPassword(credentials);
    if (signInError) throw signInError;

    return { success: true, data: undefined };
  } catch (error) {
    console.error("createAccount failed:", error);
    return { success: false, error: "create_failed" };
  }
}
