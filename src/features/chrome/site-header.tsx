import Link from "next/link";
import { ArrowUpRight } from "@/ui/icons";

/** Mirrors signifly.com's header: wordmark left, nav on the 12-col grid, CTA right. */
export function SiteHeader() {
  return (
    <header className="container-site grid-site items-center pt-4 pb-2 t-regular md:pt-6">
      <Link href="/" className="col-span-6 flex items-baseline gap-2 md:col-span-4">
        <span className="t-large tracking-tight">Signifly</span>
        <span className="text-muted">Foosball</span>
      </Link>
      <nav className="col-span-6 flex items-center justify-end gap-6 md:col-span-8 md:gap-8" aria-label="Main">
        <Link href="/tournaments" className="hover-line max-sm:hidden">
          All tournaments
        </Link>
        <Link href="/t/new" className="hover-line inline-flex items-center gap-1.5">
          New tournament <ArrowUpRight />
        </Link>
      </nav>
    </header>
  );
}
