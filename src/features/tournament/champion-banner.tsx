import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel } from "@/domain";
import { cn } from "@/ui/cn";
import { Trophy } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

/**
 * Champion celebration banner.
 * - `default`: full-bleed typographic display statement on the web dashboard.
 * - `screen`: sleek horizontal strip for TV info-screens so an 8-team final
 *   leaderboard and results matrix still fit completely without clipping.
 */
export function ChampionBanner({ view, size = "default" }: { view: TournamentView; size?: "default" | "screen" }) {
  const champions = view.standings.filter((r) => r.rank === 1);
  if (!view.isFinished || view.progress.played === 0 || champions.length === 0) return null;
  const [first] = champions;
  const names = champions.map((c) => c.team.name).join(" & ");
  const members = champions.map((c) => membersLabel(c.team)).join(" · ");

  if (size === "screen") {
    return (
      <section
        aria-label="Champions"
        className="champion-banner flex items-center justify-between gap-6 rounded-xs border px-[2rem] py-[1.1rem] text-white"
        data-theme="dark"
      >
        <div className="flex min-w-0 items-center gap-5">
          <span className="shrink-0 text-signal-green">
            <Trophy size="2.4rem" strokeWidth={1.25} />
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {champions.map((c) => (
              <Monogram key={c.team.id} team={c.team} size="lg" />
            ))}
          </div>
          <div className="min-w-0">
            <p className="kicker">{champions.length > 1 ? "Co-champions" : "Champions"}</p>
            <h2 className="truncate t-h3">{names}</h2>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="t-large tabular">
            {plural(first.won, "win")}, {plural(first.lost, "loss", "losses")} · {plural(first.points, "point")}
          </p>
          <p className="t-regular text-muted">{members}</p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Champions"
      className={cn(
        "champion-banner relative overflow-hidden border-y py-16 text-white transition-colors duration-300 md:py-24",
      )}
      data-theme="dark"
    >
      <div className="container-site">
        <p className="kicker mb-4">{champions.length > 1 ? "Co-champions" : "Champions"}</p>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-6">
          <h2 className="max-w-[16ch] t-display">{names}</h2>
          <div className="flex items-center gap-4 pb-2">
            {champions.map((c) => (
              <span key={c.team.id} className="motion-safe:animate-float-a">
                <Monogram team={c.team} size="xl" />
              </span>
            ))}
            <span className="text-signal-green motion-safe:animate-float-b">
              <Trophy size="4.5rem" strokeWidth={1} />
            </span>
          </div>
        </div>
        <p className="mt-6 t-large text-muted">
          {members} · {plural(first.won, "win")}, {plural(first.lost, "loss", "losses")} · {plural(first.points, "point")}
        </p>
      </div>
    </section>
  );
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
