import { en, type Messages } from "./en.ts";
import { ja } from "./ja.ts";
import { ko } from "./ko.ts";

export type { Messages };
type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]> };
export type PartialMessages = DeepPartial<Messages>;

export const LOCALES = { en: "English", ko: "한국어", ja: "日本語" } as const;
export type Locale = keyof typeof LOCALES;
export const DEFAULT_LOCALE: Locale = "en";
/** The language is a cookie, so page addresses, asset IDs and file names are the same in every language. */
export const LOCALE_COOKIE = "locale";

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && Object.hasOwn(LOCALES, value);

/** Fill the gaps of a translation with English. */
export function withFallback<T extends object>(base: T, translation: DeepPartial<T> | undefined): T {
  if (!translation) return base;
  const result = { ...base, ...translation } as Record<string, unknown>;
  for (const [key, value] of Object.entries(base)) {
    const translated = (translation as Record<string, unknown>)[key];
    result[key] = typeof value === "object" && value !== null ? withFallback(value, translated as object | undefined) : (translated || value);
  }
  return result as T;
}

const MESSAGES: Record<Locale, Messages> = { en, ko: withFallback(en, ko), ja: withFallback(en, ja) };
export const getMessages = (locale: Locale): Messages => MESSAGES[locale];

/** format("Page {page}", { page: 2 }) → "Page 2" */
export const format = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

export const formatCount = (locale: Locale, text: { one: string; other: string }, count: number) =>
  format(new Intl.PluralRules(locale).select(count) === "one" ? text.one : text.other, { count: count.toLocaleString(locale) });

/** A collection with its name and description in the current language. */
export const localizeCollection = <T extends { id: string; name: string }>(t: Messages, collection: T): T => ({
  ...collection,
  ...(Object.hasOwn(t.collectionText, collection.id) ? t.collectionText[collection.id] : {}),
});
