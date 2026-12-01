import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel } from "@/domain";
import { Trophy } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

/**
 * The champions as a sleek strip above the final table on the TV, so an
 * 8-team leaderboard and results matrix still fit without clipping. (The
 * podium has the big moment; this is the reminder.)
 */
export function ChampionBanner({ view }: { view: TournamentView }) {
  const champions = view.standings.filter((r) => r.rank === 1);
  if (!view.isFinished || view.progress.played === 0 || champions.length === 0) return null;
  const [first] = champions;
  const names = champions.map((c) => c.team.name).join(" & ");
  const members = champions.map((c) => membersLabel(c.team)).join(" · ");

  return (
    <section
      aria-label="Champions"
      className="champion-banner flex flex-col items-start gap-3 rounded-xs border px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-6 xl:px-[2rem] xl:py-[1.1rem]"
      data-theme="dark"
    >
      <div className="flex max-w-full min-w-0 items-center gap-4 sm:gap-5">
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
      <div className="shrink-0 sm:text-right">
        <p className="t-large tabular">
          {plural(first.won, "win")}, {plural(first.lost, "loss", "losses")} · {plural(first.points, "point")}
        </p>
        <p className="t-regular text-muted">{members}</p>
      </div>
    </section>
  );
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
