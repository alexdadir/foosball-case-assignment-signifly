"use client";

import { ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { ArrowLeft } from "@/ui/icons";

/**
 * Leaves TV mode for the tournament page. It fades out with the idle cursor so
 * a wall-mounted screen stays clean, and comes back on mouse move or keyboard focus.
 */
export function ScreenBackLink({ slug, idle }: { slug: string; idle: boolean }) {
  return (
    <ButtonLink
      href={`/t/${slug}`}
      variant="outline"
      size="sm"
      className={cn("transition-opacity", idle && "opacity-0 focus-visible:opacity-100")}
    >
      <ArrowLeft /> Back
    </ButtonLink>
  );
}
