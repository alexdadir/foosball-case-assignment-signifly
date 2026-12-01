import { describe, expect, it } from "vitest";
import { drawnTeamCount, drawProblem, drawTeams, parseNames, shuffle, teamsFromDraw } from "./draw";

/** Deterministic PRNG so a "random" draw can be asserted on. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

const eight = ["Alex", "Signe", "Freja", "Mads", "Ida", "Oscar", "Clara", "Noah"];

describe("shuffle", () => {
  it("keeps every item exactly once and leaves the input alone", () => {
    const input = [...eight];
    const result = shuffle(input, seeded(1));
    expect([...result].sort()).toEqual([...eight].sort());
    expect(input).toEqual(eight);
  });

  it("puts every player in every position over many draws (no favourite seat)", () => {
    const random = seeded(42);
    const seen = new Map(eight.map((p) => [p, new Set<number>()]));
    for (let i = 0; i < 400; i++) shuffle(eight, random).forEach((p, at) => seen.get(p)!.add(at));
    for (const positions of seen.values()) expect(positions.size).toBe(eight.length);
  });
});

describe("drawTeams", () => {
  it("pairs everyone off", () => {
    const teams = drawTeams(eight, seeded(7));
    expect(teams).toHaveLength(4);
    expect(teams.every((t) => t.length === 2)).toBe(true);
    expect(teams.flat().sort()).toEqual([...eight].sort());
  });

  it("leaves one player solo when the count is odd", () => {
    const teams = drawTeams(eight.slice(0, 7), seeded(7));
    expect(teams.map((t) => t.length)).toEqual([2, 2, 2, 1]);
    expect(drawnTeamCount(7)).toBe(4);
  });
});

describe("drawProblem", () => {
  const ids = ["a", "b", "c", "d", "e"];

  it("accepts a fair split of exactly the listed players", () => {
    expect(drawProblem([["c", "a"], ["e", "b"], ["d"]], ids)).toBeNull();
  });

  it("refuses a draw that leaves someone out or adds a stranger", () => {
    expect(drawProblem([["a", "b"], ["c", "d"]], ids)).toMatch(/changed/);
    expect(drawProblem([["a", "b"], ["c", "d"], ["e", "x"]], [...ids, "f"])).toMatch(/changed/);
    expect(drawProblem([["a", "b"], ["c", "d"], ["e", "a"]], ids)).toMatch(/changed/);
  });

  it("only lets the odd one out play solo", () => {
    expect(drawProblem([["a"], ["b"], ["c", "d"]], ["a", "b", "c", "d"])).toMatch(/solo/);
    expect(drawProblem([["a", "b"], ["c"], ["d"], ["e"]], ids)).toMatch(/solo/);
  });

  it("needs two teams", () => {
    expect(drawProblem([["a", "b"]], ["a", "b"])).toMatch(/at least three/);
  });
});

describe("teamsFromDraw", () => {
  it("names teams after their players, with distinct monograms and colours, seeded in draw order", () => {
    let n = 0;
    const teams = teamsFromDraw(
      [[{ name: "Alex Berg" }, { name: "Signe Lund" }], [{ name: "Ada Holm" }, { name: "Sofie Dahl" }], [{ name: "Mads Kjær" }]],
      () => `t${++n}`,
    );
    expect(teams.map((t) => t.name)).toEqual(["Alex & Signe", "Ada & Sofie", "Mads"]);
    expect(new Set(teams.map((t) => t.shortName)).size).toBe(3);
    expect(new Set(teams.map((t) => t.color)).size).toBe(3);
    expect(teams.map((t) => t.seed)).toEqual([1, 2, 3]);
    expect(teams[2].members).toEqual(["Mads Kjær"]);
  });
});

describe("parseNames", () => {
  it("splits a pasted list on new lines, commas and semicolons, and tidies it", () => {
    expect(parseNames("Alex Dadi\n  Signe   Mølgaard ,Freja; ;\n\nalex dadi")).toEqual([
      "Alex Dadi",
      "Signe Mølgaard",
      "Freja",
    ]);
  });
});
