import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import AccountLayout, { SwitchLine } from "@/components/account/AccountLayout";
import { getViewer } from "@/lib/viewer";

import SignInForm from "./_components/SignInForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("signIn") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const viewer = await getViewer();
  if (viewer === "account") redirect("/");

  const t = await getTranslations("account");
  // Set by the sign-up form if it couldn't sign in to the new account
  const created = "created" in (await searchParams);

  return (
    <AccountLayout
      title={t("signIn")}
      subtitle={t(created ? "accountCreated" : "signInSubtitle")}
      circle="full"
    >
      <div className="flex flex-col gap-2">
        <SignInForm />
        {/* Guests can't sign up, see app/signup/page.tsx */}
        {viewer === "visitor" && (
          <SwitchLine text={t("noAccount")} href="/signup" link={t("signUp")} />
        )}
      </div>
      <section className="border-t pt-5 text-[13px] leading-[18px]">
        <h2 className="font-semibold">{t("invitedTitle")}</h2>
        <p className="mt-0.5 text-muted-strong">{t("invitedText")}</p>
      </section>
    </AccountLayout>
  );
}
