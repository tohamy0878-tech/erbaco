import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Locale } from "@/types/erp";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Resolves the localized label (`name_ar` vs `name_en`) with automatic fallback.
 */
export function getLocalizedName(
  item: { name_en: string; name_ar: string },
  locale: Locale
): string {
  if (locale === "ar") {
    return item.name_ar?.trim() || item.name_en;
  }
  return item.name_en?.trim() || item.name_ar;
}

/**
 * Formats an account name showing BOTH Arabic and English together cleanly.
 */
export function formatBilingualAccountName(
  item: { name_ar?: string | null; name_en?: string | null },
  locale: Locale = "ar"
): string {
  const ar = item.name_ar?.trim() || "";
  const en = item.name_en?.trim() || "";
  if (ar && en && ar !== en) {
    return locale === "ar" ? `${ar} — ${en}` : `${en} — ${ar}`;
  }
  return ar || en;
}

/**
 * Formats a GL account option/label with code + both Arabic & English names.
 */
export function formatBilingualAccountOption(
  item: {
    account_code: string;
    name_ar?: string | null;
    name_en?: string | null;
  },
  locale: Locale = "ar"
): string {
  return `${item.account_code} — ${formatBilingualAccountName(item, locale)}`;
}
