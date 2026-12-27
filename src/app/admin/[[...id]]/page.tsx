import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/layout/wordmark";
import { AdminApp } from "@/features/admin/admin-app";
import { siteOrigin } from "@/lib/data";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = (): Promise<Metadata> => pageMetadata({ title: "Admin", description: "Maintainer area" });

/** This page holds no data. The browser loads everything from /api/admin/, which checks the identity on each request. */
export default async function AdminPage({ params }: PageProps<"/admin/[[...id]]">) {
  const { id } = await params;
  return (
    <>
      <header className="border-b">
        <div className="shell flex h-16 items-center justify-between gap-6">
          <Link href="/admin" prefetch={false} aria-label="FrilAssets admin" className="flex items-baseline gap-2">
            <Wordmark /> <span className="text-sm text-muted-foreground">Admin</span>
          </Link>
          <Link href="/" prefetch={false} className="text-sm underline-offset-4 hover:underline">
            View site
          </Link>
        </div>
      </header>
      <main className="shell pt-8 pb-20">
        <AdminApp id={id?.join("/") ?? ""} origin={await siteOrigin()} />
      </main>
    </>
  );
}
