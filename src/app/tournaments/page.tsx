import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentRow } from "@/features/tournaments/tournament-row";
import { container } from "@/server/container";
import { ButtonLink } from "@/ui/button";
import { Plus } from "@/ui/icons";

export const metadata: Metadata = { title: "Tournaments" };

export default function TournamentsPage() {
  return (
    <>
      <SiteHeader />
      <main className="container-site pb-24">
        <div className="flex flex-wrap items-end justify-between gap-6 pt-8 pb-10 md:pt-16 md:pb-14">
          <div>
            <p className="kicker mb-3">All tournaments</p>
            <h1 className="t-h3">Sign-ups, live and finished</h1>
          </div>
          <ButtonLink href="/t/new">
            <Plus /> New tournament
          </ButtonLink>
        </div>
        <Suspense fallback={<ListSkeleton />}>
          <TournamentList />
        </Suspense>
      </main>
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
