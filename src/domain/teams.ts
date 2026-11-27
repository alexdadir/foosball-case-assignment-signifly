import { TEAM_COLORS, type Team, type TeamColor } from "./types";

/**
 * "Pixel Pushers" → "PP", "Kerning" → "KER", "Team A" → "TA".
 * Kept to 2–3 characters so 8 columns fit in the matrix header.
 */
export function deriveShortName(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** Ensures monograms are unique within a tournament by extending clashes. */
export function uniqueShortNames(names: string[]): string[] {
  const result: string[] = [];
  const seen = new Map<string, number>();
  for (const name of names) {
    const base = deriveShortName(name);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    result.push(count === 0 ? base : `${base.slice(0, 2)}${count + 1}`);
  }
  return result;
}

export function colorForIndex(index: number): TeamColor {
  return TEAM_COLORS[index % TEAM_COLORS.length];
}

export function teamById(teams: Team[]): Map<string, Team> {
  return new Map(teams.map((t) => [t.id, t]));
}

export function membersLabel(team: Pick<Team, "members">): string {
  return team.members.join(" & ");
}
