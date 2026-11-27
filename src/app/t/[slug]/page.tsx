import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { parsePlayerChoice, playerCookie } from "@/client/player-cookie";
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
    </>
  );
}

async function Tournament({ params }: Pick<PageProps<"/t/[slug]">, "params">) {
  const { slug } = await params;
  const [snapshot, jar] = await Promise.all([loadSnapshot(slug), cookies()]);
  return (
    <TournamentApp
      initialSnapshot={snapshot}
      mode="public"
      initialPlayer={parsePlayerChoice(jar.get(playerCookie(slug))?.value)}
    />
  );
}
