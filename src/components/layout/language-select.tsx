"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { LOCALES, LOCALE_COOKIE } from "@/lib/i18n";
import { useMessages } from "@/lib/i18n/client";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

export function LanguageSelect() {
  const { t, locale } = useMessages();
  const router = useRouter();
  return (
    <NativeSelect
      aria-label={t.site.language}
      value={locale}
      onChange={(event) => {
        document.cookie = `${LOCALE_COOKIE}=${event.target.value}; path=/; max-age=${YEAR_SECONDS}; SameSite=Lax`;
        router.refresh();
      }}
    >
      {Object.entries(LOCALES).map(([value, name]) => (
        <option key={value} value={value} lang={value}>
          {name}
        </option>
      ))}
    </NativeSelect>
  );
}
