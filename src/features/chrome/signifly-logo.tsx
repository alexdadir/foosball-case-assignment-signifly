import Image from "next/image";
import { cn } from "@/ui/cn";
import logoBlack from "./assets/signifly-logo-black.png";
import logoWhite from "./assets/signifly-logo-white.png";

/**
 * Signifly wordmark PNGs. In `auto` mode both variants are mounted and toggled
 * via Tailwind's `dark:` variant (bound to `[data-theme="dark"]`), so initial
 * paint matches the pre-paint theme script with zero flash. Pass `color="white"`
 * on surfaces that are always dark (TV screen mode) to render only the white PNG.
 */
export function SigniflyLogo({
  color = "auto",
  className,
}: {
  color?: "auto" | "black" | "white";
  className?: string;
}) {
  if (color === "white") {
    return (
      <Image
        src={logoWhite}
        alt="Signifly"
        unoptimized
        loading="eager"
        fetchPriority="high"
        draggable={false}
        data-logo-variant="white"
        className={cn("w-auto select-none", className)}
      />
    );
  }

  if (color === "black") {
    return (
      <Image
        src={logoBlack}
        alt="Signifly"
        unoptimized
        loading="eager"
        fetchPriority="high"
        draggable={false}
        data-logo-variant="black"
        className={cn("w-auto select-none", className)}
      />
    );
  }

  return (
    <>
      {/* Per Next.js Image docs, keep default lazy loading on theme-paired images so only the active variant fetches on initial load. */}
      <Image
        src={logoBlack}
        alt="Signifly"
        unoptimized
        fetchPriority="high"
        draggable={false}
        data-logo-variant="black"
        className={cn("w-auto select-none dark:hidden", className)}
      />
      <Image
        src={logoWhite}
        alt="Signifly"
        unoptimized
        fetchPriority="high"
        draggable={false}
        data-logo-variant="white"
        className={cn("hidden w-auto select-none dark:block", className)}
      />
    </>
  );
}

/**
 * Signifly wordmark paired with the muted "Foosball" label. The small upward
 * optical offset compensates for the high dot above the second "i" and the g/y
 * descenders so the wordmark's baseline aligns flush with "Foosball" and the
 * adjacent header navigation links.
 */
export function SigniflyBrand({
  variant = "header",
  className,
}: {
  variant?: "header" | "screen";
  className?: string;
}) {
  if (variant === "screen") {
    return (
      <span className={cn("flex shrink-0 items-center gap-2 whitespace-nowrap", className)}>
        <SigniflyLogo color="white" className="h-[1.45rem] -translate-y-[0.14rem]" />
        <span className="kicker">Foosball</span>
      </span>
    );
  }

  return (
    <span className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2", className)}>
      <SigniflyLogo color="auto" className="h-[1.625rem] -translate-y-[0.17rem] sm:h-[1.75rem] sm:-translate-y-[0.2rem]" />
      <span className="text-muted">Foosball</span>
    </span>
  );
}
