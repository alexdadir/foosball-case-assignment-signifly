"use client";

import { useQuery } from "@tanstack/react-query";
import { tournamentClient } from "@/client/api/tournament-client";
import { queryKeys } from "@/client/hooks/query-keys";
import { ButtonLink } from "@/ui/button";
import { Plus } from "@/ui/icons";
import { Sheet } from "@/ui/sheet";
import { TournamentRow } from "./tournament-row";

/** Several tournaments can run at once; this jumps between them. */
export function TournamentSwitcher({
  open,
  currentSlug,
  onClose,
}: {
  open: boolean;
  currentSlug: string;
  onClose: () => void;
}) {
  const { data, isPending, isError } = useQuery({
    queryKey: queryKeys.list,
    queryFn: () => tournamentClient.list(),
    enabled: open,
    staleTime: 30_000,
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} kicker="Tournaments" title="Switch tournament">
      {isPending ? (
        <ul aria-hidden="true" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-14 animate-pulse rounded-xs bg-surface" />
          ))}
        </ul>
      ) : isError ? (
        <p className="text-muted">Couldn&apos;t load the tournaments right now.</p>
      ) : (
        <ul>
          {data.map((summary, i) => (
            <TournamentRow
              key={summary.slug}
              summary={summary}
              index={i}
              compact
              current={summary.slug === currentSlug}
              onNavigate={onClose}
            />
          ))}
        </ul>
      )}
      <ButtonLink href="/t/new" variant="outline" className="mt-8 w-full" onClick={onClose}>
        <Plus /> New tournament
      </ButtonLink>
    </Sheet>
  );
}
