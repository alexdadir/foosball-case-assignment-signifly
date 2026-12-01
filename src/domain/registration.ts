import { resolveTeamName, uniqueShortName } from "./teams";
import { TEAM_COLORS, type Registration, type Team, type TeamColor, type Tournament, type TournamentSnapshot } from "./types";

/** Eight teams still fit the results grid and a TV without scrolling. */
export const MAX_TEAMS = 8;
export const MIN_TEAMS = 2;

/** What a tournament that opens sign-ups starts with, unless the scorekeeper says otherwise. */
export const DEFAULT_REGISTRATION: Registration = { closesAt: null, maxTeams: MAX_TEAMS, entry: "teams" };

/** Players sign up for a random draw: two to a team. */
export const PLAYERS_PER_TEAM = 2;
/** Sixteen players still draw into the eight teams the grid fits. */
export const MAX_PLAYERS = MAX_TEAMS * PLAYERS_PER_TEAM;
/** Three players already make two teams: a pair and someone playing solo. */
export const MIN_DRAW_PLAYERS = MIN_TEAMS * PLAYERS_PER_TEAM - 1;

/** True while everyone signs up on their own and the teams are drawn at random. */
export function drawsTeams(tournament: Pick<Tournament, "status" | "registration">): boolean {
  return tournament.status === "registration" && tournament.registration?.entry === "players";
}

/** How many sign-ups fit: teams, or players for a random draw (two per team). */
export function signUpCapacity(registration: Pick<Registration, "maxTeams" | "entry">): number {
  return registration.entry === "players" ? registration.maxTeams * PLAYERS_PER_TEAM : registration.maxTeams;
}

/** What the spots are counted in: players waiting for the draw, or teams. */
export function entrantCount(snapshot: Pick<TournamentSnapshot, "tournament" | "teams" | "players">): number {
  return drawsTeams(snapshot.tournament) ? snapshot.players.length : snapshot.teams.length;
}

/**
 * - `finished`: results are locked, nobody joins any more.
 * - `closed`: the scorekeeper entered the teams and never opened sign-ups.
 * - `deadline`: the closing time passed (or the scorekeeper closed sign-ups).
 * - `full`: every spot is taken.
 */
export type SignUpClosedReason = "finished" | "closed" | "deadline" | "full";

export type SignUpState =
  | { open: true; spotsLeft: number; closesAt: string | null }
  | { open: false; reason: SignUpClosedReason };

/**
 * Whether a new team (or player, for a random draw) can sign up on its own right now: before the start and
 * while the tournament is being played, until the deadline, the last spot or
 * the final score. A team that joins mid-tournament gets its fixtures woven
 * into the queue (`addLateFixtures`). Evaluated on every request instead of
 * by a timer, so a deadline needs no background job. The scorekeeper can
 * still add a team when sign-ups are closed; see the service.
 */
export function signUpState(
  tournament: Pick<Tournament, "status" | "registration">,
  /** Teams in, or players in for a random draw: see `entrantCount`. */
  entrants: number,
  now: Date,
): SignUpState {
  if (tournament.status === "finished") return { open: false, reason: "finished" };
  const settings = signUpSettings(tournament);
  if (!settings) return { open: false, reason: "closed" };
  if (isPast(settings.closesAt, now)) return { open: false, reason: "deadline" };
  const spotsLeft = signUpCapacity(settings) - entrants;
  if (spotsLeft <= 0) return { open: false, reason: "full" };
  return { open: true, spotsLeft, closesAt: settings.closesAt };
}

/** The sign-up settings in force; `null` while only the scorekeeper adds teams. */
export function signUpSettings(tournament: Pick<Tournament, "status" | "registration">): Registration | null {
  return tournament.registration ?? (tournament.status === "registration" ? DEFAULT_REGISTRATION : null);
}

export function isPast(iso: string | null, now: Date): boolean {
  return iso !== null && new Date(iso).getTime() <= now.getTime();
}

/** A team as someone signs it up: 1–2 players, an optional name, a colour. */
export type TeamEntry = { name?: string; members: string[]; color?: TeamColor };

export type RosterConflict = { field: "name" } | { field: "members"; index: number };

const sameName = (a: string, b: string) => normalize(a) === normalize(b);
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** The team a player is already on, matched on the full name (case and spacing ignored). */
export function findPlayer(teams: Team[], player: string): Team | undefined {
  if (!player.trim()) return undefined;
  return teams.find((team) => team.members.some((member) => sameName(member, player)));
}

/** "Selma Wied is already in, on Selma." — with the name as the roster spells it, or null. */
export function alreadyInMessage(teams: Team[], player: string): string | null {
  const team = findPlayer(teams, player);
  if (!team) return null;
  const listed = team.members.find((member) => sameName(member, player)) ?? player.trim();
  return `${listed} is already in, on ${team.name}.`;
}

/**
 * Checks an entry against the teams already in: a player can only be on one
 * team, and no two teams share a name (players' names included). Shared by
 * the sign-up form, for instant feedback, and the server, which has the
 * final word.
 */
export function rosterConflicts(entry: TeamEntry, others: Team[]): Array<RosterConflict & { message: string }> {
  const conflicts: Array<RosterConflict & { message: string }> = [];
  entry.members.forEach((member, index) => {
    const message = alreadyInMessage(others, member);
    if (message) conflicts.push({ field: "members", index, message });
  });
  const name = resolveTeamName(entry.members, entry.name, others.map((t) => t.name));
  if (name && others.some((t) => sameName(t.name, name))) {
    conflicts.push({ field: "name", message: `${name} is taken. Pick another name.` });
  }
  return conflicts;
}

/**
 * The colour asked for when it's free, otherwise the first free one. Colours
 * are cosmetic: two people picking the same one at the same moment should
 * never make a sign-up fail.
 */
export function pickColor(wanted: TeamColor | undefined, others: Array<Pick<Team, "color">>): TeamColor {
  const used = new Set(others.map((t) => t.color));
  if (wanted && !used.has(wanted)) return wanted;
  return TEAM_COLORS.find((c) => !used.has(c)) ?? wanted ?? TEAM_COLORS[0];
}

/** Turns an entry into a team that fits in next to `others`: unique name, monogram and colour. */
export function rosterTeam(entry: TeamEntry, others: Team[], identity: Pick<Team, "id" | "seed">): Team {
  const members = entry.members.map((m) => m.trim()).filter(Boolean);
  const name = resolveTeamName(members, entry.name, others.map((t) => t.name));
  return {
    ...identity,
    name,
    shortName: uniqueShortName(name, others.map((t) => t.shortName)),
    color: pickColor(entry.color, others),
    members,
  };
}

/** Sign-up order is the seed, the final tiebreaker; withdrawals leave gaps, which is fine. */
export function nextSeed(teams: Array<Pick<Team, "seed">>): number {
  return teams.reduce((max, t) => Math.max(max, t.seed), 0) + 1;
}

export function sameTeamEntry(a: Team, b: Team): boolean {
  return (
    a.name === b.name &&
    a.shortName === b.shortName &&
    a.color === b.color &&
    a.members.length === b.members.length &&
    a.members.every((m, i) => m === b.members[i])
  );
}
