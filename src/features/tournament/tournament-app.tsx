"use client";

import { useEffect, useRef, useState } from "react";
import { useDeleteTournament, useRemoveTeam, useSession, useStatusMutation } from "@/client/hooks/use-admin";
import { usePlayer, type PlayerChoice } from "@/client/hooks/use-player";
import { useResultMutations } from "@/client/hooks/use-results";
import { useRenameTeam } from "@/client/hooks/use-team-name";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import type { SessionInfo } from "@/contracts";
import { MIN_TEAMS, opponentOf, teamQueue, type Match, type Team, type TournamentSnapshot } from "@/domain";
import { Button, ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { ArrowLeft, ChevronDown, Lock, Pencil, Screen, Share } from "@/ui/icons";
import { LiveDot, type ConnectionStatus } from "@/ui/live-dot";
import { Tabs } from "@/ui/tabs";
import { useToast } from "@/ui/toast";
import { DeleteTournamentSheet } from "../admin/delete-tournament-sheet";
import { RemoveTeamSheet } from "../admin/remove-team-sheet";
import { ScorekeeperPanel } from "../admin/scorekeeper-panel";
import { ReopenSignUpsSheet } from "../registration/start-sheet";
import { StatusSheet } from "../admin/status-sheet";
import { UnlockForm } from "../admin/unlock-form";
import { CelebrationOverlay } from "../celebration/celebration-overlay";
import { useCelebration } from "../celebration/use-celebration";
import { ActivityLog } from "../history/activity-log";
import { Leaderboard } from "../leaderboard/leaderboard";
import { MatchDetailSheet } from "../matches/match-detail-sheet";
import { MatchList } from "../matches/match-list";
import { ResultsMatrix } from "../matrix/results-matrix";
import { PlayerPanel } from "../player/player-panel";
import { TeamNameSheet } from "../player/team-name-form";
import { WhoAreYouSheet } from "../player/who-are-you-sheet";
import { QuickReportSheet } from "../score-entry/quick-report-sheet";
import { ScoreEntrySheet } from "../score-entry/score-entry-sheet";
import { TeamGrid, TeamSheet } from "../teams/team-grid";
import { TournamentSwitcher } from "../tournaments/tournament-switcher";
import { FinaleStage } from "../finale/finale-stage";
import { OnTheTable } from "./on-the-table";
import { ShareSheet } from "./share-sheet";
import { TournamentDeletedView } from "./tournament-deleted-view";

const NO_SESSION: SessionInfo = { isAdmin: false, teamIds: [] };

type MobileTab = "standings" | "matches" | "grid" | "teams" | "activity";
type DesktopTab = "matches" | "teams" | "activity";

/**
 * The tournament dashboard, for players (`public`) and the scorekeeper
 * (`admin`). Core actions — report a score, see what's next, check where you
 * stand — stay right at the top on every device, even before picking a name.
 */
export function TournamentApp({
  initialSnapshot,
  mode,
  initialSession = NO_SESSION,
  initialPlayer = null,
  showDemoHint = false,
}: {
  initialSnapshot: TournamentSnapshot;
  mode: "public" | "admin";
  initialSession?: SessionInfo;
  initialPlayer?: PlayerChoice;
  showDemoHint?: boolean;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection, isDeleted } = useTournament(slug, initialSnapshot);
  const view = useTournamentView(snapshot);
  const session = useSession(slug, initialSession);
  const player = usePlayer(slug, snapshot.teams, initialPlayer);
  const { record, clear } = useResultMutations(slug);
  const rename = useRenameTeam(slug);
  const status = useStatusMutation(slug);
  const removeTeam = useRemoveTeam(slug);
  const deleteTournament = useDeleteTournament(slug);
  const celebration = useCelebration(snapshot.matches);
  const toast = useToast();

  const scorekeeper = mode === "admin";
  const canEdit = scorekeeper && session.isAdmin && !view.isFinished;
  const canRemoveTeam = view.teams.length > MIN_TEAMS;

  const [mobileTab, setMobileTab] = useState<MobileTab>("standings");
  const [desktopTab, setDesktopTab] = useState<DesktopTab>("matches");
  const [detailMatch, setDetailMatch] = useState<Match | null>(null);
  const [entryMatch, setEntryMatch] = useState<Match | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [team, setTeam] = useState<Team | null>(null);
  const [removingTeam, setRemovingTeam] = useState<Team | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [whoOpen, setWhoOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [signUpsOpen, setSignUpsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelVisible = useInView(panelRef);

  // If a player's own team is removed live by the scorekeeper, let them know cleanly.
  const prevMyTeam = useRef<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (scorekeeper) return;
    const current = player.me?.team ?? null;
    if (prevMyTeam.current && !current && !view.teamsById.has(prevMyTeam.current.id)) {
      toast.show({ message: `${prevMyTeam.current.name} was removed from the tournament.`, duration: 7000 });
    }
    prevMyTeam.current = current ? { id: current.id, name: current.name } : null;
  }, [scorekeeper, player.me?.team, view.teamsById, toast]);

  // Scanning the TV QR code (`/t/[slug]?report=1`) jumps straight into picking which match you played.
  useEffect(() => {
    if (scorekeeper || view.isFinished || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("report") !== "1") return;
    const frame = requestAnimationFrame(() => {
      url.searchParams.delete("report");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
      setReportOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [scorekeeper, view.isFinished]);

  if (isDeleted && !deleteTournament.isSuccess) {
    return <TournamentDeletedView />;
  }

  if (scorekeeper && !session.isAdmin) {
    return <UnlockForm slug={slug} name={view.tournament.name} unlock={session.unlock} showDemoHint={showDemoHint} />;
  }

  const enterScore = (match: Match) => {
    setDetailMatch(null);
    setReportOpen(false);
    setEntryMatch(match);
  };
  // Clicking any unplayed match on an active tournament goes straight to score entry;
  // played matches (or finished tournaments) open match details & history.
  const openMatch = (match: Match) => (!match.result && !view.isFinished ? enterScore(match) : setDetailMatch(match));

  const panel = (mobile: MobileTab, desktop?: DesktopTab | "always") =>
    cn(mobileTab !== mobile && "max-lg:hidden", desktop !== "always" && desktop !== desktopTab && "lg:hidden");

  const myTeamId = scorekeeper ? null : (player.me?.team.id ?? null);
  const featuredMatchId = !scorekeeper && !player.me ? (view.next?.id ?? null) : null;
  const quickAction = !scorekeeper && !view.isFinished ? mobileQuickAction(view, myTeamId) : null;

  return (
    <>
      <Header
        view={view}
        connection={connection}
        mode={mode}
        onSwitch={() => setSwitcherOpen(true)}
        onShare={() => setShareOpen(true)}
        onStatus={() => setStatusOpen(true)}
        onLock={() => session.lock.mutate()}
      />

      <FinaleStage view={view} highlightTeamId={myTeamId} />

      <div className="container-site">
        <div className="grid-site items-start gap-y-8">
          <div ref={panelRef} className="col-span-12 lg:col-span-7">
            {scorekeeper ? (
              <ScorekeeperPanel
                view={view}
                canEdit={canEdit}
                onShare={() => setShareOpen(true)}
                onFinish={() => setStatusOpen(true)}
                onEnterScore={enterScore}
                onOpenSignUps={() => setSignUpsOpen(true)}
                onDelete={() => setDeleteOpen(true)}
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
                onOpenReport={() => setReportOpen(true)}
                onOpenMatch={setDetailMatch}
              />
            )}
          </div>
          <div className="col-span-12 lg:col-span-4 lg:col-start-9">
            <OnTheTable
              view={view}
              featuredMatchId={featuredMatchId}
              onSelectMatch={setDetailMatch}
              onEnterScore={openMatch}
              onSelectTeam={setTeam}
            />
          </div>
        </div>

        <Tabs
          className="mt-12 lg:hidden"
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

        <div className="grid-site mt-8 gap-y-16 lg:mt-16">
          <section
            id="panel-standings"
            aria-label="Standings"
            className={cn("col-span-12 xl:col-span-6", panel("standings", "always"))}
          >
            <h2 className="kicker mb-4 max-lg:hidden">Standings</h2>
            <Leaderboard view={view} onTeamClick={setTeam} highlightTeamId={myTeamId} />
          </section>
          <section
            id="panel-grid"
            aria-label="Results grid"
            className={cn("col-span-12 xl:col-span-6", panel("grid", "always"))}
          >
            <h2 className="kicker mb-4 max-lg:hidden">Results grid</h2>
            <ResultsMatrix
              view={view}
              highlightTeamId={myTeamId}
              onSelectMatch={openMatch}
              canEnter={!view.isFinished}
            />
            <GridLegend view={view} />
          </section>
        </div>

        <Tabs
          className="mt-16 hidden lg:flex"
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
              myTeamId={myTeamId}
              onSelect={setDetailMatch}
              onEnterResult={enterScore}
            />
          </section>
          <section id="panel-teams" aria-label="Teams" className={panel("teams", "teams")}>
            <TeamGrid
              view={view}
              onSelect={setTeam}
              onRemove={canEdit ? setRemovingTeam : undefined}
              canRemove={canRemoveTeam}
            />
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
          onClick={() => (quickAction.match ? enterScore(quickAction.match) : setReportOpen(true))}
        />
      ) : null}

      <MatchDetailSheet
        match={detailMatch ? (view.matches.find((m) => m.id === detailMatch.id) ?? null) : null}
        view={view}
        slug={slug}
        onClose={() => setDetailMatch(null)}
        onEdit={enterScore}
      />
      <QuickReportSheet
        open={reportOpen}
        view={view}
        myTeamId={myTeamId}
        onClose={() => setReportOpen(false)}
        onSelectMatch={enterScore}
      />
      <ScoreEntrySheet
        match={entryMatch ? (view.matches.find((m) => m.id === entryMatch.id) ?? null) : null}
        view={view}
        me={scorekeeper ? null : player.me}
        onClose={() => setEntryMatch(null)}
        onSubmit={(submission) =>
          record.mutate(submission, {
            // Only once the server has it: never cheer a score that didn't save.
            onSuccess: (saved) =>
              celebration.celebrate(saved, {
                match: submission.match,
                actor: submission.actor,
                myTeamId: scorekeeper ? null : (player.me?.team.id ?? null),
              }),
          })
        }
        onRemove={(submission) => clear.mutate(submission)}
      />
      <TeamSheet
        team={team ? (view.teamsById.get(team.id) ?? null) : null}
        view={view}
        isMyTeam={Boolean(team && myTeamId && team.id === myTeamId)}
        onClose={() => setTeam(null)}
        onSelectMatch={openMatch}
        onRename={() => setRenameOpen(true)}
        onRemove={canEdit ? setRemovingTeam : undefined}
        canRemove={canRemoveTeam}
      />
      <WhoAreYouSheet
        open={whoOpen}
        teams={view.teams}
        me={player.me}
        canRename={!view.isFinished}
        onClose={() => setWhoOpen(false)}
        onChoose={player.choose}
        onWatch={player.watch}
        renaming={rename.isPending}
        onRename={(targetTeam, name, actor) => rename.mutate({ teamId: targetTeam.id, name, actor })}
      />
      <TeamNameSheet
        team={renameOpen && !view.isFinished ? (player.me?.team ?? null) : null}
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
      <ShareSheet
        open={shareOpen}
        slug={slug}
        name={view.tournament.name}
        isFinished={view.isFinished}
        onClose={() => setShareOpen(false)}
      />
      <TournamentSwitcher open={switcherOpen} currentSlug={slug} onClose={() => setSwitcherOpen(false)} />
      <CelebrationOverlay celebration={celebration.active} onDismiss={celebration.dismiss} />
      {scorekeeper ? (
        <ReopenSignUpsSheet
          open={signUpsOpen}
          snapshot={snapshot}
          pending={status.isPending}
          onClose={() => setSignUpsOpen(false)}
          onConfirm={() =>
            status.mutate(
              { status: "registration", expectedVersion: view.tournament.version },
              { onSettled: () => setSignUpsOpen(false) },
            )
          }
        />
      ) : null}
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
      {scorekeeper ? (
        <RemoveTeamSheet
          team={removingTeam ? (view.teamsById.get(removingTeam.id) ?? null) : null}
          view={view}
          pending={removeTeam.isPending}
          onClose={() => setRemovingTeam(null)}
          onConfirm={(payload) =>
            removeTeam.mutate(payload, {
              onSuccess: () => setRemovingTeam(null),
            })
          }
        />
      ) : null}
      {scorekeeper ? (
        <DeleteTournamentSheet
          open={deleteOpen}
          snapshot={snapshot}
          pending={deleteTournament.isPending}
          onClose={() => setDeleteOpen(false)}
          onConfirm={(payload) => deleteTournament.mutate(payload)}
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
  onShare,
  onStatus,
  onLock,
}: {
  view: TournamentView;
  connection: ConnectionStatus;
  mode: "public" | "admin";
  onSwitch: () => void;
  onShare: () => void;
  onStatus: () => void;
  onLock: () => void;
}) {
  const { tournament, teams, progress } = view;
  const slug = tournament.slug;
  const format = `${tournament.format.legs === 2 ? "Double" : "Single"} round-robin · first to ${tournament.format.targetScore}`;

  return (
    <header className="container-site pt-4 pb-6 md:pt-9 md:pb-10">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 t-small text-muted">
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

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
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
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onShare}>
            <Share /> Share
          </Button>
          <ButtonLink href={`/t/${slug}/screen`} variant="outline" size="sm" className="max-sm:hidden">
            <Screen /> Screen mode
          </ButtonLink>
          {mode === "public" ? (
            <ButtonLink href={`/t/${slug}/admin`} variant="ghost" size="sm" className="text-muted">
              <Pencil /> Scorekeeper
            </ButtonLink>
          ) : (
            <>
              <ButtonLink href={`/t/${slug}`} variant="ghost" size="sm" className="text-muted">
                <ArrowLeft /> Player view
              </ButtonLink>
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
  const hasEditedScore = view.matches.some((m) => m.result !== null && m.editCount > 0);
  return (
    <p className="mt-4 t-small text-muted">
      Read across: the row team&apos;s score first. Filled cells are wins.
      {!view.isFinished ? " Tap an open cell to enter a score." : null}
      {hasEditedScore ? " A yellow dot marks an edited score — tap it to see why." : null}
    </p>
  );
}

type QuickAction = { label: string; detail?: string; match?: Match };

/** The one thing a player or spectator most likely wants to do next, kept in reach on phones. */
function mobileQuickAction(view: TournamentView, teamId: string | null): QuickAction | null {
  if (teamId) {
    const [next] = teamQueue(view.matches, teamId);
    if (next) {
      const opponent = view.teamsById.get(opponentOf(next.match, teamId));
      return { label: "Enter score", detail: opponent ? `vs ${opponent.name}` : undefined, match: next.match };
    }
  }
  if (view.next) {
    const home = view.teamsById.get(view.next.homeTeamId);
    const away = view.teamsById.get(view.next.awayTeamId);
    return {
      label: "Enter score",
      detail: home && away ? `${home.shortName} vs ${away.shortName}` : undefined,
      match: view.next,
    };
  }
  return null;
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
