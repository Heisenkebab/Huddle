import { useTranslations } from "next-intl";
import Link from "next/link";
import { Suspense } from "react";

import { getViewer } from "@/lib/viewer";

/** Home page: a trip is opened through its link /trip/<id>. */
export default function Home() {
  const t = useTranslations("home");

  return (
    <main className="mx-auto max-w-[480px] px-6 py-16 text-center">
      <h1 className="mb-2 text-[28px]">Huddle</h1>
      <p className="text-muted-foreground">{t("openTrip")}</p>
      <div className="mt-4 min-h-11">
        <Suspense>
          <VisitorSignInLink />
        </Suspense>
      </div>
    </main>
  );
}

async function VisitorSignInLink() {
  return (await getViewer()) === "visitor" ? <SignInLink /> : null;
}

function SignInLink() {
  const t = useTranslations("account");

  return (
    <Link
      href="/login"
      className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring active:opacity-80 dark:text-ring"
    >
      {t("signIn")}
    </Link>
  );
}
