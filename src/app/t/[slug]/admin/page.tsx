import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/features/chrome/site-footer";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentApp } from "@/features/tournament/tournament-app";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { isAdmin } from "@/server/auth/admin-session";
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
      <SiteFooter />
    </>
  );
}

async function Admin({ params }: Pick<PageProps<"/t/[slug]/admin">, "params">) {
  const { slug } = await params;
  const [snapshot, admin] = await Promise.all([loadSnapshot(slug), isAdmin(slug)]);
  return (
    <TournamentApp
      initialSnapshot={snapshot}
      mode="admin"
      initialIsAdmin={admin}
      showDemoHint={DEMO_SLUGS.includes(slug)}
    />
  );
}
