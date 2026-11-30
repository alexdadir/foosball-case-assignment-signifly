import type { Metadata } from "next";
import { SiteHeader } from "@/features/chrome/site-header";
import { CreateTournamentForm } from "@/features/create/create-tournament-form";

export const metadata: Metadata = { title: "New tournament" };

export default function NewTournamentPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="container-site grid-site pt-12 pb-12 md:pt-20 md:pb-16">
          <p className="kicker col-span-12 md:col-span-3 md:pt-3">New tournament</p>
          <div className="col-span-12 md:col-span-9">
            <h1 className="t-h2 max-w-[16ch]">Set the table.</h1>
            <p className="mt-6 max-w-[42ch] t-large text-muted">
              Open sign-ups and share the link, or add the teams yourself. Every pair plays each other, the table sorts
              itself out.
            </p>
          </div>
        </section>
        <CreateTournamentForm />
      </main>
    </>
  );
}
