"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  Field,
  PasswordField,
  SubmitArea,
} from "@/components/account/AccountForm";
import { createClient } from "@/lib/supabase/client";

type SignInError = "invalid_credentials" | "rate_limited" | "sign_in_failed";

/**
 * Signs in from the browser on purpose: Supabase limits attempts per IP
 * address, and through the server all visitors would share a single one.
 */
async function signIn(
  email: string,
  password: string,
): Promise<SignInError | null> {
  try {
    const { error } = await createClient().auth.signInWithPassword({
      email,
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

export default function SignInForm() {
  const t = useTranslations("account");
  const router = useRouter();
  const [error, setError] = useState<SignInError | null>(null);
  const [pending, setPending] = useState(false);
  // Blocks a second submit before the re-render
  const submitting = useRef(false);

  const wrongCredentials = error === "invalid_credentials";

  // The fields stay uncontrolled: browsers can autofill them on load without
  // an event React would see
  async function submit(form: HTMLFormElement) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);

    const data = new FormData(form);
    const signInError = await signIn(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (!signInError) {
      // Stays blocked: the page is about to change
      router.replace("/");
      router.refresh();
      return;
    }
    submitting.current = false;
    setPending(false);
    setError(signInError);
  }

  return (
    <form
      method="post"
      className="flex flex-col gap-6"
      onChange={() => setError(null)}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-[18px]">
        <Field
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          label={t("email")}
          invalid={wrongCredentials}
          readOnly={pending}
        />
        <PasswordField
          id="password"
          name="password"
          autoComplete="current-password"
          label={t("password")}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          error={wrongCredentials ? t("invalid_credentials") : null}
          readOnly={pending}
        />
      </div>
      <SubmitArea
        label={t("signIn")}
        pendingLabel={t("signingIn")}
        pending={pending}
        disabled={error === "rate_limited"}
        error={error && !wrongCredentials ? t(error) : null}
      />
    </form>
  );
}
