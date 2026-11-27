import { perspective, type Outcome } from "./result";
import type { Match, Team } from "./types";

export type MatrixCell =
  | { kind: "self" }
  | {
      kind: "played";
      match: Match;
      goalsFor: number;
      goalsAgainst: number;
      outcome: Outcome;
    }
  | { kind: "pending"; match: Match; isNext: boolean }
  | { kind: "empty" };

export type MatrixRow = { team: Team; cells: MatrixCell[] };

/**
 * Builds the results grid. Cell (row, col) is always read from the row
 * team's point of view, as on the paper score sheet in the brief.
 *
 * - Single round-robin: both mirrored cells show the same match, so they can
 *   never disagree (the paper version's biggest flaw).
 * - Double round-robin: cell (row, col) is the leg where the row team was home.
 */
export function buildMatrix(
  teams: Team[],
  matches: Match[],
  legs: 1 | 2,
  nextMatchId: string | null,
): MatrixRow[] {
  const index = new Map<string, Match>();
  for (const match of matches) {
    if (legs === 1) {
      index.set(pairKey(match.homeTeamId, match.awayTeamId), match);
      index.set(pairKey(match.awayTeamId, match.homeTeamId), match);
    } else {
      index.set(pairKey(match.homeTeamId, match.awayTeamId), match);
    }
  }

  return teams.map((rowTeam) => ({
    team: rowTeam,
    cells: teams.map<MatrixCell>((colTeam) => {
      if (rowTeam.id === colTeam.id) return { kind: "self" };
      const match = index.get(pairKey(rowTeam.id, colTeam.id));
      if (!match) return { kind: "empty" };
      const view = perspective(match, rowTeam.id);
      if (!view) return { kind: "pending", match, isNext: match.id === nextMatchId };
      return { kind: "played", match, ...view };
    }),
  }));
}

function pairKey(a: string, b: string) {
  return `${a}::${b}`;
}
