"use client";

import { useEffect, useRef, useState } from "react";
import { useAdminSession, useStatusMutation } from "@/client/hooks/use-admin";
import { usePlayer, type PlayerChoice } from "@/client/hooks/use-player";
import { useResultMutations } from "@/client/hooks/use-results";
import { useRenameTeam } from "@/client/hooks/use-team-name";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import { teamQueue, type Match, type Team, type TournamentSnapshot } from "@/domain";
import { Button, ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { ChevronDown, Lock, Pencil, Screen } from "@/ui/icons";
import { LiveDot, type ConnectionStatus } from "@/ui/live-dot";
import { Tabs } from "@/ui/tabs";
import { ScorekeeperPanel } from "../admin/scorekeeper-panel";
import { StatusSheet } from "../admin/status-sheet";
import { UnlockForm } from "../admin/unlock-form";
import { ActivityLog } from "../history/activity-log";
import { Leaderboard } from "../leaderboard/leaderboard";
import { MatchDetailSheet } from "../matches/match-detail-sheet";
import { MatchList } from "../matches/match-list";
import { ResultsMatrix } from "../matrix/results-matrix";
import { PlayerPanel } from "../player/player-panel";
import { TeamNameSheet } from "../player/team-name-form";
import { WhoAreYouSheet } from "../player/who-are-you-sheet";
import { ScoreEntrySheet } from "../score-entry/score-entry-sheet";
import { TeamGrid, TeamSheet } from "../teams/team-grid";
import { TournamentSwitcher } from "../tournaments/tournament-switcher";
import { ChampionBanner } from "./champion-banner";
import { OnTheTable } from "./on-the-table";

type MobileTab = "standings" | "matches" | "grid" | "teams" | "activity";
type DesktopTab = "matches" | "teams" | "activity";

/**
 * The tournament dashboard, for players (`public`) and the scorekeeper
 * (`admin`). It opens on what people come for — enter a score, find your
 * next match, see the standings — and keeps the full grid, match list and
 * history one tab away. Anyone can enter or fix a score; the scorekeeper
 * oversees the edits. Both modes share the same live data.
 */
export function TournamentApp({
  initialSnapshot,
  mode,
  initialIsAdmin = false,
  initialPlayer = null,
  showDemoHint = false,
}: {
  initialSnapshot: TournamentSnapshot;
  mode: "public" | "admin";
  initialIsAdmin?: boolean;
  initialPlayer?: PlayerChoice;
  showDemoHint?: boolean;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection } = useTournament(slug, initialSnapshot);
  const view = useTournamentView(snapshot);
  const session = useAdminSession(slug, initialIsAdmin);
  const player = usePlayer(slug, snapshot.teams, initialPlayer);
  const { record, clear } = useResultMutations(slug);
  const rename = useRenameTeam(slug);
  const status = useStatusMutation(slug);

  const scorekeeper = mode === "admin";
  const canEdit = scorekeeper && session.isAdmin && !view.isFinished;

  const [mobileTab, setMobileTab] = useState<MobileTab>("standings");
  const [desktopTab, setDesktopTab] = useState<DesktopTab>("matches");
  const [detailMatch, setDetailMatch] = useState<Match | null>(null);
  const [entryMatch, setEntryMatch] = useState<Match | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [whoOpen, setWhoOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelVisible = useInView(panelRef);

  if (scorekeeper && !session.isAdmin) {
    return <UnlockForm slug={slug} name={view.tournament.name} unlock={session.unlock} showDemoHint={showDemoHint} />;
  }

  const enterScore = (match: Match) => {
    setDetailMatch(null);
    setEntryMatch(match);
  };
  const openMatch = (match: Match) => (canEdit && !match.result ? enterScore(match) : setDetailMatch(match));

  const panel = (mobile: MobileTab, desktop?: DesktopTab | "always") =>
    cn(mobileTab !== mobile && "max-lg:hidden", desktop !== "always" && desktop !== desktopTab && "lg:hidden");

  const quickAction =
    !scorekeeper && !view.isFinished ? mobileQuickAction(view, player.me?.team.id ?? null, player.watching) : null;

  return (
    <>
      <Header
        view={view}
        connection={connection}
        mode={mode}
        onSwitch={() => setSwitcherOpen(true)}
        onStatus={() => setStatusOpen(true)}
        onLock={() => session.lock.mutate()}
      />

      <ChampionBanner view={view} />

      <div className="container-site">
        <div className="grid-site items-start gap-y-10">
          <div ref={panelRef} className="col-span-12 lg:col-span-7">
            {scorekeeper ? (
              <ScorekeeperPanel
                view={view}
                canEdit={canEdit}
                onRevert={(event, match) => {
                  if (!event.before) return;
                  // Signed by the role: only the PIN holder can see this button.
                  record.mutate({
                    match,
                    ...pickScore(event.before),
                    reason: "Reverted by the scorekeeper",
                    actor: "Scorekeeper",
                  });
                }}
              />
            ) : (
              <PlayerPanel
                view={view}
                player={player}
                onPick={() => setWhoOpen(true)}
                onRename={() => setRenameOpen(true)}
                onEnterScore={enterScore}
                onOpenMatch={setDetailMatch}
              />
            )}
          </div>
          <div className="col-span-12 lg:col-span-4 lg:col-start-9">
            <OnTheTable view={view} onSelectMatch={openMatch} />
          </div>
        </div>

        <Tabs
          className="mt-14 lg:hidden"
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

        <div className="grid-site mt-8 gap-y-16 lg:mt-20">
          <section
            id="panel-standings"
            aria-label="Standings"
            className={cn("col-span-12 xl:col-span-5", panel("standings", "always"))}
          >
            <h2 className="kicker mb-4 max-lg:hidden">Standings</h2>
            <Leaderboard view={view} onTeamClick={setTeam} highlightTeamId={player.me?.team.id} />
          </section>
          <section
            id="panel-grid"
            aria-label="Results grid"
            className={cn("col-span-12 xl:col-span-7", panel("grid", "always"))}
          >
            <h2 className="kicker mb-4 max-lg:hidden">Results grid</h2>
            <ResultsMatrix view={view} onSelectMatch={openMatch} canEdit={canEdit} />
            <GridLegend view={view} />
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

        <div className="mt-8 pb-24 lg:mt-10">
          <section id="panel-matches" aria-label="Matches" className={panel("matches", "matches")}>
            <MatchList
              view={view}
              canEdit={canEdit}
              myTeamId={scorekeeper ? null : (player.me?.team.id ?? null)}
              onSelect={setDetailMatch}
              onEnterResult={enterScore}
            />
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

      {quickAction && !panelVisible ? (
        <QuickActionBar
          label={quickAction.label}
          detail={quickAction.detail}
          onClick={() => (quickAction.match ? enterScore(quickAction.match) : setWhoOpen(true))}
        />
      ) : null}

      <MatchDetailSheet
        match={detailMatch}
        view={view}
        slug={slug}
        onClose={() => setDetailMatch(null)}
        onEdit={enterScore}
      />
      <ScoreEntrySheet
        match={entryMatch ? (view.matches.find((m) => m.id === entryMatch.id) ?? entryMatch) : null}
        view={view}
        me={scorekeeper ? null : player.me}
        onClose={() => setEntryMatch(null)}
        onSubmit={(submission) => record.mutate(submission)}
        onRemove={(submission) => clear.mutate(submission)}
      />
      <TeamSheet team={team} view={view} onClose={() => setTeam(null)} />
      <WhoAreYouSheet
        open={whoOpen}
        teams={view.teams}
        me={player.me}
        onClose={() => setWhoOpen(false)}
        onChoose={player.choose}
        onWatch={player.watch}
        renaming={rename.isPending}
        onRename={(team, name, actor) => rename.mutate({ teamId: team.id, name, actor })}
      />
      <TeamNameSheet
        team={renameOpen ? (player.me?.team ?? null) : null}
        pending={rename.isPending}
        onClose={() => setRenameOpen(false)}
        onSave={(name) => {
          if (!player.me) return;
          rename.mutate(
            { teamId: player.me.team.id, name, actor: player.me.name },
            { onSuccess: () => setRenameOpen(false) },
          );
        }}
      />
      <TournamentSwitcher open={switcherOpen} currentSlug={slug} onClose={() => setSwitcherOpen(false)} />
      {scorekeeper ? (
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
  onSwitch,
  onStatus,
  onLock,
}: {
  view: TournamentView;
  connection: ConnectionStatus;
  mode: "public" | "admin";
  onSwitch: () => void;
  onStatus: () => void;
  onLock: () => void;
}) {
  const { tournament, teams, progress } = view;
  const slug = tournament.slug;
  const format = `${tournament.format.legs === 2 ? "Double" : "Single"} round-robin · first to ${tournament.format.targetScore}`;

  return (
    <header className="container-site pt-4 pb-8 md:pt-10 md:pb-12">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 t-small text-muted">
        {view.isFinished ? <span>Finished</span> : <LiveDot status={connection} />}
        <span className="tabular">
          {progress.played} of {progress.total} played
        </span>
        <span className="max-md:hidden">
          {teams.length} teams · {format}
        </span>
        {mode === "admin" ? (
          <span className="rounded-full bg-signal-green px-2.5 py-0.5 text-black">Scorekeeper mode</span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <button
          type="button"
          onClick={onSwitch}
          className="group -ml-1 flex min-w-0 items-center gap-2 rounded-xs px-1 text-left"
          aria-label={`${tournament.name} — switch tournament`}
        >
          <h1 className="min-w-0 truncate t-h3">{tournament.name}</h1>
          <ChevronDown
            size={28}
            className="shrink-0 text-muted transition-transform duration-300 group-hover:translate-y-0.5 group-hover:text-fg"
          />
        </button>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/t/${slug}/screen`} variant="outline" size="sm">
            <Screen /> Screen mode
          </ButtonLink>
          {mode === "public" ? (
            <ButtonLink href={`/t/${slug}/admin`} variant="ghost" size="sm" className="text-muted">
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

      <div className="mt-5 h-px bg-fg/15" aria-hidden="true">
        <div
          className="h-px bg-fg transition-[width] duration-1000 ease-[var(--ease-out-expo)]"
          style={{ width: `${Math.round(progress.ratio * 100)}%` }}
        />
      </div>
    </header>
  );
}

function GridLegend({ view }: { view: TournamentView }) {
  return (
    <p className="mt-4 t-small text-muted">
      Read across: the row team&apos;s score first. Filled cells are wins.
      {view.matches.some((m) => m.editCount > 0) ? " A yellow dot marks an edited score — tap it to see why." : null}
    </p>
  );
}

type QuickAction = { label: string; detail?: string; match?: Match };

/** The one thing a player most likely wants to do next, kept in reach on phones. */
function mobileQuickAction(view: TournamentView, teamId: string | null, watching: boolean): QuickAction | null {
  if (!teamId) return watching ? null : { label: "Pick your name", detail: "to enter scores" };
  const [next] = teamQueue(view.matches, teamId);
  if (!next) return null;
  const opponentId = next.match.homeTeamId === teamId ? next.match.awayTeamId : next.match.homeTeamId;
  return { label: "Enter score", detail: `vs ${view.teamsById.get(opponentId)?.name}`, match: next.match };
}

function QuickActionBar({ label, detail, onClick }: { label: string; detail?: string; onClick: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden animate-blur-fade-in">
      <button
        type="button"
        onClick={onClick}
        className="flex h-14 w-full items-center justify-between gap-4 rounded-full bg-inverse-bg px-6 text-inverse-fg shadow-[0_8px_30px_rgb(0_0_0/0.18)] active:scale-[0.99] dark:shadow-[0_8px_30px_rgb(0_0_0/0.65)]"
      >
        <span className="t-large">{label}</span>
        {detail ? <span className="min-w-0 truncate t-regular opacity-70">{detail}</span> : null}
      </button>
    </div>
  );
}

/** Whether an element is on screen — the quick-action bar only shows once the panel scrolls away. */
function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return visible;
}

const pickScore = (r: { homeScore: number; awayScore: number }) => ({ homeScore: r.homeScore, awayScore: r.awayScore });
