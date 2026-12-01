import { randomUUID } from "node:crypto";
import {
  colorForIndex,
  generateFixtures,
  resolveTeamNames,
  uniqueShortNames,
  type AuditEvent,
  type Match,
  type Team,
  type TeamColor,
} from "@/domain";
import { hashPin } from "./auth/pin";
import type { NewTournament } from "./repositories/tournament-repository";

/** Demo PIN for every seeded tournament (documented in the README). */
export const DEMO_PIN = "1234";
export const DEMO_SLUGS = [
  "autumn-cup-2026",
  "friday-bar-showdown",
  "summer-slam-2026",
  "winter-cup-2026",
  "lunch-shuffle",
];

/** `name: ""` means the team never picked one, so it goes by its players' names. */
type SeedTeam = { name: string; members: string[]; strength: number };

const AUTUMN_TEAMS: SeedTeam[] = [
  { name: "Pixel Pushers", members: ["Freja Holm", "Mads Kjær"], strength: 0.85 },
  { name: "", members: ["Ida Lund", "Oscar Berg"], strength: 0.7 },
  { name: "", members: ["Sofie Dahl", "Emil Riis"], strength: 0.72 },
  { name: "", members: ["Clara Bech", "Noah Vang"], strength: 0.5 },
  { name: "Dark Mode", members: ["Alma Krogh", "Viktor Lind"], strength: 0.6 },
  { name: "", members: ["Asta Juhl", "Carl Moos"], strength: 0.45 },
  { name: "", members: ["Ella Brix", "Felix Ravn"], strength: 0.35 },
  { name: "", members: ["Nora Skov", "Theo Bang"], strength: 0.55 },
];

const SUMMER_TEAMS: SeedTeam[] = [
  { name: "Ctrl Alt Defeat", members: ["Liv Aagaard", "Anton Friis"], strength: 0.8 },
  { name: "", members: ["Maja Thorsen"], strength: 0.6 },
  { name: "", members: ["Karla Winther", "Elias Hald"], strength: 0.55 },
  { name: "", members: ["Agnes Bro", "Lukas Storm"], strength: 0.4 },
  { name: "", members: ["Vera Kirk", "Johan Ravnsborg"], strength: 0.5 },
];

const BRIEF_TEAMS: SeedTeam[] = [
  { name: "", members: ["Signe Mølgaard", "Rasmus Lykke"], strength: 0.5 },
  { name: "Bar Raisers", members: ["Julie Fogh", "Aksel Wulff"], strength: 0.5 },
  { name: "", members: ["Ellen Hjort", "Malthe Skou"], strength: 0.5 },
];

const SCOREKEEPERS = [
  { actor: "Freja", device: "iPhone · Safari" },
  { actor: "Oscar", device: "Android phone · Chrome" },
  { actor: "Liv", device: "Mac · Chrome" },
];

