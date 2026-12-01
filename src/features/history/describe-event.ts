import { parseRemovalAudit, type AuditEvent, type MatchResult, type TournamentSnapshot } from "@/domain";

export function describeEvent(event: AuditEvent, snapshot: TournamentSnapshot): { title: string; detail: string | null } {
  const match = snapshot.matches.find((m) => m.id === event.matchId);
  const home = snapshot.teams.find((t) => t.id === match?.homeTeamId);
  const away = snapshot.teams.find((t) => t.id === match?.awayTeamId);
  const fixture = home && away ? `${home.shortName} vs ${away.shortName}` : event.matchId ? "Removed match" : "Match";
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
    case "removed": {
      const { teamName, detail } = parseRemovalAudit(event.reason);
      return { title: `Team removed · ${teamName}`, detail };
    }
    // With a match: the automatic finish when that last fixture's score came in, or its undo.
    case "finished":
      return match
        ? { title: "Last match played — tournament finished, results locked", detail: fixture }
        : { title: "Tournament finished — results locked", detail: null };
    case "reopened":
      return match
        ? { title: "Final score taken back — tournament reopened", detail: fixture }
        : { title: "Tournament reopened", detail: null };
    case "registered":
      return { title: `Team signed up · ${event.reason ?? ""}`, detail: null };
    case "updated":
      return { title: `Team entry changed · ${event.reason ?? ""}`, detail: null };
    case "withdrawn":
      return { title: `Team withdrew · ${event.reason ?? ""}`, detail: null };
    case "started":
      return { title: "Tournament started — fixtures drawn", detail: null };
    case "opened":
      return { title: "Back to sign-ups — fixtures cleared", detail: null };
    case "joined":
      return { title: `Player signed up · ${event.reason ?? ""}`, detail: null };
    case "left":
      return { title: `Player withdrew · ${event.reason ?? ""}`, detail: null };
    case "drawn":
      return { title: "Teams drawn at random — tournament started", detail: event.reason };
  }
}

/**
 * "by Freja Holm (Pixel Pushers) · iPhone · Safari" — the team is added when
 * the name matches a roster member (exact name, or an unambiguous first name).
 */
export function signature(event: AuditEvent, snapshot: TournamentSnapshot) {
  const name = event.actor?.trim();
  const team = name ? matchActorTeam(name, snapshot.teams) : undefined;
  const by = name ? `by ${name}${team ? ` (${team.name})` : ""}` : "by a scorekeeper";
  return [by, event.device].filter(Boolean).join(" · ");
}

function matchActorTeam(actor: string, teams: TournamentSnapshot["teams"]) {
  const target = actor.toLowerCase();
  const exact = teams.find((t) => t.members.some((m) => m.toLowerCase() === target));
  if (exact) return exact;
  // Fall back to first-name matching only when it unambiguously identifies one team.
  const byFirstName = teams.filter((t) =>
    t.members.some((m) => m.trim().split(/\s+/)[0]?.toLowerCase() === target),
  );
  return byFirstName.length === 1 ? byFirstName[0] : undefined;
}
