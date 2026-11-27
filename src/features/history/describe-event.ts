import type { AuditEvent, MatchResult, TournamentSnapshot } from "@/domain";

export function describeEvent(event: AuditEvent, snapshot: TournamentSnapshot): { title: string; detail: string | null } {
  const match = snapshot.matches.find((m) => m.id === event.matchId);
  const home = snapshot.teams.find((t) => t.id === match?.homeTeamId);
  const away = snapshot.teams.find((t) => t.id === match?.awayTeamId);
  const fixture = home && away ? `${home.shortName} vs ${away.shortName}` : "Match";
  const score = (r: MatchResult | null) => (r ? `${r.homeScore}–${r.awayScore}` : "—");

  switch (event.type) {
    case "recorded":
      return { title: `Score entered · ${fixture} ${score(event.after)}`, detail: null };
    case "corrected":
      return { title: `Score edited · ${fixture} ${score(event.after)}`, detail: `Was ${score(event.before)}` };
    case "cleared":
      return { title: `Result removed · ${fixture}`, detail: `Was ${score(event.before)}` };
    case "renamed":
      return { title: `Team renamed · ${event.reason ?? ""}`, detail: null };
    case "finished":
      return { title: "Tournament finished — results locked", detail: null };
    case "reopened":
      return { title: "Tournament reopened", detail: null };
  }
}

/** "by Freja Holm (Pixel Pushers) · iPhone · Safari" — the team is added when the name is on a roster. */
export function signature(event: AuditEvent, snapshot: TournamentSnapshot) {
  const name = event.actor?.trim();
  const team = name
    ? snapshot.teams.find((t) => t.members.some((m) => m.toLowerCase() === name.toLowerCase()))
    : undefined;
  const by = name ? `by ${name}${team ? ` (${team.name})` : ""}` : "by a scorekeeper";
  return [by, event.device].filter(Boolean).join(" · ");
}
