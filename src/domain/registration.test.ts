import { describe, expect, it } from "vitest";
import {
  findPlayer,
  nextSeed,
  pickColor,
  rosterConflicts,
  rosterTeam,
  signUpState,
} from "./registration";
import type { Team } from "./types";

const now = new Date("2026-12-01T10:00:00Z");

const teams: Team[] = [
  { id: "a", name: "Pixel Pushers", shortName: "PP", color: "green", members: ["Freja Holm", "Mads Kjær"], seed: 1 },
  { id: "b", name: "Ida & Oscar", shortName: "IO", color: "yellow", members: ["Ida Lund", "Oscar Berg"], seed: 3 },
];

describe("signUpState", () => {
  const open = { status: "registration" as const, registration: { closesAt: "2026-12-04T11:00:00Z", maxTeams: 4, entry: "teams" as const } };

  it("is open with spots left before the deadline", () => {
    expect(signUpState(open, 2, now)).toEqual({ open: true, spotsLeft: 2, closesAt: "2026-12-04T11:00:00Z" });
  });

  it("closes at the deadline, on the dot", () => {
    expect(signUpState(open, 2, new Date("2026-12-04T11:00:00Z"))).toEqual({ open: false, reason: "deadline" });
  });

  it("closes when every spot is taken", () => {
    expect(signUpState(open, 4, now)).toEqual({ open: false, reason: "full" });
  });

  it("stays open without a deadline while the tournament is played, until it finishes", () => {
    const noDeadline = { status: "registration" as const, registration: { closesAt: null, maxTeams: 8, entry: "teams" as const } };
    expect(signUpState(noDeadline, 0, now)).toMatchObject({ open: true, spotsLeft: 8 });
    expect(signUpState({ ...noDeadline, status: "active" }, 3, now)).toMatchObject({ open: true, spotsLeft: 5 });
    expect(signUpState({ ...noDeadline, status: "finished" }, 3, now)).toEqual({ open: false, reason: "finished" });
  });

  it("is closed to players when the scorekeeper entered the teams and never opened sign-ups", () => {
    expect(signUpState({ status: "active", registration: null }, 3, now)).toEqual({ open: false, reason: "closed" });
    expect(signUpState({ status: "registration", registration: null }, 0, now)).toMatchObject({ open: true });
  });
});

describe("roster rules", () => {
  it("finds a player regardless of case and spacing", () => {
    expect(findPlayer(teams, "  ida   LUND ")?.id).toBe("b");
    expect(findPlayer(teams, "Ida")).toBeUndefined();
    expect(findPlayer(teams, " ")).toBeUndefined();
  });

  it("names the team a player is already on", () => {
    expect(rosterConflicts({ members: ["Alex Dadi", "oscar  berg"] }, teams)).toEqual([
      { field: "members", index: 1, message: "Oscar Berg is already in, on Ida & Oscar." },
    ]);
  });

  it("won't let two teams share a name, players' names included", () => {
    expect(rosterConflicts({ name: "pixel pushers", members: ["Alex Dadi"] }, teams)).toEqual([
      { field: "name", message: "pixel pushers is taken. Pick another name." },
    ]);
    // "Ida & Oscar" is taken, so a blank name falls back to full names and passes.
    expect(rosterConflicts({ name: "", members: ["Ida Holm", "Oscar Vang"] }, teams)).toEqual([]);
  });

  it("keeps a wanted colour when free and quietly picks another when not", () => {
    expect(pickColor("pink", teams)).toBe("pink");
    expect(pickColor("green", teams)).toBe("orange");
  });

  it("builds a team that fits next to the others", () => {
    const team = rosterTeam({ name: "", members: [" Alex Dadi ", "Signe Mølgaard"], color: "green" }, teams, {
      id: "c",
      seed: nextSeed(teams),
    });
    expect(team).toEqual({
      id: "c",
      seed: 4,
      name: "Alex & Signe",
      shortName: "AS",
      color: "orange",
      members: ["Alex Dadi", "Signe Mølgaard"],
    });
  });
});
