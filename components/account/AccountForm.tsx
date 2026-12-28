"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FieldProps = Omit<React.ComponentProps<"input">, "id"> & {
  id: string;
  label: string;
  hint?: string;
  /** Replaces the hint and marks the field as invalid */
  error?: string | null;
  /** Marks the field without a message, when another field explains it */
  invalid?: boolean;
};

export function Field({
  id,
  label,
  hint,
  error,
  invalid = Boolean(error),
  className,
  children,
  ...input
}: FieldProps) {
  const messageId = `${id}-message`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-[13px] leading-4 font-semibold">
        {label}
      </Label>
      <div className="relative">
        {/* 16px on mobile: iOS zooms in on anything smaller */}
        <Input
          id={id}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            "h-[50px] rounded-[14px] bg-card px-4 text-base shadow-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset aria-invalid:border-error aria-invalid:ring-1 aria-invalid:ring-error aria-invalid:ring-inset aria-invalid:focus-visible:outline-2 aria-invalid:focus-visible:outline-offset-2 aria-invalid:focus-visible:outline-ring aria-invalid:focus-visible:outline-solid md:text-base lg:text-[15px]",
            className,
          )}
          {...input}
        />
        {children}
      </div>
      {error ? (
        <p
          id={messageId}
          role="alert"
          className="text-[13px] leading-[18px] text-error"
        >
          {error}
        </p>
      ) : (
        hint && (
          <p
            id={messageId}
            className="text-[13px] leading-[18px] text-muted-strong"
          >
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function PasswordField({
  showLabel,
  hideLabel,
  ...field
}: Omit<FieldProps, "type" | "children"> & {
  /** Say which password they mean, the visible texts are just "Show"/"Hide" */
  showLabel: string;
  hideLabel: string;
}) {
  const t = useTranslations("account");
  const [visible, setVisible] = useState(false);

  return (
    <Field {...field} type={visible ? "text" : "password"} className="pr-28">
      <button
        type="button"
        aria-label={visible ? hideLabel : showLabel}
        onClick={() => setVisible(!visible)}
        className="absolute top-[3px] right-[3px] h-11 rounded-[11px] px-3.5 text-[13px] font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring active:opacity-80 dark:text-ring"
      >
        {visible ? t("hide") : t("show")}
      </button>
    </Field>
  );
}

/** The submit button, with the form's error card above it if there is one */
export function SubmitArea({
  label,
  pendingLabel,
  pending,
  disabled,
  error,
}: {
  label: string;
  pendingLabel: string;
  pending: boolean;
  disabled?: boolean;
  /** An error that belongs to no single field */
  error?: string | null;
}) {
  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p
          role="alert"
          className="rounded-[14px] border border-error bg-card px-4 py-3.5 text-[13px] leading-[18px] text-error"
        >
          {error}
        </p>
      )}
      {/* aria-disabled while pending, because disabled would drop the focus */}
      <Button
        type="submit"
        disabled={disabled}
        aria-disabled={pending || undefined}
        className="h-[50px] w-full rounded-[14px] bg-brand text-[15px] font-semibold text-white shadow-none hover:bg-brand-active focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:brightness-90 disabled:pointer-events-auto disabled:bg-disabled disabled:text-muted-strong disabled:opacity-100 disabled:active:brightness-100 aria-disabled:bg-brand-active aria-disabled:active:brightness-100"
      >
        {pending ? pendingLabel : label}
      </Button>
    </div>
  );
}
