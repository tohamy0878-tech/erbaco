"use client";

import * as React from "react";
import { dictionaries, type ErpDictionary } from "@/lib/i18n/dictionaries";
import type { Direction, Locale } from "@/types/erp";

interface LocaleContextValue {
  locale: Locale;
  dir: Direction;
  t: ErpDictionary;
  setLocale: (nextLocale: Locale) => void;
  toggleLocale: () => void;
}

const LocaleContext = React.createContext<LocaleContextValue | undefined>(
  undefined
);

export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

export function LocaleProvider({
  initialLocale = "ar",
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = React.useState<Locale>(initialLocale);

  const dir: Direction = locale === "ar" ? "rtl" : "ltr";
  const t = dictionaries[locale];

  const setLocale = React.useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    if (typeof document !== "undefined") {
      const nextDir: Direction = nextLocale === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = nextLocale;
      document.documentElement.dir = nextDir;
      document.cookie = `${LOCALE_COOKIE_NAME}=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }, []);

  const toggleLocale = React.useCallback(() => {
    setLocale(locale === "ar" ? "en" : "ar");
  }, [locale, setLocale]);

  React.useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const value = React.useMemo(
    () => ({
      locale,
      dir,
      t,
      setLocale,
      toggleLocale,
    }),
    [locale, dir, t, setLocale, toggleLocale]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const context = React.useContext(LocaleContext);
  if (!context) {
    throw new Error("useLocale must be used within a LocaleProvider");
  }
  return context;
}
