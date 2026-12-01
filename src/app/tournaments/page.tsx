import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import type { TournamentSummary } from "@/domain";
import { SiteHeader } from "@/features/chrome/site-header";
import { FinishedTournamentRow, TournamentRow } from "@/features/tournaments/tournament-row";
import { container } from "@/server/container";
import { ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Plus } from "@/ui/icons";

export const metadata: Metadata = { title: "Tournaments" };

export default function TournamentsPage() {
  return (
    <>
      <SiteHeader />
      <main className="container-site pb-24">
        <div className="flex flex-wrap items-center justify-between gap-6 pt-8 pb-10 md:pt-16 md:pb-16">
          <h1 className="kicker">All tournaments</h1>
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
  const live = summaries.filter((s) => s.status === "active");
  const signUps = summaries.filter((s) => s.status === "registration");
  const finished = summaries.filter((s) => s.status === "finished");
  return (
    <div className="flex flex-col gap-16 md:gap-28">
      <ListSection title="Live now" summaries={live} dot="bg-dot-green" />
      <ListSection title="Open for sign-ups" summaries={signUps} dot="bg-dot-yellow" offset={live.length} />
      {finished.length > 0 ? (
        <section aria-labelledby="list-finished">
          <SectionHeading id="list-finished" title="Finished" count={finished.length} muted />
          <ul>
            {finished.map((summary, i) => (
              <FinishedTournamentRow key={summary.slug} summary={summary} index={live.length + signUps.length + i} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ListSection({
  title,
  summaries,
  dot,
  offset = 0,
}: {
  title: string;
  summaries: TournamentSummary[];
  dot: string;
  offset?: number;
}) {
  if (summaries.length === 0) return null;
  const id = `list-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id} title={title} count={summaries.length} dot={dot} />
      <ul>
        {summaries.map((summary, i) => (
          <TournamentRow key={summary.slug} summary={summary} index={offset + i} showStatus={false} />
        ))}
      </ul>
    </section>
  );
}

/** Section title — the largest type on the page, one clear step above the tournament names. */
function SectionHeading({
  id,
  title,
  count,
  dot,
  muted = false,
}: {
  id: string;
  title: string;
  count: number;
  dot?: string;
  muted?: boolean;
}) {
  return (
    <h2 id={id} className={cn("mb-4 flex items-baseline gap-3 t-h3 md:mb-6 md:t-h4", muted && "text-muted")}>
      {dot ? (
        <span
          className={cn("size-2.5 shrink-0 -translate-y-1 rounded-full md:size-3.5 md:-translate-y-2", dot)}
          aria-hidden="true"
        />
      ) : null}
      {title}
      <span className="t-large text-muted tabular-nums md:t-xl">{count}</span>
    </h2>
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
