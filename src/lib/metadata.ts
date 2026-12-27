import "server-only";
import type { Metadata } from "next";
import { siteOrigin } from "./data";

export const SITE_NAME = "FrilAssets";

interface Page {
  title: string;
  description: string;
  /** Address of the page. Leave it out to keep the page out of search engines. */
  path?: string;
  image?: string;
}

/** One set of search and sharing details for every page. Pages without a path are not indexed. */
export async function pageMetadata({ title, description, path, image }: Page): Promise<Metadata> {
  const fullTitle = title === SITE_NAME ? title : `${title} · ${SITE_NAME}`;
  if (path === undefined) return { title: fullTitle, description, robots: { index: false } };
  const metadataBase = new URL(await siteOrigin());
  return {
    metadataBase,
    title: fullTitle,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, title: fullTitle, description, url: path, ...(image ? { images: [image] } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary" },
  };
}
