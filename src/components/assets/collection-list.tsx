import Link from "next/link";
import { formatCount, localizeCollection, type Locale, type Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CollectionSummary } from "@/types/assets";
import { previewFit } from "./asset-card";

interface Props {
  collections: CollectionSummary[];
  t: Messages;
  locale: Locale;
  headingLevel: "h2" | "h3";
}

export const CollectionList = ({ collections, t, locale, headingLevel: Heading }: Props) => (
  <ul className="divide-y border-y">
    {collections.map((entry) => localizeCollection(t, entry)).map((collection) => (
      <li key={collection.id}>
        <Link href={`/collections/${collection.id}`} prefetch={false} className="group flex flex-wrap items-center gap-x-8 gap-y-4 py-5">
          <div className="min-w-0 flex-1 basis-72">
            <Heading className="font-medium underline-offset-4 group-hover:underline">{collection.name}</Heading>
            <p className="mt-1 text-sm text-muted-foreground">{collection.description}</p>
            <p className="mt-1 text-sm text-muted-foreground">{formatCount(locale, t.catalog.count, collection.count)}</p>
          </div>
          <div className="flex gap-2">
            {collection.assets.map((asset) => (
              <span key={asset.id} className="size-16 overflow-hidden rounded-md border bg-muted sm:size-20">
                <img src={asset.previewUrl} alt="" loading="lazy" decoding="async" className={cn("size-full", previewFit(asset))} />
              </span>
            ))}
          </div>
        </Link>
      </li>
    ))}
  </ul>
);
