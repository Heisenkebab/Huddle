import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import AccountLayout, { SwitchLine } from "@/components/account/AccountLayout";
import { isInstancePasswordRequired } from "@/lib/instance-password";
import { getViewer } from "@/lib/viewer";

import SignUpForm from "./_components/SignUpForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("signUp") };
}

export default async function SignUpPage() {
  // Reads cookies, so the page renders per request and INSTANCE_PASSWORD
  // doesn't have to be set at build time
  const viewer = await getViewer();
  // Guests too: a new account would cost them their guest account
  if (viewer !== "visitor") redirect("/");

  const t = await getTranslations("account");

  return (
    <AccountLayout
      title={t("signUp")}
      subtitle={t("signUpSubtitle")}
      circle="freeSpot"
    >
      <div className="flex flex-col gap-2">
        <SignUpForm needsInstancePassword={isInstancePasswordRequired()} />
        <SwitchLine text={t("haveAccount")} href="/login" link={t("signIn")} />
      </div>
    </AccountLayout>
  );
}
