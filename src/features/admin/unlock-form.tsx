"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { Session } from "@/client/hooks/use-admin";
import { Button } from "@/ui/button";
import { Lock } from "@/ui/icons";

export function UnlockForm({
  slug,
  name,
  unlock,
  showDemoHint,
  signUps = false,
}: {
  slug: string;
  name: string;
  unlock: Session["unlock"];
  showDemoHint: boolean;
  /** While teams are signing up, the PIN is about managing sign-ups, not scores. */
  signUps?: boolean;
}) {
  const [pin, setPin] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pin.length >= 4) unlock.mutate(pin, { onError: () => setPin("") });
  }

  return (
    <section className="container-site grid-site py-16 md:py-28">
      <div className="col-span-12 md:col-span-6 md:col-start-4 lg:col-span-4 lg:col-start-5">
        <p className="kicker mb-3 flex items-center gap-2">
          <Lock /> Scorekeeper access
        </p>
        <h1 className="t-h3 mb-2">Enter the tournament PIN</h1>
        {signUps ? (
          <p className="mb-10 text-muted">
            You don&apos;t need it to sign up: anyone can do that from the{" "}
            <Link href={`/t/${slug}/join`} className="hover-line text-fg">
              {name} sign-up page
            </Link>
            . The PIN is for the scorekeeper, to manage the teams, set the deadline and start the tournament.
          </p>
        ) : (
          <p className="mb-10 text-muted">
            You don&apos;t need it to enter or fix scores: anyone can do that from the{" "}
            <Link href={`/t/${slug}`} className="hover-line text-fg">
              {name} dashboard
            </Link>
            . The PIN is for the scorekeeper, to review every edit, revert anything that looks wrong, and reopen the
            results once the last score has crowned the champions.
          </p>
        )}
        <form onSubmit={submit} className="space-y-6">
          <label className="block">
            <span className="sr-only">PIN</span>
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="••••"
              aria-invalid={unlock.isError || undefined}
              className="w-full border-0 border-b border-fg/30 bg-transparent pb-3 text-center t-h2 tracking-[0.5em] tabular outline-none placeholder:text-muted/40 focus:border-fg"
            />
          </label>
          {unlock.isError ? (
            <p role="alert" className="t-regular text-red">
              {unlock.error.message}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={pin.length < 4 || unlock.isPending}>
            {unlock.isPending ? "Checking…" : "Unlock"}
          </Button>
          {showDemoHint ? <p className="text-center t-small text-muted">Demo tournaments use PIN 1234.</p> : null}
        </form>
      </div>
    </section>
  );
}
