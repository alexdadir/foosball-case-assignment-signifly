import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { TournamentSummary } from "@/domain";
import { SiteFooter } from "@/features/chrome/site-footer";
import { SiteHeader } from "@/features/chrome/site-header";
import { container } from "@/server/container";
import { ButtonLink } from "@/ui/button";
import { ArrowUpRight } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="container-site grid-site pt-16 pb-20 md:pt-28 md:pb-32">
          <p className="kicker col-span-12 mb-4 md:col-span-3 md:mb-0 md:pt-3">Office foosball league</p>
          <div className="col-span-12 md:col-span-9">
            <h1 className="t-h1 max-w-[14ch]">Settle it on the table.</h1>
            <p className="t-large mt-8 max-w-[34ch] text-muted">
              Live scores for every match, pushed to every screen. No lost score sheets, no disputed
              results — every change is on the record.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href="/t/new" size="lg">
                Start a tournament
              </ButtonLink>
              <ButtonLink href="/t/autumn-cup-2026" size="lg" variant="outline">
                See a live one
              </ButtonLink>
            </div>
          </div>
        </section>

        <section className="container-site" aria-labelledby="tournaments-heading">
          <div className="grid-site mb-6">
            <h2 id="tournaments-heading" className="kicker col-span-12">
              Tournaments
            </h2>
          </div>
          <Suspense fallback={<ListSkeleton />}>
            <TournamentList />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

async function TournamentList() {
  await connection();
  const summaries = await container().service.listSummaries();
  if (summaries.length === 0) {
    return (
      <div className="hairline py-16 text-center">
        <p className="t-xl">No tournaments yet.</p>
        <p className="mt-2 text-muted">Create the first one and invite the office.</p>
      </div>
    );
  }
  return (
    <ul>
      {summaries.map((summary, i) => (
        <TournamentRow key={summary.slug} summary={summary} index={i} />
      ))}
    </ul>
  );
}

function TournamentRow({ summary, index }: { summary: TournamentSummary; index: number }) {
  const live = summary.status === "active";
  const pct = summary.total ? Math.round((summary.played / summary.total) * 100) : 0;
  return (
    <li className="hairline" style={{ ["--i" as string]: index }}>
      <Link
        href={`/t/${summary.slug}`}
        className="group grid-site items-center py-6 transition-opacity md:py-8"
      >
        <div className="col-span-12 flex items-center gap-3 t-small md:col-span-2">
          {live ? (
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-dot-green" /> Live
            </span>
          ) : (
            <span className="text-muted">Finished</span>
          )}
        </div>
        <h3 className="col-span-12 t-h3 md:col-span-5">
          <span className="hover-line">{summary.name}</span>
        </h3>
        <div className="col-span-6 mt-3 md:col-span-2 md:mt-0">
          <p className="t-small text-muted">
            {summary.played}/{summary.total} played · {summary.teamCount} teams
          </p>
          <div className="mt-2 h-px w-full bg-line/15" aria-hidden="true">
            <div className="h-px bg-fg" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="col-span-5 mt-3 flex items-center gap-3 md:col-span-2 md:mt-0">
          {summary.leader ? (
            <>
              <Monogram team={summary.leader} size="sm" />
              <span className="min-w-0">
                <span className="block t-small text-muted">{live ? "In the lead" : "Champions"}</span>
                <span className="block truncate t-regular">{summary.leader.name}</span>
              </span>
            </>
          ) : (
            <span className="t-small text-muted">No results yet</span>
          )}
        </div>
        <div className="col-span-1 mt-3 flex justify-end md:mt-0">
          <ArrowUpRight
            size={22}
            className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </div>
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <ul aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="hairline hairline-soft py-8">
          <div className="h-8 w-1/3 animate-pulse rounded-xs bg-surface" />
        </li>
      ))}
    </ul>
  );
}
