import { connection } from "next/server";
import { Suspense } from "react";
import { container } from "@/server/container";

async function RuntimeInfo() {
  await connection();
  const { storage, realtime } = container();
  return (
    <p className="t-small text-muted">
      Storage: {storage === "postgres" ? "Postgres" : "in-memory demo data"} · Realtime:{" "}
      {realtime === "supabase" ? "Supabase Broadcast" : "Server-Sent Events"}
    </p>
  );
}

export function SiteFooter() {
  return (
    <footer className="container-site hairline mt-24 grid-site gap-y-6 pt-8 pb-12">
      <div className="col-span-12 md:col-span-4">
        <p className="kicker mb-2">Settle it on the table</p>
        <p className="t-medium">Live foosball scores for every screen in the office.</p>
      </div>
      <div className="col-span-12 md:col-span-4 md:col-start-9 md:text-right">
        <p className="kicker mb-2">Case prototype</p>
        <Suspense fallback={<p className="t-small text-muted">&nbsp;</p>}>
          <RuntimeInfo />
        </Suspense>
      </div>
    </footer>
  );
}
