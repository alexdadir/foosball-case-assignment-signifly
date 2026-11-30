import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentPage } from "@/features/tournament/tournament-page";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { sessionInfo } from "@/server/auth/session";
import { loadSnapshot } from "@/server/load";
import { DEMO_SLUGS } from "@/server/seed";

export const metadata: Metadata = {
  title: "Scorekeeper",
  robots: { index: false, follow: false },
};

export default function AdminPage({ params }: PageProps<"/t/[slug]/admin">) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<TournamentSkeleton />}>
          <Admin params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Admin({ params }: Pick<PageProps<"/t/[slug]/admin">, "params">) {
  const { slug } = await params;
  const [snapshot, session] = await Promise.all([loadSnapshot(slug), sessionInfo(slug)]);
  return (
    <TournamentPage
      initialSnapshot={snapshot}
      mode="admin"
      initialSession={session}
      showDemoHint={DEMO_SLUGS.includes(slug)}
    />
  );
}
