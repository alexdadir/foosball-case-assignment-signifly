"use client";

import { Button } from "@/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="container-site grid-site py-24 md:py-40">
      <p className="kicker col-span-12 md:col-span-3 md:pt-3">Something broke</p>
      <div className="col-span-12 md:col-span-9">
        <h1 className="t-h2 max-w-[18ch]">Own goal. That wasn&apos;t supposed to happen.</h1>
        <p className="mt-6 t-large text-muted">No scores were lost — every result is stored on the server.</p>
        <Button size="lg" className="mt-10" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
