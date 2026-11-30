import type { ResultInsight } from "@/domain";

/**
 * The words for a celebration, picked from the facts in a `ResultInsight`.
 *
 * The most remarkable fact wins the headline (a title beats a streak beats a
 * clean sheet), the rest become highlight chips. When nothing stands out, a
 * variant is picked from a small pool — seeded, so the same result always
 * reads the same and tests stay deterministic.
 *
 * Voice: short, confident, a little playful (docs/STRATEGY.md § Voice).
 * Losses only ever get encouragement: no "down to 5th", no rubbing it in.
 */
export type CelebrationCopy = {
  kicker: string;
  headline: string;
  message: string;
  /** Short facts shown as chips, most interesting first. At most three. */
  highlights: string[];
  /** What's next for the team — or a sign-off when they've played everyone. */
  nextUp: string;
};

export type CopyContext = {
  teamName: string;
  opponentName: string;
  nextOpponentName: string | null;
  matchOrder: number;
  targetScore: number;
  /** Picks between equally good lines; use something stable per result. */
  seed: string;
};

/** Why a line was chosen — so the same fact doesn't also show up as a chip. */
type Reason =
  | "clinched"
  | "streak"
  | "comeback"
  | "giant_killer"
  | "first_win"
  | "clean_sheet"
  | "by_one"
  | "still_top"
  | "generic";

type Line = { headline: string; message: string; reason: Reason };

export function celebrationCopy(insight: ResultInsight, ctx: CopyContext): CelebrationCopy {
  const line = insight.outcome === "win" ? winLine(insight, ctx) : lossLine(insight, ctx);
  return {
    kicker: `Match #${ctx.matchOrder} · ${ctx.teamName}`,
    headline: line.headline,
    message: line.message,
    highlights: (insight.outcome === "win" ? winHighlights(insight) : lossHighlights(insight))
      .filter((h) => h.reason !== line.reason)
      .map((h) => h.label)
      .slice(0, 3),
    nextUp: nextUp(insight, ctx),
  };
}

function winLine(i: ResultInsight, ctx: CopyContext): Line {
  if (i.clinched) {
    return { headline: "Champions.", message: "Nobody can catch you now. The title is yours.", reason: "clinched" };
  }
  if (i.streak >= 2) return { ...streakLine(i.streak), reason: "streak" };
  if (i.endedStreak >= 2) {
    return {
      headline: "Back on track.",
      message: `That snaps a run of ${words(i.endedStreak)} losses. Feels good, right?`,
      reason: "comeback",
    };
  }
  if (i.opponentWasLeader) {
    return {
      headline: "Giant-killers.",
      message: `You just took down the leaders, ${ctx.opponentName}.`,
      reason: "giant_killer",
    };
  }
  if (i.played === 1) {
    return { headline: "What a start.", message: "One game, one win. Keep that energy.", reason: "first_win" };
  }
  if (i.won === 1) {
    return { headline: "First win on the board.", message: "Plenty more where that came from.", reason: "first_win" };
  }
  if (i.goalsAgainst === 0) {
    return {
      headline: "Clean sheet.",
      message: `${ctx.targetScore}–0. ${ctx.opponentName} didn't get a single one past you.`,
      reason: "clean_sheet",
    };
  }
  if (i.goalsFor - i.goalsAgainst === 1) {
    return {
      headline: "Down to the wire.",
      message: `${i.goalsFor}–${i.goalsAgainst}. Nerves of steel.`,
      reason: "by_one",
    };
  }
  return {
    ...pick(ctx.seed, [
      { headline: "Great job.", message: "Settled on the table. Bragging rights are yours." },
      { headline: "Nicely played.", message: "Another one in the bag. Enjoy it." },
      { headline: "That's how it's done.", message: "Settled on the table, fair and square." },
      { headline: "What a game.", message: "Bragging rights: claimed." },
    ]),
    reason: "generic",
  };
}

function streakLine(streak: number): Omit<Line, "reason"> {
  switch (streak) {
    case 2:
      return { headline: "On a streak.", message: "Two in a row. Keep it rolling." };
    case 3:
      return { headline: "Hat-trick.", message: "Three wins in a row. Who's going to stop you?" };
    case 4:
      return { headline: "Unstoppable.", message: "Four in a row. The table is starting to notice." };
    default:
      return { headline: "On fire.", message: `${capitalize(words(streak))} wins in a row. Legendary stuff.` };
  }
}

