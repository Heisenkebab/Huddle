"use server";

import {
  isPasswordTooLong,
  isValidEmail,
  isValidPassword,
} from "@/lib/account";
import {
  isInstancePasswordCorrect,
  isInstancePasswordRequired,
} from "@/lib/instance-password";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/viewer";
import { ActionResult } from "@/types/action-result";

/**
 * Creates a permanent account; the browser signs in to it afterwards. Uses the
 * admin client because the before-user-created hook rejects browser sign-ups.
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
  if (isPasswordTooLong(password)) {
    return { success: false, error: "password_too_long" };
  }
  // Before the duplicate check, so outsiders can't probe for registered emails
  if (
    isInstancePasswordRequired() &&
    !isInstancePasswordCorrect(instancePassword)
  ) {
    return { success: false, error: "instance_password_invalid" };
  }

  try {
    // Signing in to the new account would cost guests their guest account
    if ((await getViewer()) === "guest") {
      return { success: false, error: "guest_session" };
    }

    const { error: createError } =
      await createAdminClient().auth.admin.createUser({
        email: email.trim(),
        password,
        email_confirm: true,
        // The trip insert policy only lets accounts with this flag create trips
        app_metadata: { created_by_server: true },
      });
    if (createError?.code === "email_exists") {
      return { success: false, error: "email_taken" };
    }
    if (createError) throw createError;

    return { success: true, data: undefined };
  } catch (error) {
    console.error("createAccount failed:", error);
    return { success: false, error: "create_failed" };
  }
}
