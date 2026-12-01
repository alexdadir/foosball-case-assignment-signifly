import Link from "next/link";
import type { TournamentSummary } from "@/domain";
import { cn } from "@/ui/cn";
import { ArrowUpRight } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { RelativeTime } from "@/ui/relative-time";
import { DeadlineText } from "../registration/sign-up-status";

/** One tournament in a list: status, name, progress and who's leading (or, during sign-ups, how full it is). */
export function TournamentRow({
  summary,
  index,
  current = false,
  compact = false,
  showStatus = true,
  onNavigate,
}: {
  summary: TournamentSummary;
  index: number;
  current?: boolean;
  compact?: boolean;
  /** Off when the row sits under a section title that already names its status. */
  showStatus?: boolean;
  onNavigate?: () => void;
}) {
  const live = summary.status === "active";
  const signUps = summary.status === "registration";
  const maxTeams = summary.registration?.maxTeams ?? summary.teamCount;
  // Random teams count single players until the draw, two per team.
  const draw = signUps && summary.registration?.entry === "players";
  const signedUp = draw ? summary.playerCount : summary.teamCount;
  const spots = draw ? maxTeams * 2 : maxTeams;
  const pct = signUps
    ? Math.round((signedUp / Math.max(1, spots)) * 100)
    : summary.total
      ? Math.round((summary.played / summary.total) * 100)
      : 0;
  return (
    <li className="hairline hairline-soft" style={{ ["--i" as string]: index }}>
      <Link
        href={`/t/${summary.slug}`}
        onClick={onNavigate}
        aria-current={current ? "page" : undefined}
        className={cn("group grid items-center gap-x-4 gap-y-2", compact ? "grid-cols-[minmax(0,1fr)_auto] py-4" : "grid-site py-6 md:py-8")}
      >
        <div
          className={cn(
            "flex items-center gap-3 t-small",
            !compact && "col-span-12 md:col-span-2",
            compact && "col-span-2",
            !showStatus && "hidden",
          )}
        >
          {!showStatus ? null : signUps ? (
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-dot-yellow" /> Sign-ups
            </span>
          ) : live ? (
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-dot-green" /> Live
            </span>
          ) : (
            <span className="text-muted">Finished</span>
          )}
          {current ? <span className="text-muted">· Viewing</span> : null}
        </div>
        <h3 className={cn(compact ? "t-large" : "col-span-12 t-xl md:t-h3", !compact && (showStatus ? "md:col-span-5" : "md:col-span-7"))}>
          <span className="hover-line">{summary.name}</span>
        </h3>
        <div className={cn(compact ? "row-span-1 text-right" : "col-span-6 mt-1 md:col-span-2 md:mt-0")}>
          <p className="t-small text-muted">
            {signUps
              ? `${signedUp} of ${spots} ${draw ? "players" : "teams"} signed up`
              : `${summary.played}/${summary.total} played · ${summary.teamCount} teams`}
          </p>
          {!compact ? (
            <div className="mt-2 h-px w-full bg-fg/15" aria-hidden="true">
              <div className="h-px bg-fg" style={{ width: `${pct}%` }} />
            </div>
          ) : null}
        </div>
        {!compact ? (
          <>
            <div className="col-span-5 mt-1 flex items-center gap-3 md:col-span-2 md:mt-0">
              {signUps ? (
                <span className="min-w-0">
                  <span className="block t-small text-muted">Sign-ups close</span>
                  <span className="block truncate t-regular">
                    {summary.registration?.closesAt ? (
                      <DeadlineText iso={summary.registration.closesAt} />
                    ) : (
                      "When it starts"
                    )}
                  </span>
                </span>
              ) : summary.leader ? (
                <>
                  <Monogram team={summary.leader} size="sm" />
                  <span className="min-w-0">
                    <span className="block t-small text-muted">{live ? "In the lead" : "Champions"}</span>
                    <span className="block truncate t-regular">{summary.leader.name}</span>
                  </span>
                </>
              ) : (
                <span className="t-small text-muted">No results yet</span>
              )}
            </div>
            <div className="col-span-1 mt-1 flex justify-end md:mt-0">
              <ArrowUpRight
                size={22}
                className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </div>
          </>
        ) : null}
      </Link>
    </li>
  );
}

/**
 * A finished tournament in the archive section of the list: one slim, muted line
 * (name, champions, when it ended) so past events don't compete with live ones.
 */
export function FinishedTournamentRow({ summary, index }: { summary: TournamentSummary; index: number }) {
  return (
    <li className="hairline hairline-soft" style={{ ["--i" as string]: index }}>
      <Link
        href={`/t/${summary.slug}`}
        className="group grid-site items-center gap-y-1 py-4 text-muted transition-colors duration-300 hover:text-fg"
      >
        <h3 className="col-span-12 t-large md:col-span-7">
          <span className="hover-line">{summary.name}</span>
        </h3>
        <p className="col-span-6 t-small md:col-span-2">
          Ended <RelativeTime iso={summary.updatedAt} /> · {summary.teamCount} teams
        </p>
        <div className="col-span-5 flex min-w-0 items-center gap-2 md:col-span-2">
          {summary.leader ? (
            <>
              <span className="opacity-60 grayscale transition duration-300 group-hover:opacity-100 group-hover:grayscale-0">
                <Monogram team={summary.leader} size="sm" />
              </span>
              <span className="min-w-0 truncate t-small">
                <span className="sr-only">Champions: </span>
                {summary.leader.name}
              </span>
            </>
          ) : (
            <span className="t-small">No results</span>
          )}
        </div>
        <div className="col-span-1 flex justify-end">
          <ArrowUpRight
            size={18}
            className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </div>
      </Link>
    </li>
  );
}
