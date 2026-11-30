import Link from "next/link";
import type { TournamentSummary } from "@/domain";
import { cn } from "@/ui/cn";
import { ArrowUpRight } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { DeadlineText } from "../registration/sign-up-status";

/** One tournament in a list: status, name, progress and who's leading (or, during sign-ups, how full it is). */
export function TournamentRow({
  summary,
  index,
  current = false,
  compact = false,
  onNavigate,
}: {
  summary: TournamentSummary;
  index: number;
  current?: boolean;
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const live = summary.status === "active";
  const signUps = summary.status === "registration";
  const maxTeams = summary.registration?.maxTeams ?? summary.teamCount;
  const pct = signUps
    ? Math.round((summary.teamCount / Math.max(1, maxTeams)) * 100)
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
        <div className={cn("flex items-center gap-3 t-small", !compact && "col-span-12 md:col-span-2", compact && "col-span-2")}>
          {signUps ? (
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
        <h3 className={cn(compact ? "t-large" : "col-span-12 t-h3 md:col-span-5")}>
          <span className="hover-line">{summary.name}</span>
        </h3>
        <div className={cn(compact ? "row-span-1 text-right" : "col-span-6 mt-1 md:col-span-2 md:mt-0")}>
          <p className="t-small text-muted">
            {signUps
              ? `${summary.teamCount} of ${maxTeams} teams signed up`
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
