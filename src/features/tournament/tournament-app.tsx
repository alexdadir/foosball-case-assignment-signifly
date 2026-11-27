"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdminSession, useResultMutations, useStatusMutation } from "@/client/hooks/use-admin";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import type { Match, Team, TournamentSnapshot } from "@/domain";
import { Button, ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Lock, Pencil, Screen } from "@/ui/icons";
import { LiveDot, type ConnectionStatus } from "@/ui/live-dot";
import { Tabs } from "@/ui/tabs";
import { StatusSheet } from "../admin/status-sheet";
import { UnlockForm } from "../admin/unlock-form";
import { ActivityLog } from "../history/activity-log";
import { Leaderboard } from "../leaderboard/leaderboard";
import { MatchDetailSheet } from "../matches/match-detail-sheet";
import { MatchList } from "../matches/match-list";
import { ResultsMatrix } from "../matrix/results-matrix";
import { ScoreEntrySheet } from "../score-entry/score-entry-sheet";
import { TeamGrid, TeamSheet } from "../teams/team-grid";
import { ChampionBanner } from "./champion-banner";
import { Highlights } from "./highlights";

type MobileTab = "standings" | "matches" | "grid" | "teams" | "activity";
type DesktopTab = "matches" | "teams" | "activity";

/**
 * The tournament page for both spectators (`public`) and scorekeepers
 * (`admin`). Same live data and components; admin mode only adds edit
 * affordances, so what the scorekeeper sees is exactly what everyone sees.
 */
export function TournamentApp({
  initialSnapshot,
  mode,
  initialIsAdmin = false,
  showDemoHint = false,
}: {
  initialSnapshot: TournamentSnapshot;
  mode: "public" | "admin";
  initialIsAdmin?: boolean;
  showDemoHint?: boolean;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection } = useTournament(slug, initialSnapshot);
  const view = useTournamentView(snapshot);
  const session = useAdminSession(slug, initialIsAdmin);
  const { record, clear } = useResultMutations(slug);
  const status = useStatusMutation(slug);

  const canEdit = mode === "admin" && session.isAdmin && !view.isFinished;

  const [mobileTab, setMobileTab] = useState<MobileTab>("standings");
  const [desktopTab, setDesktopTab] = useState<DesktopTab>("matches");
  const [detailMatch, setDetailMatch] = useState<Match | null>(null);
  const [entryMatch, setEntryMatch] = useState<Match | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);

  if (mode === "admin" && !session.isAdmin) {
    return <UnlockForm slug={slug} name={view.tournament.name} unlock={session.unlock} showDemoHint={showDemoHint} />;
  }

  const openMatch = (match: Match) => (canEdit && !match.result ? setEntryMatch(match) : setDetailMatch(match));
  const panel = (mobile: MobileTab, desktop?: DesktopTab | "always") =>
    cn(
      mobileTab !== mobile && "max-lg:hidden",
      desktop !== "always" && desktop !== desktopTab && "lg:hidden",
    );

  return (
    <>
      <Header view={view} connection={connection} mode={mode} onStatus={() => setStatusOpen(true)} onLock={() => session.lock.mutate()} />

      <ChampionBanner view={view} />

      <div className="container-site">
        <Highlights view={view} canEdit={canEdit} onEnterResult={setEntryMatch} onSelectMatch={openMatch} />

        <Tabs
          className="mt-8 lg:hidden"
          value={mobileTab}
          onChange={setMobileTab}
          items={[
            { id: "standings", label: "Standings" },
            { id: "matches", label: "Matches" },
            { id: "grid", label: "Grid" },
            { id: "teams", label: "Teams" },
            { id: "activity", label: "History" },
          ]}
        />

        <div className="grid-site mt-8 gap-y-16 lg:mt-14">
          <section id="panel-standings" aria-label="Standings" className={cn("col-span-12 lg:col-span-5", panel("standings", "always"))}>
            <h2 className="kicker mb-4 max-lg:hidden">Standings</h2>
            <Leaderboard view={view} onTeamClick={setTeam} />
          </section>
          <section id="panel-grid" aria-label="Results grid" className={cn("col-span-12 lg:col-span-7", panel("grid", "always"))}>
            <h2 className="kicker mb-4 max-lg:hidden">Results grid</h2>
            <ResultsMatrix view={view} onSelectMatch={openMatch} canEdit={canEdit} />
            <p className="mt-4 t-small text-muted">
              Read across: each cell is the row team&apos;s score first. Filled cells are wins.
              {view.matches.some((m) => m.editCount > 0) ? " A yellow dot marks a corrected result." : null}
            </p>
          </section>
        </div>

        <Tabs
          className="mt-20 hidden lg:flex"
          value={desktopTab}
          onChange={setDesktopTab}
          items={[
            { id: "matches", label: "Matches" },
            { id: "teams", label: "Teams" },
            { id: "activity", label: "History" },
          ]}
        />

        <div className="mt-8 lg:mt-10">
          <section id="panel-matches" aria-label="Matches" className={panel("matches", "matches")}>
            <MatchList view={view} canEdit={canEdit} onSelect={setDetailMatch} onEnterResult={setEntryMatch} />
          </section>
          <section id="panel-teams" aria-label="Teams" className={panel("teams", "teams")}>
            <TeamGrid view={view} onSelect={setTeam} />
          </section>
          <section id="panel-activity" aria-label="History" className={cn("max-w-3xl", panel("activity", "activity"))}>
            <ActivityLog
              slug={slug}
              snapshot={snapshot}
              enabled={mobileTab === "activity" || desktopTab === "activity"}
            />
          </section>
        </div>
      </div>

      <MatchDetailSheet
        match={detailMatch}
        view={view}
        slug={slug}
        canEdit={canEdit}
        onClose={() => setDetailMatch(null)}
        onEdit={(match) => {
          setDetailMatch(null);
          setEntryMatch(match);
        }}
      />
      <ScoreEntrySheet
        match={entryMatch ? (view.matches.find((m) => m.id === entryMatch.id) ?? entryMatch) : null}
        view={view}
        onClose={() => setEntryMatch(null)}
        onSubmit={(submission) => record.mutate(submission)}
        onClear={(match, reason) => clear.mutate({ match, reason })}
      />
      <TeamSheet team={team} view={view} onClose={() => setTeam(null)} />
      {mode === "admin" ? (
        <StatusSheet
          open={statusOpen}
          view={view}
          pending={status.isPending}
          onClose={() => setStatusOpen(false)}
          onConfirm={() =>
            status.mutate(
              { status: view.isFinished ? "active" : "finished", expectedVersion: view.tournament.version },
              { onSettled: () => setStatusOpen(false) },
            )
          }
        />
      ) : null}
    </>
  );
}

