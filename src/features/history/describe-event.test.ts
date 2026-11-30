import { describe, expect, it } from "vitest";
import type { AuditEvent, TournamentSnapshot } from "@/domain";
import { signature } from "./describe-event";

const snapshot: TournamentSnapshot = {
  tournament: {
    id: "t1",
    slug: "cup",
    name: "Cup",
    status: "active",
    format: { targetScore: 10, legs: 1, pointsForWin: 3 },
    registration: null,
    createdAt: "2026-11-27T10:00:00Z",
    version: 1,
  },
  teams: [
    { id: "a", name: "Pixel Pushers", shortName: "PP", color: "green", members: ["Freja Holm", "Alex Berg"], seed: 1 },
    { id: "b", name: "Merge Conflict", shortName: "MC", color: "yellow", members: ["Ida Lund", "Alex Vang"], seed: 2 },
  ],
  matches: [],
};

const baseEvent: AuditEvent = {
  id: "e1",
  tournamentId: "t1",
  matchId: null,
  type: "recorded",
  before: null,
  after: null,
  reason: null,
  actor: null,
  device: "iPhone · Safari",
  at: "2026-11-27T10:00:00Z",
};

describe("signature", () => {
  it("matches exact full player names to their team", () => {
    expect(signature({ ...baseEvent, actor: "Freja Holm" }, snapshot)).toBe(
      "by Freja Holm (Pixel Pushers) · iPhone · Safari",
    );
  });

  it("matches an unambiguous first name to its team", () => {
    expect(signature({ ...baseEvent, actor: "Freja" }, snapshot)).toBe("by Freja (Pixel Pushers) · iPhone · Safari");
    expect(signature({ ...baseEvent, actor: "ida" }, snapshot)).toBe("by ida (Merge Conflict) · iPhone · Safari");
  });

  it("does not guess a team when a first name is shared across teams", () => {
    expect(signature({ ...baseEvent, actor: "Alex" }, snapshot)).toBe("by Alex · iPhone · Safari");
  });
});
