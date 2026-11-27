import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/features/chrome/site-footer";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentApp } from "@/features/tournament/tournament-app";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { findSnapshot, loadSnapshot } from "@/server/load";

export async function generateMetadata({ params }: PageProps<"/t/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await findSnapshot(slug);
  return { title: snapshot?.tournament.name ?? "Tournament" };
}

export default function TournamentPage({ params }: PageProps<"/t/[slug]">) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<TournamentSkeleton />}>
          <Tournament params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

async function Tournament({ params }: Pick<PageProps<"/t/[slug]">, "params">) {
  const { slug } = await params;
  const snapshot = await loadSnapshot(slug);
  return <TournamentApp initialSnapshot={snapshot} mode="public" />;
}