function lossLine(i: ResultInsight, ctx: CopyContext): Line {
  if (i.endedStreak >= 2) {
    return {
      headline: "Hey, it happens.",
      message: `That ends a ${words(i.endedStreak)}-game winning run. Time to start a new one.`,
      reason: "streak",
    };
  }
  if (i.streak >= 3) {
    return {
      headline: "Shake it off.",
      message: "A rough patch, but every run ends. Make the next one yours.",
      reason: "streak",
    };
  }
  if (i.streak === 2) {
    return { headline: "Next one's yours.", message: "Two tough ones. Reset, regroup, go again.", reason: "streak" };
  }
  if (i.rank === 1) {
    return { headline: "Still on top.", message: "One slip, and you're still leading the pack.", reason: "still_top" };
  }
  if (i.goalsAgainst - i.goalsFor === 1) {
    return {
      headline: "So close.",
      message: `${i.goalsFor}–${i.goalsAgainst}. That one could have gone either way.`,
      reason: "by_one",
    };
  }
  if (i.opponentWasLeader) {
    return {
      headline: "Tough draw.",
      message: `${ctx.opponentName} are top of the table for a reason.`,
      reason: "giant_killer",
    };
  }
  return {
    ...pick(ctx.seed, [
      { headline: "Better luck next time.", message: "Every game starts at 0–0. Go get the next one." },
      { headline: "Hey, next time.", message: "Shake hands, reset, go again." },
      { headline: "Chin up.", message: "It's a long tournament. Plenty of table left." },
      { headline: "You'll get them next time.", message: "Regroup. The table's waiting." },
    ]),
    reason: "generic",
  };
}

type Highlight = { label: string; reason: Reason };

function winHighlights(i: ResultInsight): Highlight[] {
  const highlights: Highlight[] = [];
  if (i.streak >= 2) highlights.push({ label: `${i.streak} in a row`, reason: "streak" });
  if (!i.clinched) {
    if (i.rank === 1) {
      highlights.push({ label: i.sharedRank ? "Joint top" : "Top of the table", reason: "still_top" });
    } else if (i.previousRank !== null && i.rank < i.previousRank) {
      highlights.push({ label: `Up to ${ordinal(i.rank)}`, reason: "generic" });
    }
  }
  if (i.lost === 0 && i.played >= 3) highlights.push({ label: "Unbeaten", reason: "generic" });
  if (i.opponentWasLeader) highlights.push({ label: "Beat the leaders", reason: "giant_killer" });
  if (i.goalsAgainst === 0) highlights.push({ label: "Clean sheet", reason: "clean_sheet" });
  if (i.goalsFor - i.goalsAgainst === 1) highlights.push({ label: "Won by a goal", reason: "by_one" });
  return highlights;
}

/** Only the good news: a loss never gets a "dropped to 5th" chip. */
function lossHighlights(i: ResultInsight): Highlight[] {
  if (i.rank !== 1) return [];
  return [{ label: i.sharedRank ? "Still joint top" : "Still top of the table", reason: "still_top" }];
}

function nextUp(i: ResultInsight, ctx: CopyContext): string {
  if (!i.next || !ctx.nextOpponentName) {
    return i.outcome === "win" ? "That was your last match. What a way to finish." : "That was your last match. Good games.";
  }
  const opponent = ctx.nextOpponentName;
  const when = i.next.ahead === 1 ? "after one more match" : `in ${i.next.ahead} matches`;
  if (i.outcome === "win") {
    return i.next.ahead === 0 ? `You're on again next, against ${opponent}.` : `Next up: ${opponent}, ${when}.`;
  }
  return i.next.ahead === 0
    ? `Bounce back right away: you're on next, against ${opponent}.`
    : `Bounce back against ${opponent}, ${when}.`;
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function words(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/** A stable choice from `options` for a given seed (FNV-1a). */
function pick<T>(seed: string, options: readonly T[]): T {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return options[(hash >>> 0) % options.length];
}
