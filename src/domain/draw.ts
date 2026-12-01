import { MAX_TEAMS, MIN_TEAMS, PLAYERS_PER_TEAM } from "./registration";
import { colorForIndex, resolveTeamNames, uniqueShortNames } from "./teams";
import type { Player, Team } from "./types";

/**
 * Random teams. Players sign up on their own (or the scorekeeper types the
 * names in), then the draw shuffles the list and pairs it off. An odd count
 * leaves one player on their own: a solo team, which the format already
 * supports. Framework-free and deterministic given a random source, so the
 * preview, the tests and the server agree on the rules.
 */

/** A source of numbers in [0, 1). `Math.random` by default; tests pass a seeded one. */
export type Random = () => number;

/** How many teams a draw of `players` makes: pairs, plus a solo player when the count is odd. */
export function drawnTeamCount(players: number): number {
  return Math.ceil(players / PLAYERS_PER_TEAM);
}

/** Fisher–Yates: every order is equally likely. Never mutates its input. */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Shuffles the players and pairs them off in order. With an odd count the
 * last one plays solo; it's random who that is, like everything else.
 */
export function drawTeams<T>(players: readonly T[], random: Random = Math.random): T[][] {
  const order = shuffle(players, random);
  const teams: T[][] = [];
  for (let i = 0; i < order.length; i += PLAYERS_PER_TEAM) teams.push(order.slice(i, i + PLAYERS_PER_TEAM));
  return teams;
}

/**
 * Why a proposed draw can't be used, or null. A draw is a partition of the
 * exact list of players signed up: everyone on exactly one team, teams of
 * one or two with at most one solo, and between two and eight teams.
 */
export function drawProblem(groups: string[][], playerIds: string[]): string | null {
  if (groups.length < MIN_TEAMS) return "You need at least three players to draw two teams.";
  if (groups.length > MAX_TEAMS) return `${MAX_TEAMS} teams is the most a tournament can have.`;
  if (groups.some((g) => g.length < 1 || g.length > PLAYERS_PER_TEAM)) return "Teams have one or two players.";
  if (groups.filter((g) => g.length === 1).length > (playerIds.length % PLAYERS_PER_TEAM === 1 ? 1 : 0)) {
    return "Only an odd one out plays solo. Everyone else plays in pairs.";
  }
  const drawn = groups.flat();
  const expected = new Set(playerIds);
  if (drawn.length !== expected.size || new Set(drawn).size !== drawn.length || drawn.some((id) => !expected.has(id))) {
    return "The player list changed since the draw. Have a look, then draw again.";
  }
  return null;
}

/**
 * Turns drawn groups of players into teams: named after their players
 * ("Alex & Signe"), a unique monogram each, colours handed out in order, and
 * seeded in draw order (the final tiebreaker, so it's random too).
 */
export function teamsFromDraw(
  groups: Array<Array<Pick<Player, "name">>>,
  newId: () => string,
): Team[] {
  const members = groups.map((g) => g.map((p) => p.name.trim()));
  const names = resolveTeamNames(members.map((m) => ({ members: m })));
  const shortNames = uniqueShortNames(names);
  return members.map((m, i) => ({
    id: newId(),
    name: names[i],
    shortName: shortNames[i],
    color: colorForIndex(i),
    members: m,
    seed: i + 1,
  }));
}

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** The player already on the list under this name (case and spacing ignored). */
export function findSignedUpPlayer(players: Array<Pick<Player, "name">>, name: string) {
  if (!name.trim()) return undefined;
  return players.find((p) => normalize(p.name) === normalize(name));
}

/**
 * Splits pasted or typed text into names: one per line, or separated by
 * commas or semicolons ("Alex, Signe; Mads"). Trims, collapses spaces and
 * drops empties and repeats, keeping the first spelling.
 */
export function parseNames(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of text.split(/[\n,;\t]+/)) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return names;
}
