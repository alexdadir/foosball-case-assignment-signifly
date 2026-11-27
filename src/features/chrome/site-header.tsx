import Link from "next/link";
import { ArrowUpRight } from "@/ui/icons";

/** Mirrors signifly.com's header: wordmark left, nav on the 12-col grid, CTA right. */
export function SiteHeader() {
  return (
    <header className="container-site grid-site items-center pt-4 pb-4 t-regular md:pt-6">
      <Link href="/" className="col-span-6 flex items-baseline gap-2 md:col-span-4">
        <span className="t-large tracking-tight">Signifly</span>
        <span className="text-muted">Foosball</span>
      </Link>
      <nav className="col-span-4 hidden gap-8 md:col-start-5 md:flex" aria-label="Main">
        <Link href="/" className="hover-line">
          Tournaments
        </Link>
        <Link href="/t/autumn-cup-2026/screen" className="hover-line">
          Screen demo
        </Link>
      </nav>
      <div className="col-span-6 flex justify-end md:col-span-4">
        <Link href="/t/new" className="hover-line inline-flex items-center gap-1.5">
          New tournament <ArrowUpRight />
        </Link>
      </div>
    </header>
  );
}
