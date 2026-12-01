"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { drawnTeamCount, matchCount, type TournamentSnapshot } from "@/domain";
import { Button } from "@/ui/button";
import { Shuffle } from "@/ui/icons";
import { Sheet } from "@/ui/sheet";
import { DrawBoard } from "./draw-board";
import { useDraw } from "./use-draw";

/**
 * The draw, done live in front of everyone: the teams appear, "Shuffle
 * again" as often as you like, then lock them in. Locking in starts the
 * tournament. If someone signs up or drops out while the sheet is open, the
 * draw is redone with them and the sheet says so.
 */
export function DrawSheet({
  open,
  snapshot,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  snapshot: TournamentSnapshot;
  pending: boolean;
  onClose: () => void;
  onConfirm: (draw: { teams: string[][]; expectedVersion: number }) => void;
}) {
  const { tournament, players } = snapshot;
  const ordered = [...players].sort((a, b) => a.seed - b.seed);
  const draw = useDraw(ordered, open);
  const reduce = useReducedMotion();
  const [spin, setSpin] = useState(0);

  const teams = draw.teams.length;
  const matches = matchCount(drawnTeamCount(players.length), tournament.format.legs);
  const solo = players.length % 2 === 1;

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      kicker={tournament.name}
      title="The draw"
    >
      <div className="space-y-6">
        <p className="t-medium">
          {players.length} players → {teams} teams · {matches} {matches === 1 ? "match" : "matches"}, first to{" "}
          {tournament.format.targetScore}.{" "}
          <span className="text-muted">Shuffle as often as you like. Nothing is final until you lock it in.</span>
        </p>

        {draw.redrawn ? (
          <p role="status" className="rounded-xs bg-signal-green px-4 py-3 t-regular text-black animate-blur-fade-in">
            The list just changed, so the teams were drawn again with everyone on it.
          </p>
        ) : null}

        <DrawBoard teams={draw.teams} round={draw.round} />

        <p className="t-small text-muted">
          {solo ? "Odd number of players, so one plays solo. Add one more to even it out. " : ""}
          Locking in closes sign-ups and starts the tournament. Every sign-up page turns into the scoreboard, showing
          each player who they&apos;re teamed up with.
        </p>

        <div className="sticky bottom-0 -mx-6 flex gap-3 border-t border-fg/10 bg-bg px-6 pt-4 pb-1 md:-mx-8 md:px-8">
          <Button
            size="lg"
            className="flex-1"
            disabled={pending || teams < 2}
            onClick={() => onConfirm({ teams: draw.teams.map((t) => t.map((p) => p.id)), expectedVersion: tournament.version })}
          >
            {pending ? "Locking in…" : "Lock in & start"}
          </Button>
          <Button
            size="lg"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setSpin((n) => n + 1);
              draw.shuffle();
            }}
          >
            <motion.span
              animate={reduce ? undefined : { rotate: spin * 180 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              className="inline-flex"
            >
              <Shuffle />
            </motion.span>
            Shuffle
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