/** Deterministic PRNG so the demo looks the same on every boot. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTournament(opts: {
  name: string;
  slug: string;
  teams: SeedTeam[];
  playCount: number;
  status: "active" | "finished";
  createdAt: Date;
  lastPlayedAt: Date;
  rngSeed: number;
  correctOne?: boolean;
}): NewTournament {
  const rand = mulberry32(opts.rngSeed);
  const tournamentId = randomUUID();
  const names = resolveTeamNames(opts.teams);
  const shortNames = uniqueShortNames(names);
  const teams: Team[] = opts.teams.map((t, i) => ({
    id: randomUUID(),
    name: names[i],
    shortName: shortNames[i],
    color: colorForIndex(i),
    members: t.members,
    seed: i + 1,
  }));
  const strength = new Map(teams.map((t, i) => [t.id, opts.teams[i].strength]));

  const matches: Match[] = generateFixtures(teams.map((t) => t.id)).map((f) => ({
    ...f,
    id: randomUUID(),
    result: null,
    version: 1,
    editCount: 0,
  }));

  const audit: AuditEvent[] = [];
  const spacingMs = 2.6 * 60 * 60 * 1000;
  matches.slice(0, opts.playCount).forEach((match, i) => {
    const home = strength.get(match.homeTeamId)!;
    const away = strength.get(match.awayTeamId)!;
    const homeWins = rand() < home / (home + away);
    const loserGoals = Math.floor(rand() * 10);
    const playedAt = new Date(
      opts.lastPlayedAt.getTime() - (opts.playCount - 1 - i) * spacingMs,
    ).toISOString();
    match.result = {
      homeScore: homeWins ? 10 : loserGoals,
      awayScore: homeWins ? loserGoals : 10,
      playedAt,
    };
    match.version = 2;
    const keeper = SCOREKEEPERS[i % SCOREKEEPERS.length];
    audit.push({
      id: randomUUID(),
      tournamentId,
      matchId: match.id,
      type: "recorded",
      before: null,
      after: match.result,
      reason: null,
      actor: keeper.actor,
      device: keeper.device,
      at: playedAt,
    });
  });

  // One honest mistake, corrected — shows "Edited · view history" in the demo.
  if (opts.correctOne && opts.playCount > 3) {
    const match = matches[2];
    const original = match.result!;
    const swapped = { ...original, homeScore: original.awayScore, awayScore: original.homeScore };
    audit.find((a) => a.matchId === match.id)!.after = swapped;
    audit.push({
      id: randomUUID(),
      tournamentId,
      matchId: match.id,
      type: "corrected",
      before: swapped,
      after: original,
      reason: "Wrong winner",
      actor: "Ida",
      device: "iPhone · Safari",
      at: new Date(new Date(original.playedAt).getTime() + 4 * 60 * 1000).toISOString(),
    });
    match.version = 3;
    match.editCount = 1;
  }

  if (opts.status === "finished") {
    audit.push({
      id: randomUUID(),
      tournamentId,
      matchId: null,
      type: "finished",
      before: null,
      after: null,
      reason: null,
      actor: "Liv",
      device: "Mac · Chrome",
      at: new Date(opts.lastPlayedAt.getTime() + 10 * 60 * 1000).toISOString(),
    });
  }

  return {
    tournament: {
      id: tournamentId,
      slug: opts.slug,
      name: opts.name,
      status: opts.status,
      format: { targetScore: 10, legs: 1, pointsForWin: 3 },
      registration: null,
      createdAt: opts.createdAt.toISOString(),
      version: 1 + audit.length,
    },
    pinHash: hashPin(DEMO_PIN),
    teams,
    matches,
    audit: audit.sort((a, b) => a.at.localeCompare(b.at)),
  };
}

/** Signed up so far for the Winter Cup, in sign-up order. */
const WINTER_SIGN_UPS: Array<{ name: string; members: string[]; color: TeamColor; actor: string; device: string }> = [
  { name: "", members: ["Mathilde Krog", "Jonas Ebbesen"], color: "coral", actor: "Mathilde Krog", device: "Mac · Chrome" },
  { name: "", members: ["Alberte Nyholm", "Kasper Bjerre"], color: "sky", actor: "Alberte Nyholm", device: "iPhone · Safari" },
  { name: "Spin Doctors", members: ["Frida Lauridsen", "William Thygesen"], color: "lavender", actor: "William Thygesen", device: "Android phone · Chrome" },
  { name: "", members: ["Selma Wied"], color: "yellow", actor: "Selma Wied", device: "iPhone · Safari" },
  { name: "", members: ["Ellinor Bach", "Magnus Krarup"], color: "mint", actor: "Magnus Krarup", device: "Mac · Safari" },
];

