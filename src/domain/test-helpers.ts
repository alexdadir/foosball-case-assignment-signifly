import { generateFixtures } from "./fixtures";
import type { Match, Team, TournamentSnapshot } from "./types";

export function makeTeams(names: string[]): Team[] {
  return names.map((name, index) => ({
    id: name,
    name,
    shortName: name.slice(0, 2).toUpperCase(),
    color: "green",
    members: [`${name} 1`, `${name} 2`],
    seed: index + 1,
  }));
}

export function makeMatches(teams: Team[], legs: 1 | 2 = 1): Match[] {
  return generateFixtures(
    teams.map((t) => t.id),
    legs,
  ).map((f, i) => ({ ...f, id: `m${i + 1}`, result: null, version: 1, editCount: 0 }));
}

let clock = 0;
/** Records `home` vs `away` as `homeScore`–`awayScore`, whichever side the fixture has them on. */
export function play(matches: Match[], home: string, away: string, homeScore: number, awayScore: number) {
  const match = matches.find(
    (m) =>
      (m.homeTeamId === home && m.awayTeamId === away) ||
      (m.homeTeamId === away && m.awayTeamId === home && !matches.some((x) => x.homeTeamId === home && x.awayTeamId === away)),
  );
  if (!match) throw new Error(`No fixture ${home} vs ${away}`);
  const flipped = match.homeTeamId !== home;
  clock += 1;
  match.result = {
    homeScore: flipped ? awayScore : homeScore,
    awayScore: flipped ? homeScore : awayScore,
    playedAt: new Date(Date.UTC(2026, 10, 27, 9, clock)).toISOString(),
  };
  return match;
}

/** Wraps teams and matches in an active, first-to-10 tournament snapshot. */
export function makeSnapshot(teams: Team[], matches: Match[]): TournamentSnapshot {
  return {
    tournament: {
      id: "t1",
      slug: "test-cup",
      name: "Test Cup",
      status: "active",
      format: { targetScore: 10, legs: 1, pointsForWin: 3 },
      registration: null,
      createdAt: new Date(Date.UTC(2026, 10, 27, 9)).toISOString(),
      version: 1,
    },
    teams,
    matches,
    players: [],
  };
}
