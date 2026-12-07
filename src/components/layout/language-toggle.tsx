"use client";

import * as React from "react";
import { Languages } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { Button } from "@/components/ui/button";

export function LanguageToggle() {
  const { t, toggleLocale } = useLocale();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleLocale}
      className="gap-2 font-medium"
      aria-label="Toggle interface language between Arabic and English"
    >
      <Languages className="h-4 w-4 text-primary" />
      <span>{t.meta.switchLanguageLabel}</span>
    </Button>
  );
}
