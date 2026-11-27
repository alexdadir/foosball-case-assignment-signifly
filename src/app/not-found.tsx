import { SiteHeader } from "@/features/chrome/site-header";
import { ButtonLink } from "@/ui/button";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="container-site grid-site py-24 md:py-40">
        <p className="kicker col-span-12 md:col-span-3 md:pt-3">404</p>
        <div className="col-span-12 md:col-span-9">
          <h1 className="t-h2 max-w-[18ch]">That one rolled under the table.</h1>
          <p className="mt-6 t-large text-muted">We couldn&apos;t find that tournament.</p>
          <ButtonLink href="/" size="lg" className="mt-10">
            All tournaments
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
