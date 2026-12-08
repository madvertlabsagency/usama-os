import * as React from "react";
import { cn } from "@/lib/utils";

export type BrandLike = {
  name: string;
  shortName?: string | null;
  accentColor: string;
  secondaryColor?: string | null;
  logoAssetId?: string | null;
};

/** CSS variables that drive the per-business gradient utilities (.bg-biz, .ring-biz…). */
export function bizStyle(b: Pick<BrandLike, "accentColor" | "secondaryColor">): React.CSSProperties {
  return { ["--b1" as string]: b.accentColor, ["--b2" as string]: b.secondaryColor || shade(b.accentColor) } as React.CSSProperties;
}

function shade(hex: string) {
  return `color-mix(in oklab, ${hex} 55%, black)`;
}

export function initials(b: Pick<BrandLike, "name" | "shortName">) {
  const src = (b.shortName && b.shortName.length <= 4 ? b.shortName : b.name).replace(/[^\p{L}\p{N} ]/gu, " ").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const SIZES = {
  xs: "h-5 w-5 text-[8px] rounded-md",
  sm: "h-7 w-7 text-[10px] rounded-lg",
  md: "h-10 w-10 text-xs rounded-xl",
  lg: "h-14 w-14 text-sm rounded-2xl",
  xl: "h-20 w-20 text-lg rounded-[22px]",
} as const;

/** Business logo mark; falls back to a glossy gradient monogram in the brand's colours. */
export function BusinessLogo({ business, size = "md", className, glow = false }: { business: BrandLike; size?: keyof typeof SIZES; className?: string; glow?: boolean }) {
  const base = cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden", SIZES[size], glow && "ring-biz", className);
  if (business.logoAssetId) {
    return (
      <span className={cn(base, "bg-card-solid")} style={bizStyle(business)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/media/${business.logoAssetId}`} alt={`${business.name} logo`} className="h-full w-full object-cover" loading="lazy" decoding="async" />
      </span>
    );
  }
  return (
    <span className={cn(base, "bg-biz sheen font-semibold tracking-wide text-white")} style={bizStyle(business)} aria-label={`${business.name}`} role="img">
      <span className="relative drop-shadow-[0_1px_1px_rgb(0_0_0/0.35)]">{initials(business)}</span>
    </span>
  );
}
