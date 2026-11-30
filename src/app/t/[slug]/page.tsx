import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { parsePlayerChoice, playerCookie } from "@/client/player-cookie";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentPage } from "@/features/tournament/tournament-page";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { sessionInfo } from "@/server/auth/session";
import { findSnapshot, loadSnapshot } from "@/server/load";

export async function generateMetadata({ params }: PageProps<"/t/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await findSnapshot(slug);
  return { title: snapshot?.tournament.name ?? "Tournament" };
}

export default function Page({ params }: PageProps<"/t/[slug]">) {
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
  const [snapshot, jar, session] = await Promise.all([loadSnapshot(slug), cookies(), sessionInfo(slug)]);
  return (
    <TournamentPage
      initialSnapshot={snapshot}
      mode="public"
      initialSession={session}
      initialPlayer={parsePlayerChoice(jar.get(playerCookie(slug))?.value)}
    />
  );
}
