import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";

const REPOSITORY = "https://github.com/FrilLab/frilassets";
const LINK = "inline-flex min-h-11 items-center underline underline-offset-4";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return pageMetadata({ title: t.about.title, description: t.about.description, path: "/about" });
}

const Section = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="grid scroll-mt-6 gap-x-10 gap-y-3 border-t py-8 md:grid-cols-[14rem_minmax(0,1fr)]">
    <h2 className="text-lg font-semibold">{title}</h2>
    <div className="max-w-2xl space-y-3">{children}</div>
  </section>
);

export default async function AboutPage() {
  const { t } = await getTranslations();
  const { about } = t;
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{about.heading}</h1>
      <p className="mt-3 mb-10 max-w-2xl text-lg text-muted-foreground">{about.intro}</p>

      <Section title={about.contentTitle}>
        <dl className="divide-y">
          {Object.entries(about.content).map(([type, text]) => (
            <div key={type} className="grid gap-x-6 py-3 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <dt className="font-medium">{t.types[type]}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title={about.madeTitle}>
        <p>{about.made}</p>
      </Section>
      <Section title={about.reviewTitle}>
        <p>{about.review}</p>
      </Section>
      <Section id="licenses" title={about.licenseTitle}>
        <p>{about.license}</p>
        <p className="text-muted-foreground">{about.licenseNote}</p>
        <p className="flex flex-wrap gap-x-6">
          <a href="https://creativecommons.org/publicdomain/zero/1.0/" className={LINK}>
            CC0 1.0
          </a>
          <a href="https://creativecommons.org/licenses/by/4.0/" className={LINK}>
            CC BY 4.0
          </a>
        </p>
      </Section>
      <Section title={about.installTitle}>
        <ol className="list-decimal space-y-2 pl-5">
          {Object.entries(about.steps).map(([step, text]) => (
            <li key={step}>{text}</li>
          ))}
        </ol>
        <Button asChild className="mt-2">
          <Link href="/assets" prefetch={false}>
            {t.home.browse}
          </Link>
        </Button>
      </Section>
      <Section title={about.openTitle}>
        <p>{about.open}</p>
        <p className="flex flex-wrap gap-x-6">
          <a href={REPOSITORY} className={LINK}>
            {about.source}
          </a>
          <a href={`${REPOSITORY}/issues`} className={LINK}>
            {about.issues}
          </a>
        </p>
      </Section>
    </>
  );
}
