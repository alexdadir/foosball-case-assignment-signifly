import type { AuditEvent, MatchResult, TournamentSnapshot } from "@/domain";

export function describeEvent(event: AuditEvent, snapshot: TournamentSnapshot) {
  const match = snapshot.matches.find((m) => m.id === event.matchId);
  const home = snapshot.teams.find((t) => t.id === match?.homeTeamId);
  const away = snapshot.teams.find((t) => t.id === match?.awayTeamId);
  const fixture = home && away ? `${home.shortName} vs ${away.shortName}` : "Match";
  const score = (r: MatchResult | null) => (r ? `${r.homeScore}–${r.awayScore}` : "—");

  switch (event.type) {
    case "recorded":
      return { title: `Result recorded · ${fixture} ${score(event.after)}`, detail: null };
    case "corrected":
      return { title: `Result corrected · ${fixture} ${score(event.after)}`, detail: `Was ${score(event.before)}` };
    case "cleared":
      return { title: `Result cleared · ${fixture}`, detail: `Was ${score(event.before)}` };
    case "finished":
      return { title: "Tournament finished — results locked", detail: null };
    case "reopened":
      return { title: "Tournament reopened", detail: null };
  }
}

export function signature(event: AuditEvent) {
  return [event.actor ? `by ${event.actor}` : "by a scorekeeper", event.device].filter(Boolean).join(" · ");
}
