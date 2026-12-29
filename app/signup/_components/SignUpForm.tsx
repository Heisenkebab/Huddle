"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  Field,
  PasswordField,
  SubmitArea,
} from "@/components/account/AccountForm";
import { checkPassword, isValidEmail } from "@/lib/account";
import { signIn } from "@/lib/sign-in";

import { createAccount } from "../_actions/create-account";

// The field each error of createAccount belongs to; the rest have none
const ERROR_FIELDS = {
  email_invalid: "email",
  email_taken: "email",
  password_too_short: "password",
  password_too_long: "password",
  password_has_spaces: "password",
  password_too_weak: "password",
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

function readFields(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    email: String(data.get("email")),
    password: String(data.get("password")),
    // Missing on a public instance
    instancePassword: String(data.get("instance-password") ?? ""),
  };
}

export default function SignUpForm({
  needsInstancePassword,
}: {
  needsInstancePassword: boolean;
}) {
  const t = useTranslations("account");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [canSubmit, setCanSubmit] = useState(false);
  const [error, setError] = useState<SignUpError | null>(null);
  const [pending, setPending] = useState(false);
  // Blocks a second submit before the re-render, which would try to create
  // the account twice
  const submitting = useRef(false);

  function validate(form: HTMLFormElement) {
    const { email, password, instancePassword } = readFields(form);
    const passwordError = checkPassword(password);
    // The hint already says how long it has to be, so no error while typing
    setError(passwordError === "password_too_short" ? null : passwordError);
    setCanSubmit(
      isValidEmail(email) &&
        !passwordError &&
        (!needsInstancePassword || instancePassword !== ""),
    );
  }

  // The fields stay uncontrolled and are checked once on load: they may have
  // been filled in before React was listening
  useEffect(() => {
    if (formRef.current) validate(formRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const errorField = error && ERROR_FIELDS[error];
  const errorOf = (field: "email" | "password" | "instancePassword") =>
    error && errorField === field ? t(error) : null;

  async function submit(form: HTMLFormElement) {
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);

    const { email, password, instancePassword } = readFields(form);
    const signUpError = await signUp(email, password, instancePassword);
    if (signUpError) {
      submitting.current = false;
      setPending(false);
      setError(signUpError);
      return;
    }
    // Stays blocked: the account exists and the page is about to change
    if (await signIn(email, password)) {
      router.replace("/login?created");
    } else {
      router.replace("/");
      router.refresh();
    }
  }

  return (
    <form
      ref={formRef}
      method="post"
      className="flex flex-col gap-6"
      onChange={(e) => validate(e.currentTarget)}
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
