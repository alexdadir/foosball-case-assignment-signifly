import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel } from "@/domain";
import { cn } from "@/ui/cn";
import { Trophy } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

/** Large typographic statement with floating elements, after signifly.com's display statements. */
export function ChampionBanner({ view, size = "default" }: { view: TournamentView; size?: "default" | "screen" }) {
  const champions = view.standings.filter((r) => r.rank === 1);
  if (!view.isFinished || view.progress.played === 0 || champions.length === 0) return null;
  const [first] = champions;

  return (
    <section
      aria-label="Champions"
      className={cn(
        "champion-banner relative overflow-hidden text-white transition-colors duration-300",
        size === "screen" ? "rounded-xs border p-[2.5rem]" : "border-y py-16 md:py-24",
      )}
      data-theme="dark"
    >
      <div className={cn(size === "default" && "container-site")}>
        <p className="kicker mb-4">{champions.length > 1 ? "Co-champions" : "Champions"}</p>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-6">
          <h2 className={cn("max-w-[16ch]", size === "screen" ? "t-h1" : "t-display")}>
            {champions.map((c) => c.team.name).join(" & ")}
          </h2>
          <div className="flex items-center gap-4 pb-2">
            <span className="motion-safe:animate-float-a">
              <Monogram team={first.team} size="xl" />
            </span>
            <span className="text-signal-green motion-safe:animate-float-b">
              <Trophy size="4.5rem" strokeWidth={1} />
            </span>
          </div>
        </div>
        <p className="mt-6 t-large text-muted">
          {membersLabel(first.team)} · {plural(first.won, "win")}, {plural(first.lost, "loss", "losses")} · {plural(first.points, "point")}
        </p>
      </div>
    </section>
  );
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
