import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";

// Painted in this order inside a 600 × 600 frame, see public/account
const PEOPLE = [
  { src: "/account/person-1.svg", left: 200, top: 0 },
  { src: "/account/person-2.svg", left: 356.37, top: 75.3 },
  { src: "/account/person-3.svg", left: 394.99, top: 244.5 },
  { src: "/account/person-4.svg", left: 286.78, top: 380.19 },
  { src: "/account/person-5.svg", left: 113.22, top: 380.19 },
  { src: "/account/person-7.svg", left: 43.63, top: 75.3 },
  { src: "/account/free-spot.png", left: -26.18, top: 251.62 },
];
const FRAME = 600;
const PERSON = 200;

/**
 * Sign-in and sign-up. Mobile: one column, the green panel is a banner on top.
 * Laptop: the panel fills the left side, the form is centered on the right.
 */
export default function AccountLayout({
  title,
  subtitle,
  circle,
  children,
}: {
  title: string;
  subtitle: string;
  /** "freeSpot" keeps one place in the circle open for the new person */
  circle: "full" | "freeSpot";
  children: React.ReactNode;
}) {
  const t = useTranslations("account");

  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col gap-6 px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:grid lg:max-w-none lg:grid-cols-[minmax(0,640fr)_minmax(0,752fr)] lg:gap-0 lg:p-6">
      <section className="relative min-h-[120px] shrink-0 overflow-hidden rounded-3xl bg-brand px-5 py-[18px] text-white lg:sticky lg:top-6 lg:flex lg:h-[calc(100dvh-3rem)] lg:flex-col lg:justify-between lg:rounded-[32px] lg:p-14">
        <Circle kind={circle} />
        <p className="relative text-[22px] leading-7 font-bold">Huddle</p>
        <div className="relative mt-3.5 lg:mt-0">
          <p className="max-w-[150px] text-[15px] leading-[21px] lg:max-w-none lg:text-[clamp(2rem,3.055vw,2.75rem)] lg:leading-[1.18] lg:font-bold lg:tracking-[-0.02em] lg:text-balance">
            {t("claim")}
          </p>
          <p className="mt-3 hidden text-base lg:block">{t("tagline")}</p>
        </div>
      </section>

      <div className="flex w-full flex-col gap-6 lg:max-w-[400px] lg:gap-7 lg:self-center lg:justify-self-center">
        <header>
          <h1 className="text-[28px] leading-[34px] font-bold">{title}</h1>
          <p className="mt-2.5 text-[15px] leading-[22px] text-muted-strong">
            {subtitle}
          </p>
        </header>
        {children}
      </div>
    </main>
  );
}

/**
 * Hangs over the panel's right edge. On narrow phones it moves out further to
 * keep clear of the claim; on laptops it shrinks with the panel's width and
 * height so it never reaches the texts above and below.
 */
function Circle({ kind }: { kind: "full" | "freeSpot" }) {
  return (
    <div
      aria-hidden
      className="absolute -top-7 left-[max(calc(100%-146px),178px)] size-[180px] lg:top-2.5 lg:right-[calc(var(--circle)*-0.1)] lg:left-auto lg:aspect-square lg:h-auto lg:w-(--circle) lg:[--circle:max(120px,min(93.75%,120%-168px,100dvh-300px))]"
    >
      {kind === "full" ? (
        <Image
          src="/account/circle.svg"
          alt=""
          width={FRAME}
          height={FRAME}
          loading="eager"
          fetchPriority="high"
          className="size-full"
        />
      ) : (
        PEOPLE.map(({ src, left, top }) => (
          <Image
            key={src}
            src={src}
            alt=""
            width={PERSON}
            height={PERSON}
            loading="eager"
            fetchPriority="high"
            className="absolute size-1/3"
            style={{
              left: `${(left / FRAME) * 100}%`,
              top: `${(top / FRAME) * 100}%`,
            }}
          />
        ))
      )}
    </div>
  );
}

/** "No account yet? Create account" and the way back */
export function SwitchLine({
  text,
  href,
  link,
}: {
  text: string;
  href: string;
  link: string;
}) {
  return (
    <p className="flex min-h-11 flex-wrap items-center justify-center gap-x-1.5 text-[15px] text-muted-strong">
      {text}
      <Link
        href={href}
        className="inline-flex min-h-11 items-center rounded-md font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring active:opacity-80 dark:text-ring"
      >
        {link}
      </Link>
    </p>
  );
}
