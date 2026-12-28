import { expect } from "vitest";

import de from "@/messages/de.json";
import en from "@/messages/en.json";
import { ActionResult } from "@/types/action-result";

import { createServerSessionClient } from "./session";

const locales = { de, en };

// Errors come back as message keys under "account", so every locale needs a
// translation
export function expectTranslatedError(
  result: ActionResult,
  key: keyof typeof en.account,
) {
  expect(result).toEqual({ success: false, error: key });
  for (const [locale, messages] of Object.entries(locales)) {
    expect(messages.account[key], `${locale}: account.${key}`).toMatch(/\S/);
  }
}

// The user a request made after the action would run as
export async function signedInUser() {
  const client = await createServerSessionClient();
  const { data } = await client.auth.getUser();
  return data.user;
}
