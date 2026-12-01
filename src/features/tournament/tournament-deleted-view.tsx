"use client";

import { ButtonLink } from "@/ui/button";
import { SigniflyBrand } from "../chrome/signifly-logo";

/**
 * Shown live on open phones and TV info-screens if the scorekeeper deletes
 * the tournament they were watching.
 */
export function TournamentDeletedView({ variant = "default" }: { variant?: "default" | "screen" }) {
  if (variant === "screen") {
    return (
      <div
        data-screen=""
        data-theme="dark"
        className="flex h-dvh flex-col justify-between bg-bg px-[5vw] py-[6vh] text-fg"
      >
        <SigniflyBrand variant="screen" />
        <div>
          <h1 className="t-h2 max-w-[18ch]">This tournament was deleted.</h1>
          <p className="mt-6 t-xl text-muted">Open another tournament from /tournaments.</p>
        </div>
        <div aria-hidden="true" />
      </div>
    );
  }

  return (
    <section className="container-site grid-site py-24 md:py-40" aria-label="Tournament deleted">
      <p className="kicker col-span-12 mb-4 md:col-span-3 md:mb-0 md:pt-3">Tournament deleted</p>
      <div className="col-span-12 md:col-span-9">
        <h1 className="t-h2 max-w-[18ch]">This tournament was deleted.</h1>
        <p className="mt-6 max-w-[42ch] t-large text-muted">
          The scorekeeper removed it, so its standings and links are no longer active.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/tournaments" size="lg">
            All tournaments
          </ButtonLink>
          <ButtonLink href="/t/new" size="lg" variant="outline">
            New tournament
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
