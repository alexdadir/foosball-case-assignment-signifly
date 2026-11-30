import { describe, expect, it } from "vitest";
import { involves } from "@/domain";
import { makeMatches, makeSnapshot, makeTeams, play } from "@/domain/test-helpers";
import { buildCelebration, isCurrent, reportingTeam } from "./celebration";

function setup() {
  const teams = makeTeams(["A", "B", "C", "D"]);
  const matches = makeMatches(teams);
  /** The A–B fixture as it stands before it's played, whichever side is home. */
  const unplayedAB = () => structuredClone(matches.find((m) => involves(m, "A") && involves(m, "B"))!);
  return { teams, matches, unplayedAB };
}

describe("reportingTeam", () => {
  it("goes by the name the report was signed with, case and spaces aside", () => {
    const { teams, matches } = setup();
    const match = matches.find((m) => m.homeTeamId === "A")!;
    const away = teams.find((t) => t.id === match.awayTeamId)!;
    expect(reportingTeam(match, teams, `  ${away.members[0].toUpperCase()} `, null)?.id).toBe(away.id);
  });

  it("falls back to the player picked on this device", () => {
    const { teams, matches } = setup();
    const match = matches.find((m) => m.homeTeamId === "A")!;
    expect(reportingTeam(match, teams, "Scorekeeper", "A")?.id).toBe("A");
  });

  it("is nobody for a spectator, or a player from another match", () => {
    const { teams, unplayedAB } = setup();
    const match = unplayedAB();
    expect(reportingTeam(match, teams, "Someone", null)).toBeNull();
    expect(reportingTeam(match, teams, "C 1", "C")).toBeNull();
  });
});

describe("buildCelebration", () => {
  it("celebrates a first report from a player in the match", () => {
    const { teams, matches, unplayedAB } = setup();
    const before = unplayedAB();
    play(matches, "A", "B", 10, 4);

    const celebration = buildCelebration(makeSnapshot(teams, matches), { match: before, actor: "A 1", myTeamId: null });
    expect(celebration).toMatchObject({ team: { id: "A" }, opponent: { id: "B" }, insight: { outcome: "win" } });
    expect(celebration!.copy.headline).toBe("What a start.");
  });

  it("gives the losing side its own words", () => {
    const { teams, matches, unplayedAB } = setup();
    const before = unplayedAB();
    play(matches, "A", "B", 10, 4);

    const celebration = buildCelebration(makeSnapshot(teams, matches), { match: before, actor: "B 2", myTeamId: null });
    expect(celebration?.insight.outcome).toBe("loss");
  });

  it("stays quiet for corrections and spectators", () => {
    const { teams, matches } = setup();
    const match = play(matches, "A", "B", 10, 4);
    const snapshot = makeSnapshot(teams, matches);

    expect(buildCelebration(snapshot, { match: structuredClone(match), actor: "A 1", myTeamId: "A" })).toBeNull();
    expect(
      buildCelebration(snapshot, { match: { ...match, result: null }, actor: "Visitor", myTeamId: null }),
    ).toBeNull();
  });
});

describe("isCurrent", () => {
  it("retires the moment once the result changes or is undone", () => {
    const { teams, matches, unplayedAB } = setup();
    const before = unplayedAB();
    const match = play(matches, "A", "B", 10, 4);
    const celebration = buildCelebration(makeSnapshot(teams, matches), { match: before, actor: "A 1", myTeamId: null })!;

    expect(isCurrent(celebration, matches)).toBe(true);
    // Optimistic undo: the result goes first, the version follows from the server.
    expect(isCurrent(celebration, matches.map((m) => (m.id === match.id ? { ...m, result: null } : m)))).toBe(false);
    expect(isCurrent(celebration, matches.map((m) => (m.id === match.id ? { ...m, version: m.version + 1 } : m)))).toBe(
      false,
    );
  });
});
