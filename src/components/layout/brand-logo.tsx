import * as React from "react";
import Image from "next/image";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";

interface BrandLogoMarkProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  darkSurface?: boolean;
  priority?: boolean;
}

const SIZE_MAP = {
  xs: { outer: "h-8 w-8", innerPadding: "p-1", imgPx: 22, showOuterOrbit: false },
  sm: { outer: "h-10 w-10", innerPadding: "p-1.5", imgPx: 28, showOuterOrbit: false },
  md: { outer: "h-12 w-12", innerPadding: "p-1.5", imgPx: 34, showOuterOrbit: false },
  lg: { outer: "h-[74px] w-[74px]", innerPadding: "p-2.5", imgPx: 50, showOuterOrbit: true },
  xl: { outer: "h-28 w-28", innerPadding: "p-4", imgPx: 76, showOuterOrbit: true },
} as const;

/**
 * Official Pyramakerz® Circular Animated Orbital Emblem.
 * Wraps the real Pyramakerz® geometric mark inside a glowing circular medallion
 * with rotating precision orbital rings and smooth hover elevation.
 */
export function BrandLogoMark({
  className,
  size = "sm",
  darkSurface = false,
  priority = false,
}: BrandLogoMarkProps) {
  const cfg = SIZE_MAP[size];

  return (
    <div
      className={cn(
        "group/logo relative inline-flex shrink-0 items-center justify-center rounded-full select-none",
        cfg.outer,
        className
      )}
    >
      {/* Ambient pulsing orange halo */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -inset-1 rounded-full blur-md erp-pulse-halo",
          darkSurface
            ? "bg-gradient-to-tr from-orange-600/45 via-amber-400/25 to-orange-500/40"
            : "bg-gradient-to-tr from-orange-500/25 via-amber-400/15 to-orange-600/20"
        )}
      />

      {/* Secondary counter-rotating outer dashed orbit ring for Hero / Login showcase */}
      {cfg.showOuterOrbit && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -inset-2.5 rounded-full border border-dashed erp-spin-reverse",
            darkSurface ? "border-orange-400/35" : "border-orange-400/40"
          )}
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.9)]" />
        </span>
      )}

      {/* Rotating conic gradient precision ring */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full p-[2px] erp-spin-slow"
        style={{
          background:
            "conic-gradient(from 0deg, #ea580c 0%, #fb923c 25%, rgba(251,146,60,0.12) 55%, #f97316 80%, #ea580c 100%)",
        }}
      >
        <span
          className={cn(
            "block h-full w-full rounded-full",
            darkSurface ? "bg-slate-950" : "bg-white"
          )}
        />
      </span>

      {/* Crisp circular inner medallion holding the real Pyramakerz® icon */}
      <div
        className={cn(
          "relative z-10 flex h-[calc(100%-5px)] w-[calc(100%-5px)] items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-orange-100 transition-transform duration-300 group-hover/logo:scale-105",
          cfg.innerPadding
        )}
      >
        <Image
          src={BRAND.logoIcon}
          alt={BRAND.nameEn}
          width={cfg.imgPx}
          height={cfg.imgPx}
          priority={priority}
          className="h-full w-full object-contain"
        />
      </div>
    </div>
  );
}

interface BrandWordmarkProps {
  className?: string;
  height?: number;
  width?: number;
  pill?: boolean;
  priority?: boolean;
}

/**
 * Official Pyramakerz® Full Horizontal Wordmark Logo.
 */
export function BrandWordmark({
  className,
  height = 30,
  width = 148,
  pill = false,
  priority = false,
}: BrandWordmarkProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center justify-center shrink-0 select-none",
        pill &&
          "rounded-full bg-white/95 px-4 py-1.5 shadow-md ring-1 ring-white/25 backdrop-blur-sm",
        className
      )}
    >
      <Image
        src={BRAND.logoWordmark}
        alt={BRAND.shortWordmark}
        width={width}
        height={height}
        priority={priority}
        className="w-auto object-contain"
        style={{ height }}
      />
    </div>
  );
}
