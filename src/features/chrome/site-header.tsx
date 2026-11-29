import Link from "next/link";
import { ArrowUpRight } from "@/ui/icons";
import { ThemeToggle } from "./theme-toggle";

/** Mirrors signifly.com's header: wordmark left, nav on the 12-col grid, CTA right. */
export function SiteHeader() {
  return (
    <header className="container-site flex items-center justify-between gap-3 pt-4 pb-2 t-regular md:pt-6">
      <Link href="/" className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap sm:gap-2">
        <span className="t-large tracking-tight">Signifly</span>
        <span className="text-muted">Foosball</span>
      </Link>
      <nav
        className="flex items-center justify-end gap-3 whitespace-nowrap sm:gap-6 md:gap-8"
        aria-label="Main"
      >
        <Link href="/tournaments" className="hover-line max-sm:hidden">
          All tournaments
        </Link>
        <Link href="/t/new" className="hover-line inline-flex items-center gap-1.5">
          New tournament <ArrowUpRight />
        </Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}
