import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { parsePlayerChoice, playerCookie } from "@/client/player-cookie";
import { drawsTeams, entrantCount, signUpCapacity, signUpState } from "@/domain";
import { SiteHeader } from "@/features/chrome/site-header";
import { TournamentPage } from "@/features/tournament/tournament-page";
import { TournamentSkeleton } from "@/features/tournament/tournament-skeleton";
import { sessionInfo } from "@/server/auth/session";
import { findSnapshot, loadSnapshot } from "@/server/load";

/**
 * The link that goes out in Slack. Same page as `/t/[slug]`: the sign-up
 * form while sign-ups are open (also mid-tournament, for latecomers), the
 * tournament otherwise. The metadata makes the link unfurl nicely.
 */
export async function generateMetadata({ params }: PageProps<"/t/[slug]/join">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await findSnapshot(slug);
  if (!snapshot) return { title: "Sign up" };
  const { tournament, teams, players } = snapshot;
  const title = `Sign up for ${tournament.name}`;
  // Whether there's still room depends on the clock: decide per request.
  await connection();
  const open = signUpState(tournament, entrantCount(snapshot), new Date()).open;
  const description = drawsTeams(tournament)
    ? `${players.length} ${players.length === 1 ? "player is" : "players are"} in${
        tournament.registration ? ` · ${signUpCapacity(tournament.registration)} spots` : ""
      }. Sign up on your own: teams of two are drawn at random.`
    : tournament.status === "registration"
      ? `${teams.length} ${teams.length === 1 ? "team is" : "teams are"} in${
          tournament.registration ? ` · ${tournament.registration.maxTeams} spots` : ""
        }. Grab a teammate and sign up. It takes a minute.`
      : open
        ? `${tournament.name} is underway, and there's still room. Sign up and your matches join the queue.`
        : `${tournament.name} is underway. Follow every match live.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary", title, description } };
}

export default function JoinPage({ params }: PageProps<"/t/[slug]/join">) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<TournamentSkeleton />}>
          <Join params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Join({ params }: Pick<PageProps<"/t/[slug]/join">, "params">) {
  const { slug } = await params;
  const [snapshot, jar, session] = await Promise.all([loadSnapshot(slug), cookies(), sessionInfo(slug)]);
  return (
    <TournamentPage
      initialSnapshot={snapshot}
      mode="public"
      intent="join"
      initialSession={session}
      initialPlayer={parsePlayerChoice(jar.get(playerCookie(slug))?.value)}
    />
  );
}
