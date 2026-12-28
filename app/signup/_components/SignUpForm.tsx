"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  Field,
  PasswordField,
  SubmitArea,
} from "@/components/account/AccountForm";
import { isValidEmail, isValidPassword } from "@/lib/account";
import { createClient } from "@/lib/supabase/client";

import { createAccount } from "../_actions/create-account";

// The field each error of createAccount belongs to; the rest have none
const ERROR_FIELDS = {
  email_invalid: "email",
  email_taken: "email",
  password_too_short: "password",
  instance_password_invalid: "instancePassword",
  guest_session: null,
  create_failed: null,
} as const;
type SignUpError = keyof typeof ERROR_FIELDS;

function asSignUpError(error: string): SignUpError {
  return error in ERROR_FIELDS ? (error as SignUpError) : "create_failed";
}

async function signUp(
  email: string,
  password: string,
  instancePassword: string,
): Promise<SignUpError | null> {
  try {
    const result = await createAccount(email, password, instancePassword);
    return result.success ? null : asSignUpError(result.error);
  } catch {
    return "create_failed";
  }
}

async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const { error } = await createClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return !error;
  } catch {
    return false;
  }
}

export default function SignUpForm({
  needsInstancePassword,
}: {
  needsInstancePassword: boolean;
}) {
  const t = useTranslations("account");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [instancePassword, setInstancePassword] = useState("");
  const [error, setError] = useState<SignUpError | null>(null);
  const [pending, setPending] = useState(false);
  // Blocks a second submit before the re-render, which would try to create
  // the account twice
  const submitting = useRef(false);

  const canSubmit =
    isValidEmail(email) &&
    isValidPassword(password) &&
    (!needsInstancePassword || instancePassword !== "");

  const errorField = error && ERROR_FIELDS[error];
  const errorOf = (field: "email" | "password" | "instancePassword") =>
    error && errorField === field ? t(error) : null;

  async function submit() {
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);

    const signUpError = await signUp(email, password, instancePassword);
    if (signUpError) {
      submitting.current = false;
      setPending(false);
      setError(signUpError);
      return;
    }
    // Stays blocked: the account exists and the page is about to change
    if (await signIn(email, password)) {
      router.replace("/");
      router.refresh();
    } else {
      router.replace("/login");
    }
  }

  return (
    <form
      method="post"
      className="flex flex-col gap-6"
      onChange={() => setError(null)}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-[18px]">
        <Field
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          label={t("email")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errorOf("email")}
          readOnly={pending}
        />
        <PasswordField
          id="password"
          name="password"
          autoComplete="new-password"
          label={t("password")}
          hint={t("passwordHint")}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errorOf("password")}
          readOnly={pending}
        />
        {needsInstancePassword && (
          <PasswordField
            id="instance-password"
            name="instance-password"
            autoComplete="off"
            label={t("instancePassword")}
            hint={t("instancePasswordHint")}
            showLabel={t("showInstancePassword")}
            hideLabel={t("hideInstancePassword")}
            value={instancePassword}
            onChange={(e) => setInstancePassword(e.target.value)}
            error={errorOf("instancePassword")}
            readOnly={pending}
          />
        )}
      </div>
      <SubmitArea
        label={t("signUp")}
        pendingLabel={t("signingUp")}
        pending={pending}
        disabled={!canSubmit}
        error={error && !errorField ? t(error) : null}
      />
    </form>
  );
}
