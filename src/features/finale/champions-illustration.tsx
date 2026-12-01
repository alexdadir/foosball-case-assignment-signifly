import Image from "next/image";
import { cn } from "@/ui/cn";
import championsTrophy from "./assets/champions-trophy.webp";

/**
 * Two characters lifting the trophy, drawn for a dark stage (white arms and
 * legs). Decorative: who won is always in the text next to it.
 */
export function ChampionsIllustration({ sizes, className }: { sizes: string; className?: string }) {
  return (
    <Image
      src={championsTrophy}
      alt=""
      aria-hidden="true"
      loading="eager"
      sizes={sizes}
      draggable={false}
      className={cn("w-auto select-none", className)}
    />
  );
}
