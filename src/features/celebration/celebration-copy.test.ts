import { describe, expect, it } from "vitest";
import type { ResultInsight } from "@/domain";
import { celebrationCopy, ordinal, type CopyContext } from "./celebration-copy";

const ctx: CopyContext = {
  teamName: "Pixel Pushers",
  opponentName: "Byte Me",
  nextOpponentName: "Kerning",
  matchOrder: 7,
  targetScore: 10,
  seed: "m7:2",
};

/** A plain mid-table win: nothing remarkable, so the copy falls back to a generic line. */
function insight(overrides: Partial<ResultInsight> = {}): ResultInsight {
  return {
    matchId: "m7",
    teamId: "pp",
    opponentId: "bm",
    outcome: "win",
    goalsFor: 10,
    goalsAgainst: 5,
    streak: 1,
    endedStreak: 1,
    played: 3,
    won: 2,
    lost: 1,
    form: ["win", "loss", "win"],
    rank: 3,
    sharedRank: false,
    previousRank: 3,
    opponentWasLeader: false,
    clinched: false,
    next: { matchId: "m9", opponentId: "ke", ahead: 2 },
    ...overrides,
  };
}

const loss = (overrides: Partial<ResultInsight> = {}) =>
  insight({ outcome: "loss", goalsFor: 5, goalsAgainst: 10, won: 1, lost: 2, ...overrides });

describe("celebrationCopy — wins", () => {
  it("calls out a streak: two in a row", () => {
    const copy = celebrationCopy(insight({ streak: 2, endedStreak: 0 }), ctx);
    expect(copy.headline).toBe("On a streak.");
    expect(copy.message).toBe("Two in a row. Keep it rolling.");
  });

  it("escalates with longer streaks", () => {
    const headline = (streak: number) => celebrationCopy(insight({ streak, endedStreak: 0 }), ctx).headline;
    expect(headline(3)).toBe("Hat-trick.");
    expect(headline(4)).toBe("Unstoppable.");
    expect(headline(6)).toBe("On fire.");
    expect(celebrationCopy(insight({ streak: 6, endedStreak: 0 }), ctx).message).toMatch(/^Six wins in a row/);
  });

  it("puts settling the title above everything else", () => {
    const copy = celebrationCopy(insight({ clinched: true, streak: 4, rank: 1 }), ctx);
    expect(copy.headline).toBe("Champions.");
    expect(copy.highlights).toContain("4 in a row");
    expect(copy.highlights).not.toContain("Top of the table");
  });

  it("celebrates snapping a losing run", () => {
    const copy = celebrationCopy(insight({ endedStreak: 3 }), ctx);
    expect(copy.headline).toBe("Back on track.");
    expect(copy.message).toMatch(/three losses/);
  });

  it("knows a clean sheet and a one-goal thriller", () => {
    expect(celebrationCopy(insight({ goalsAgainst: 0 }), ctx).headline).toBe("Clean sheet.");
    expect(celebrationCopy(insight({ goalsAgainst: 9 }), ctx).headline).toBe("Down to the wire.");
  });

  it("falls back to a stable, friendly line when nothing stands out", () => {
    const first = celebrationCopy(insight(), ctx);
    expect(first.headline).toMatch(/\.$/);
    expect(celebrationCopy(insight(), ctx)).toEqual(first);
    const headlines = new Set(["a", "b", "c", "d", "e", "f"].map((seed) => celebrationCopy(insight(), { ...ctx, seed }).headline));
    expect(headlines.size).toBeGreaterThan(1);
  });

  it("lists the climb and doesn't repeat the headline's fact as a chip", () => {
    const copy = celebrationCopy(insight({ goalsAgainst: 0, rank: 2, previousRank: 4 }), ctx);
    expect(copy.headline).toBe("Clean sheet.");
    expect(copy.highlights).toEqual(["Up to 2nd"]);
  });

  it("caps the chips at three", () => {
    const copy = celebrationCopy(
      insight({ streak: 3, endedStreak: 0, lost: 0, won: 3, rank: 1, opponentWasLeader: true, goalsAgainst: 0 }),
      ctx,
    );
    expect(copy.highlights).toHaveLength(3);
  });
});

describe("celebrationCopy — losses", () => {
  it("encourages, and never mentions dropping down the table", () => {
    const copy = celebrationCopy(loss({ rank: 5, previousRank: 3 }), ctx);
    expect(["Better luck next time.", "Hey, next time.", "Chin up.", "You'll get them next time."]).toContain(
      copy.headline,
    );
    expect(copy.highlights).toEqual([]);
    expect(JSON.stringify(copy)).not.toMatch(/5th|dropped|down to/i);
  });

  it("is kind about the end of a winning run", () => {
    const copy = celebrationCopy(loss({ endedStreak: 3 }), ctx);
    expect(copy.headline).toBe("Hey, it happens.");
    expect(copy.message).toMatch(/three-game winning run/);
  });

  it("keeps spirits up when you're still top", () => {
    const copy = celebrationCopy(loss({ rank: 1 }), ctx);
    expect(copy.headline).toBe("Still on top.");
    expect(copy.highlights).toEqual([]);
  });

  it("calls a one-goal loss close", () => {
    expect(celebrationCopy(loss({ goalsFor: 9 }), ctx).headline).toBe("So close.");
  });

  it("offers the next match as the chance to bounce back", () => {
    expect(celebrationCopy(loss(), ctx).nextUp).toBe("Bounce back against Kerning, in 2 matches.");
    expect(celebrationCopy(loss({ next: { matchId: "m8", opponentId: "ke", ahead: 0 } }), ctx).nextUp).toBe(
      "Bounce back right away: you're on next, against Kerning.",
    );
  });
});

describe("celebrationCopy — what's next", () => {
  it("says when you play again", () => {
    expect(celebrationCopy(insight(), ctx).nextUp).toBe("Next up: Kerning, in 2 matches.");
    expect(celebrationCopy(insight({ next: { matchId: "m8", opponentId: "ke", ahead: 1 } }), ctx).nextUp).toBe(
      "Next up: Kerning, after one more match.",
    );
  });

  it("signs off after the last match", () => {
    const done = { next: null };
    expect(celebrationCopy(insight(done), { ...ctx, nextOpponentName: null }).nextUp).toMatch(/last match/);
  });
});

describe("ordinal", () => {
  it("handles the teens", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
    ]);
  });
});