function Header({
  view,
  connection,
  mode,
  onStatus,
  onLock,
}: {
  view: TournamentView;
  connection: ConnectionStatus;
  mode: "public" | "admin";
  onStatus: () => void;
  onLock: () => void;
}) {
  const { tournament, teams, progress } = view;
  const slug = tournament.slug;
  const format = `${tournament.format.legs === 2 ? "Double" : "Single"} round-robin · first to ${tournament.format.targetScore}`;

  return (
    <header className="container-site pt-6 pb-8 md:pt-16 md:pb-14">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 t-small text-muted md:mb-6">
        <Link href="/" className="hover-line">
          Tournaments
        </Link>
        <span aria-hidden="true">/</span>
        {view.isFinished ? <span>Finished</span> : <LiveDot status={connection} />}
        {mode === "admin" ? (
          <span className="rounded-full bg-signal-green px-2.5 py-0.5 text-black">Scorekeeper mode</span>
        ) : null}
      </div>

      <div className="grid-site items-end gap-y-8">
        <div className="col-span-12 lg:col-span-8">
          <h1 className="t-h2">{tournament.name}</h1>
          <p className="mt-4 t-regular text-muted md:t-medium">
            {teams.length} teams · {format} · {progress.played} of {progress.total} played
          </p>
          <div className="mt-4 h-px max-w-md bg-fg/15" aria-hidden="true">
            <div
              className="h-px bg-fg transition-[width] duration-1000 ease-[var(--ease-out-expo)]"
              style={{ width: `${Math.round(progress.ratio * 100)}%` }}
            />
          </div>
        </div>
        <div className="col-span-12 flex flex-wrap gap-2 lg:col-span-4 lg:justify-end">
          <ButtonLink href={`/t/${slug}/screen`} variant="outline" size="sm">
            <Screen /> Screen mode
          </ButtonLink>
          {mode === "public" ? (
            <ButtonLink href={`/t/${slug}/admin`} variant="outline" size="sm">
              <Pencil /> Scorekeeper
            </ButtonLink>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={onStatus}>
                {view.isFinished ? "Reopen" : "Finish tournament"}
              </Button>
              <Button variant="ghost" size="sm" onClick={onLock} aria-label="Lock scorekeeper mode">
                <Lock /> Lock
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
