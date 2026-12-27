import { expect, it } from "vitest";
import { catalogHref, catalogSearch, clearedQuery, isFiltered, pageNumbers, parseCatalogQuery } from "../../src/features/catalog/query";
import { en } from "../../src/lib/i18n/en";
import { format, formatCount, getMessages, isLocale, withFallback } from "../../src/lib/i18n";

it("restores search and filter state from the address", () => {
  const query = parseCatalogQuery({ page: "2", q: " white rose ", type: "image", sort: "name", unknown: "x", tag: ["a", "b"] });
  expect(query).toEqual({ q: "white rose", type: "image", tag: "a", sort: "name", page: "2" });
  const href = catalogHref(query, { page: "2" });
  expect(href).toBe("/assets?q=white+rose&type=image&tag=a&sort=name&page=2");
  expect(parseCatalogQuery(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual(query);
  // Equal searches share one cache entry, whatever the order in the address.
  expect(catalogSearch(parseCatalogQuery({ type: "image", q: "a" }))).toBe(catalogSearch(parseCatalogQuery({ q: "a", type: "image" })));
});

it("ignores invalid values and resets what no longer applies", () => {
  for (const page of ["0", "1", "-1", "abc", "99999", ""]) expect(parseCatalogQuery({ page })).toEqual({});
  expect(parseCatalogQuery({ sort: "size" })).toEqual({});
  const query = { q: "rose", type: "image", category: "botanical", page: "3" };
  expect(catalogHref(query, { q: "lily" })).toBe("/assets?q=lily&type=image&category=botanical");
  expect(catalogHref(query, { type: "icon" })).toBe("/assets?q=rose&type=icon");
  expect(catalogHref(query, { page: "1" })).toBe("/assets?q=rose&type=image&category=botanical");
  expect(catalogHref({ q: "rose" }, { q: "" })).toBe("/assets");
  expect([isFiltered({ sort: "name", page: "2" }), isFiltered({ tag: "rose" })]).toEqual([false, true]);
});

it("falls back to English for missing translations", () => {
  const merged = withFallback(en, { nav: { browse: "둘러보기", about: "" } });
  expect(merged.nav).toEqual({ ...en.nav, browse: "둘러보기" });
  expect(merged.home).toEqual(en.home);
  expect([isLocale("ko"), isLocale("toString"), isLocale(undefined)]).toEqual([true, false, false]);
});

it("keeps placeholders in every translation", () => {
  const placeholders = (value: unknown, path = ""): string[] =>
    typeof value === "string"
      ? (value.match(/\{\w+\}/g) ?? []).map((name) => `${path} ${name}`).sort()
      : Object.entries(value as object).flatMap(([key, entry]) => placeholders(entry, `${path}.${key}`));
  for (const locale of ["ko", "ja"] as const) expect(placeholders(getMessages(locale))).toEqual(placeholders(en));
});

it("formats counts and texts", () => {
  expect([0, 1, 2].map((count) => formatCount("en", en.catalog.count, count))).toEqual(["0 assets", "1 asset", "2 assets"]);
  expect(format("Page {page} of {pages}", { page: 1 })).toBe("Page 1 of {pages}");
});

it("keeps the page size in the address and returns to the first page when it changes", () => {
  expect(parseCatalogQuery({ pageSize: "48", page: "2" })).toEqual({ pageSize: "48", page: "2" });
  for (const pageSize of ["12", "13", "5000", "-1", "abc"]) expect(parseCatalogQuery({ pageSize })).toEqual({});
  expect(catalogHref({ type: "icon", page: "3" }, { pageSize: "24" })).toBe("/assets?type=icon&pageSize=24");
  expect(catalogHref({ pageSize: "24" }, { page: "2" })).toBe("/assets?pageSize=24&page=2");
});

it("links the first, last and nearby pages", () => {
  expect(pageNumbers(1, 1)).toEqual([1]);
  expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
  expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
  expect(pageNumbers(9, 9)).toEqual([1, null, 8, 9]);
  expect(pageNumbers(20, 2)).toEqual([1, 2]);
});

it("keeps the type, order and page size when the filters are cleared", () => {
  const query = { q: "a", type: "icon", category: "b", collection: "c", tag: "d", sort: "name", pageSize: "24", page: "2" };
  expect(catalogHref(clearedQuery(query))).toBe("/assets?type=icon&sort=name&pageSize=24");
});
