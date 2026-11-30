import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { LAST_TOURNAMENT_COOKIE, parsePlayerChoice, playerCookie } from "@/client/player-cookie";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentPage } from "@/features/tournament/tournament-page";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { sessionInfo } from "@/server/auth/session";
import { container } from "@/server/container";
import { loadSnapshot } from "@/server/load";
import { ButtonLink } from "@/ui/button";

/**
 * The homepage *is* the dashboard: it opens the tournament you looked at
 * last (or the most active one), so reporting a score, finding your next
 * match and checking the standings are all on the first screen. Other
 * tournaments are one tap away in the switcher.
 */
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<TournamentSkeleton />}>
          <Home />
        </Suspense>
      </main>
    </>
  );
}

async function Home() {
  await connection();
  const [summaries, jar] = await Promise.all([container().service.listSummaries(), cookies()]);
  if (summaries.length === 0) return <NoTournaments />;

  // Summaries come live-first, most recently played first.
  const last = jar.get(LAST_TOURNAMENT_COOKIE)?.value;
  const slug = summaries.find((s) => s.slug === last)?.slug ?? summaries[0].slug;
  const [snapshot, session] = await Promise.all([loadSnapshot(slug), sessionInfo(slug)]);
  return (
    <TournamentPage
      initialSnapshot={snapshot}
      mode="public"
      initialSession={session}
      initialPlayer={parsePlayerChoice(jar.get(playerCookie(slug))?.value)}
    />
  );
}

function NoTournaments() {
  return (
    <section className="container-site grid-site py-16 md:py-28">
      <p className="kicker col-span-12 mb-4 md:col-span-3 md:mb-0 md:pt-3">Office foosball league</p>
      <div className="col-span-12 md:col-span-9">
        <h1 className="t-h2 max-w-[16ch]">No tournament running yet.</h1>
        <p className="mt-6 max-w-[40ch] t-large text-muted">
          Open sign-ups and share the link, or add the teams yourself. Then everyone reports their own scores from
          their phone.
        </p>
        <ButtonLink href="/t/new" size="lg" className="mt-10">
          Start a tournament
        </ButtonLink>
      </div>
    </section>
  );
}
