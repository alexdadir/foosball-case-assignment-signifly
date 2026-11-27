import { describe, expect, it } from "vitest";
import { nextMatch, teamQueue } from "./schedule";
import { makeMatches, makeTeams, play } from "./test-helpers";

describe("teamQueue", () => {
  it("lists a team's upcoming matches with how many are ahead of each", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    const queue = teamQueue(matches, "D");

    expect(queue).toHaveLength(3);
    for (const { match, ahead } of queue) {
      expect(ahead).toBe(matches.filter((m) => m.order < match.order).length);
    }
  });

  it("skips played matches, so 'you're up next' follows the table", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    const first = nextMatch(matches)!;
    play(matches, first.homeTeamId, first.awayTeamId, 10, 4);

    const [up] = teamQueue(matches, nextMatch(matches)!.homeTeamId);
    expect(up.ahead).toBe(0);
  });
});
