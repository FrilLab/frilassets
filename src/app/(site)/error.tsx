"use client";

import { Button } from "@/components/ui/button";
import { useMessages } from "@/lib/i18n/client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useMessages();
  return (
    <div role="alert" className="py-20 text-center">
      <h1 className="text-2xl font-semibold">{t.errors.failed}</h1>
      <p className="mt-2 text-muted-foreground">{t.errors.failedHint}</p>
      <Button className="mt-6" onClick={reset}>
        {t.errors.retry}
      </Button>
    </div>
  );
}
