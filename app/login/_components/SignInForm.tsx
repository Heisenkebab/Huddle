"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  Field,
  PasswordField,
  SubmitArea,
} from "@/components/account/AccountForm";
import { signIn, type SignInError } from "@/lib/sign-in";

// Supabase allows new attempts gradually, so there is no exact time to wait for
const RATE_LIMIT_PAUSE_MS = 60_000;

export default function SignInForm() {
  const t = useTranslations("account");
  const router = useRouter();
  const [error, setError] = useState<SignInError | null>(null);
  const [pending, setPending] = useState(false);
  // Blocks a second submit before the re-render
  const submitting = useRef(false);

  const wrongCredentials = error === "invalid_credentials";

  useEffect(() => {
    if (error !== "rate_limited") return;
    const timer = setTimeout(() => setError(null), RATE_LIMIT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [error]);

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