/** A tournament still taking sign-ups: five teams in, three spots left, closing in a few days. */
function buildSignUps(now: Date): NewTournament {
  const tournamentId = randomUUID();
  const names = resolveTeamNames(WINTER_SIGN_UPS);
  const shortNames = uniqueShortNames(names);
  const hour = 60 * 60 * 1000;
  const teams: Team[] = WINTER_SIGN_UPS.map((t, i) => ({
    id: randomUUID(),
    name: names[i],
    shortName: shortNames[i],
    color: t.color,
    members: t.members,
    seed: i + 1,
  }));
  const audit: AuditEvent[] = WINTER_SIGN_UPS.map((t, i) => ({
    id: randomUUID(),
    tournamentId,
    matchId: null,
    type: "registered",
    before: null,
    after: null,
    reason: names[i],
    actor: t.actor,
    device: t.device,
    at: new Date(now.getTime() - (26 - i * 5.5) * hour).toISOString(),
  }));
  const closesAt = new Date(now.getTime() + 3 * 24 * hour);
  closesAt.setMinutes(0, 0, 0);
  return {
    tournament: {
      id: tournamentId,
      slug: "winter-cup-2026",
      name: "Winter Cup 2026",
      status: "registration",
      format: { targetScore: 10, legs: 1, pointsForWin: 3 },
      registration: { closesAt: closesAt.toISOString(), maxTeams: 8, entry: "teams" },
      createdAt: new Date(now.getTime() - 28 * hour).toISOString(),
      version: 1 + audit.length,
    },
    pinHash: hashPin(DEMO_PIN),
    teams,
    matches: [],
    audit,
  };
}

/** On the list for the Lunch Shuffle so far, in sign-up order. */
const SHUFFLE_PLAYERS: Array<{ name: string; device: string }> = [
  { name: "Laura Kjeldsen", device: "Mac · Chrome" },
  { name: "Benjamin Holt", device: "iPhone · Safari" },
  { name: "Silje Damgaard", device: "Android phone · Chrome" },
  { name: "Tobias Wendt", device: "iPhone · Safari" },
  { name: "Ingrid Saxe", device: "Mac · Safari" },
  { name: "Victor Lundgaard", device: "iPhone · Safari" },
  { name: "Esther Moll", device: "Mac · Chrome" },
];

/** Random teams: seven players signed up on their own, waiting for the scorekeeper to draw the teams. */
function buildDraw(now: Date): NewTournament {
  const tournamentId = randomUUID();
  const minute = 60 * 1000;
  const players = SHUFFLE_PLAYERS.map((p, i) => ({ id: randomUUID(), name: p.name, seed: i + 1 }));
  const audit: AuditEvent[] = SHUFFLE_PLAYERS.map((p, i) => ({
    id: randomUUID(),
    tournamentId,
    matchId: null,
    type: "joined",
    before: null,
    after: null,
    reason: p.name,
    actor: p.name,
    device: p.device,
    at: new Date(now.getTime() - (95 - i * 12) * minute).toISOString(),
  }));
  const closesAt = new Date(now.getTime() + 26 * 60 * minute);
  closesAt.setMinutes(0, 0, 0);
  return {
    tournament: {
      id: tournamentId,
      slug: "lunch-shuffle",
      name: "Lunch Shuffle",
      status: "registration",
      format: { targetScore: 5, legs: 1, pointsForWin: 3 },
      registration: { closesAt: closesAt.toISOString(), maxTeams: 4, entry: "players" },
      createdAt: new Date(now.getTime() - 2 * 60 * minute).toISOString(),
      version: 1 + audit.length,
    },
    pinHash: hashPin(DEMO_PIN),
    teams: [],
    matches: [],
    players,
    audit,
  };
}

export function buildSeed(now = new Date()): NewTournament[] {
  const day = 24 * 60 * 60 * 1000;
  return [
    buildTournament({
      name: "Autumn Cup 2026",
      slug: "autumn-cup-2026",
      teams: AUTUMN_TEAMS,
      playCount: 17,
      status: "active",
      createdAt: new Date(now.getTime() - 4 * day),
      lastPlayedAt: new Date(now.getTime() - 25 * 60 * 1000),
      rngSeed: 2026,
      correctOne: true,
    }),
    buildTournament({
      name: "Friday Bar Showdown",
      slug: "friday-bar-showdown",
      teams: BRIEF_TEAMS,
      playCount: 0,
      status: "active",
      createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      lastPlayedAt: now,
      rngSeed: 7,
    }),
    buildTournament({
      name: "Summer Slam 2026",
      slug: "summer-slam-2026",
      teams: SUMMER_TEAMS,
      playCount: 10,
      status: "finished",
      createdAt: new Date(now.getTime() - 120 * day),
      lastPlayedAt: new Date(now.getTime() - 110 * day),
      rngSeed: 42,
    }),
    buildSignUps(now),
    buildDraw(now),
  ];
}
