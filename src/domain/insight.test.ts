import { describe, expect, it } from "vitest";
import { resultInsight } from "./insight";
import { makeMatches, makeSnapshot, makeTeams, play } from "./test-helpers";

describe("resultInsight", () => {
  it("counts a winning streak that ends with this match", () => {
    const teams = makeTeams(["A", "B", "C", "D", "E"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 4);
    play(matches, "A", "C", 10, 6);
    const third = play(matches, "A", "D", 10, 9);

    const insight = resultInsight(makeSnapshot(teams, matches), third.id, "A")!;
    expect(insight).toMatchObject({ outcome: "win", streak: 3, endedStreak: 0, played: 3, won: 3, lost: 0 });
    expect(insight.form).toEqual(["win", "win", "win"]);
  });

  it("reports the run a result just ended", () => {
    const teams = makeTeams(["A", "B", "C", "D", "E"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 3, 10);
    play(matches, "A", "C", 5, 10);
    const comeback = play(matches, "A", "D", 10, 8);
    const slip = play(matches, "A", "E", 7, 10);

    const snapshot = makeSnapshot(teams, matches);
    expect(resultInsight(snapshot, comeback.id, "A")).toMatchObject({ outcome: "win", streak: 1, endedStreak: 2 });
    expect(resultInsight(snapshot, slip.id, "A")).toMatchObject({ outcome: "loss", streak: 1, endedStreak: 1 });
  });

  it("looks at the streak as it stood after this match, not after later ones", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 1);
    const second = play(matches, "A", "C", 10, 2);
    play(matches, "A", "D", 0, 10);

    expect(resultInsight(makeSnapshot(teams, matches), second.id, "A")).toMatchObject({
      streak: 2,
      form: ["win", "win"],
    });
  });

  it("reads the score from the team's side, home or away", () => {
    const teams = makeTeams(["A", "B"]);
    const matches = makeMatches(teams);
    const match = play(matches, "B", "A", 10, 7);
    const snapshot = makeSnapshot(teams, matches);

    expect(resultInsight(snapshot, match.id, "A")).toMatchObject({
      outcome: "loss",
      goalsFor: 7,
      goalsAgainst: 10,
      opponentId: "B",
    });
    expect(resultInsight(snapshot, match.id, "B")).toMatchObject({ outcome: "win", goalsFor: 10, goalsAgainst: 7 });
  });

  it("tracks the rank before and after, with no 'before' for a team's first match", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    const opener = play(matches, "B", "C", 10, 2);
    play(matches, "A", "D", 10, 9);
    const climb = play(matches, "D", "B", 10, 0);

    const snapshot = makeSnapshot(teams, matches);
    expect(resultInsight(snapshot, opener.id, "B")).toMatchObject({ previousRank: null, rank: 1 });
    // D sat 3rd on 0 points (a better goal difference than C). Beating B 10–0 puts
    // A, B and D level on 3, and D's goal difference takes it to the top.
    expect(resultInsight(snapshot, climb.id, "D")).toMatchObject({ previousRank: 3, rank: 1 });
  });

  it("knows when the team just beat the leader", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "B", "C", 10, 2); // B alone on top
    const upset = play(matches, "A", "B", 10, 8);

    const insight = resultInsight(makeSnapshot(teams, matches), upset.id, "A")!;
    expect(insight.opponentWasLeader).toBe(true);
  });

  it("does not call a shared lead 'the leader'", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "B", "C", 10, 5);
    play(matches, "D", "A", 10, 5); // B and D level on everything
    const match = play(matches, "A", "B", 10, 8);

    expect(resultInsight(makeSnapshot(teams, matches), match.id, "A")!.opponentWasLeader).toBe(false);
  });

  it("flags the result that settles the title — and only that one", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    const first = play(matches, "A", "B", 10, 2);
    const decider = play(matches, "A", "C", 10, 2); // A on 6; B and C can reach 3 at most
    const after = play(matches, "B", "C", 10, 2);

    const snapshot = makeSnapshot(teams, matches);
    expect(resultInsight(snapshot, first.id, "A")!.clinched).toBe(false);
    expect(resultInsight(snapshot, decider.id, "A")!.clinched).toBe(true);
    expect(resultInsight(snapshot, after.id, "B")!.clinched).toBe(false);
  });

  it("points to the team's next match", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    const match = play(matches, "A", "B", 10, 2);

    const insight = resultInsight(makeSnapshot(teams, matches), match.id, "A")!;
    expect(insight.next).not.toBeNull();
    const next = matches.find((m) => m.id === insight.next!.matchId)!;
    expect([next.homeTeamId, next.awayTeamId]).toContain("A");
    expect(insight.next!.opponentId).not.toBe("A");
  });

  it("has nothing next once the team has played everyone", () => {
    const teams = makeTeams(["A", "B"]);
    const matches = makeMatches(teams);
    const match = play(matches, "A", "B", 10, 2);
    expect(resultInsight(makeSnapshot(teams, matches), match.id, "A")!.next).toBeNull();
  });

  it("returns null for an unplayed match or a team that wasn't in it", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    const played = play(matches, "A", "B", 10, 2);
    const unplayed = matches.find((m) => !m.result)!;

    const snapshot = makeSnapshot(teams, matches);
    expect(resultInsight(snapshot, unplayed.id, unplayed.homeTeamId)).toBeNull();
    expect(resultInsight(snapshot, played.id, "C")).toBeNull();
  });
});
