import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

export function NotFoundView({ t }: { t: Messages }) {
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-semibold">{t.errors.notFound}</h1>
      <p className="mt-2 text-muted-foreground">{t.errors.notFoundHint}</p>
      <Button asChild className="mt-6">
        <Link href="/assets" prefetch={false}>
          {t.home.browse}
        </Link>
      </Button>
    </div>
  );
}
