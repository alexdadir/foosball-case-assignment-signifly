"use client";

import { useHistory } from "@/client/hooks/use-admin";
import { TEAM_EVENTS, type AuditEvent, type TournamentSnapshot } from "@/domain";
import { cn } from "@/ui/cn";
import { RelativeTime } from "@/ui/relative-time";
import { describeEvent, signature } from "./describe-event";

/**
 * Public, append-only history of every change. Transparency is the
 * anti-manipulation feature: nothing changes without leaving a trace.
 */
export function ActivityLog({
  slug,
  snapshot,
  matchId,
  limit,
  enabled = true,
}: {
  slug: string;
  snapshot: TournamentSnapshot;
  matchId?: string;
  limit?: number;
  enabled?: boolean;
}) {
  const { data, isPending, isError } = useHistory(slug, enabled);

  if (isPending) {
    return (
      <ul aria-hidden="true" className="space-y-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-10 animate-pulse rounded-xs bg-surface" />
        ))}
      </ul>
    );
  }
  if (isError) return <p className="text-muted">Couldn&apos;t load the history right now.</p>;

  const events = (matchId ? data.filter((e) => e.matchId === matchId) : data).slice(0, limit);
  if (events.length === 0) return <p className="text-muted">Nothing recorded yet.</p>;

  return (
    <ol>
      {events.map((event, i) => (
        <EventRow key={event.id} event={event} snapshot={snapshot} index={i} />
      ))}
    </ol>
  );
}

function EventRow({ event, snapshot, index }: { event: AuditEvent; snapshot: TournamentSnapshot; index: number }) {
  const { title, detail } = describeEvent(event, snapshot);
  const isEdit = event.type === "corrected" || event.type === "cleared";
  const isRemoval = event.type === "removed";
  // A team event's "reason" is the team's name, already in the title.
  const reason = event.reason && !TEAM_EVENTS.has(event.type) ? `“${event.reason}”` : null;
  return (
    <li className="hairline hairline-soft grid grid-cols-[0.75rem_minmax(0,1fr)] gap-3 py-4" style={{ ["--i" as string]: Math.min(index, 8) }}>
      <span
        aria-hidden="true"
        className={cn(
          "mt-[0.45rem] size-2 rounded-full",
          isRemoval ? "bg-red" : isEdit ? "bg-dot-yellow" : "bg-fg/25",
        )}
      />
      <div className="min-w-0">
        <p className="t-regular md:t-medium">{title}</p>
        {detail || reason ? <p className="t-small text-muted">{[detail, reason].filter(Boolean).join(" · ")}</p> : null}
        <p className="mt-1 t-small text-muted">
          <RelativeTime iso={event.at} /> · {signature(event, snapshot)}
        </p>
      </div>
    </li>
  );
}
