import type { Match } from "./types";

type Pairing = Pick<Match, "homeTeamId" | "awayTeamId">;

/**
 * A team joins a tournament that is already being played. Everyone still
 * plays everyone: the newcomer gets one fixture against every team (per
 * leg), and nothing that has been played changes.
 *
 * The new fixtures are woven into the matches still to play rather than
 * tacked on at the end, so the newcomer starts soon and doesn't play its
 * whole schedule back to back. The match that's up next stays next (those
 * players may already be at the table), and played matches keep their
 * numbers.
 *
 * Returns every match, renumbered `1..N` in play order.
 */
export function addLateFixtures(
  matches: Match[],
  newTeamId: string,
  opponentIds: string[],
  legs: 1 | 2,
  newId: () => string,
): Match[] {
  const ordered = [...matches].sort((a, b) => a.order - b.order);
  const upcoming = ordered.filter((m) => !m.result);
  const woven = weave(upcoming, lateFixtures(ordered, newTeamId, opponentIds, legs, newId), newTeamId);

  // Played matches hold their slots; the woven queue fills the open ones, then runs on past the end.
  const queue = [...woven];
  const next = ordered.map((m) => (m.result ? m : queue.shift()!));
  return [...next, ...queue].map((m, i) => (m.order === i + 1 ? m : { ...m, order: i + 1 }));
}

/** The newcomer against each opponent, alternating home and away; leg 2 mirrors leg 1. */
function lateFixtures(
  matches: Match[],
  newTeamId: string,
  opponentIds: string[],
  legs: 1 | 2,
  newId: () => string,
): Match[] {
  const lastRound = matches.reduce((max, m) => Math.max(max, m.round), 0);
  const firstLeg = opponentIds.map((opponent, i) =>
    i % 2 === 0 ? { homeTeamId: newTeamId, awayTeamId: opponent } : { homeTeamId: opponent, awayTeamId: newTeamId },
  );
  const pairings: Array<Pairing & { leg: 1 | 2 }> = [
    ...firstLeg.map((p) => ({ ...p, leg: 1 as const })),
    ...(legs === 2 ? firstLeg.map((p) => ({ homeTeamId: p.awayTeamId, awayTeamId: p.homeTeamId, leg: 2 as const })) : []),
  ];
  return pairings.map((p, i) => ({
    ...p,
    id: newId(),
    // Each newcomer fixture is its own round: only the order decides when it's played.
    round: lastRound + i + 1,
    order: 0,
    result: null,
    version: 1,
    editCount: 0,
  }));
}

/**
 * Spreads the new fixtures evenly through the queue, from the second slot
 * on. At each slot it prefers an opponent that isn't playing right before or
 * right after, so nobody gets two games in a row when it can be avoided.
 */
function weave(upcoming: Match[], added: Match[], newTeamId: string): Match[] {
  if (added.length === 0) return upcoming;
  const queue = [...upcoming];
  const pending = [...added];
  const start = queue.length > 0 ? 1 : 0;
  const spacing = Math.max(1, (queue.length + added.length - start) / added.length);
  let nextAt = start;
  const woven: Match[] = [];

  while (queue.length || pending.length) {
    const takeNew = pending.length > 0 && (queue.length === 0 || woven.length >= nextAt);
    if (!takeNew) {
      woven.push(queue.shift()!);
      continue;
    }
    const busy = new Set([...teamsOf(woven.at(-1)), ...teamsOf(queue[0])]);
    // Leg 1 before leg 2, then the first opponent who gets a breather. (The
    // newcomer is in every new fixture; the spacing gives it its breather.)
    const leg = pending[0].leg;
    const opponent = (m: Pairing) => (m.homeTeamId === newTeamId ? m.awayTeamId : m.homeTeamId);
    const rested = pending.findIndex((m) => m.leg === leg && !busy.has(opponent(m)));
    if (rested === -1 && queue.length >= pending.length) {
      // Nobody left has a breather here: play one more match first and try
      // again, as long as that doesn't squeeze the newcomer's games together.
      woven.push(queue.shift()!);
      continue;
    }
    woven.push(pending.splice(Math.max(0, rested), 1)[0]);
    // At least one other match before the newcomer plays again.
    nextAt = Math.max(nextAt + spacing, woven.length + 1);
  }
  return woven;
}

const teamsOf = (match: Pairing | undefined) => (match ? [match.homeTeamId, match.awayTeamId] : []);

