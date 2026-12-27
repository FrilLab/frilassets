import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
}

/** "ai-assisted" → "AI assisted" */
export function label(term: string): string {
  const text = term.replaceAll("-", " ").replace(/^ai\b/, "AI");
  return text[0].toUpperCase() + text.slice(1);
}

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en", { dateStyle: "medium" });
