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

/**
 * What a team is called until it picks a name: its players' first names,
 * "Alex & Signe". Full names when the first names alone would be ambiguous
 * (two Alexes in one team).
 */
export function defaultTeamName(members: string[]): string {
  const full = members.map((m) => m.trim()).filter(Boolean);
  const first = full.map((m) => m.split(/\s+/)[0]);
  const ambiguous = new Set(first.map((f) => f.toLowerCase())).size < first.length;
  return (ambiguous ? full : first).join(" & ");
}

/** True while the team still goes by its players' names. */
export function hasDefaultName(team: Pick<Team, "name" | "members">): boolean {
  return team.name === defaultTeamName(team.members) || team.name === membersLabel(team);
}

/**
 * The name a team ends up with: the one it chose, or its players' names.
 * If the first-name default is already taken by another team, it falls back
 * to full names, so every team in a tournament keeps a distinct name.
 */
export function resolveTeamName(members: string[], chosen: string | undefined, taken: string[]): string {
  const custom = chosen?.trim();
  if (custom) return custom;
  const name = defaultTeamName(members);
  const isTaken = taken.some((t) => t.toLowerCase() === name.toLowerCase());
  return isTaken ? membersLabel({ members: members.map((m) => m.trim()).filter(Boolean) }) : name;
}

/** Resolves every team's name in order, each avoiding the names before it. */
export function resolveTeamNames(teams: Array<{ name?: string; members: string[] }>): string[] {
  const customs = teams.map((t) => t.name?.trim()).filter((n): n is string => Boolean(n));
  const names: string[] = [];
  for (const team of teams) {
    names.push(resolveTeamName(team.members, team.name, [...customs, ...names]));
  }
  return names;
}

/** A monogram for one team that doesn't clash with the others' ("AS", then "AS2"…). */
export function uniqueShortName(name: string, taken: string[]): string {
  const base = deriveShortName(name);
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 2)}${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
