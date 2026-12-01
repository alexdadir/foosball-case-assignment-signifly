"use client";

import { useState } from "react";
import { cn } from "@/ui/cn";
import { ChevronDown } from "@/ui/icons";
import { TournamentSwitcher } from "./tournament-switcher";

/**
 * The tournament's name as the page heading, and the way to every other
 * tournament: tapping it opens the switcher. Every phase's page uses this,
 * so there's always a way out, including on phones, where the site header
 * hides "All tournaments".
 *
 * - `header`: one truncated line, for the dashboard and scorekeeper consoles.
 * - `hero`: the large, wrapping title of the sign-up pages; the chevron
 *   follows the last word.
 */
export function TournamentTitle({
  name,
  slug,
  variant = "header",
  className,
}: {
  name: string;
  slug: string;
  variant?: "header" | "hero";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const chevron = "shrink-0 text-muted transition-transform duration-300 group-hover:translate-y-0.5 group-hover:text-fg";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "group -ml-1 rounded-xs px-1 text-left",
          variant === "header" && "flex min-w-0 items-center gap-2",
          variant === "hero" && "block max-w-full",
          className,
        )}
        aria-label={`${name} — switch tournament`}
      >
        {variant === "header" ? (
          <>
            <h1 className="min-w-0 truncate t-h3">{name}</h1>
            <ChevronDown size={28} className={chevron} />
          </>
        ) : (
          <h1 className="max-w-[18ch] t-h2 text-balance">
            {name}
            <ChevronDown size="0.6em" className={cn(chevron, "ml-[0.15em] inline-block align-middle")} />
          </h1>
        )}
      </button>
      <TournamentSwitcher open={open} currentSlug={slug} onClose={() => setOpen(false)} />
    </>
  );
}
