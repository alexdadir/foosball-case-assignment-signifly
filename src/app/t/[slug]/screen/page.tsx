import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreenMode } from "@/features/screen/screen-mode";
import { ScreenRoot } from "@/features/screen/screen-root";
import { findSnapshot, loadSnapshot } from "@/server/load";

export async function generateMetadata({ params }: PageProps<"/t/[slug]/screen">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await findSnapshot(slug);
  return { title: `${snapshot?.tournament.name ?? "Tournament"} — screen` };
}

export default function ScreenPage({ params }: PageProps<"/t/[slug]/screen">) {
  return (
    <>
      {/* Outside the boundary, so the prerendered shell already paints in TV mode. */}
      <ScreenMode />
      <Suspense fallback={<div data-screen="" data-theme="dark" className="h-dvh bg-bg" />}>
        <Screen params={params} />
      </Suspense>
    </>
  );
}

async function Screen({ params }: Pick<PageProps<"/t/[slug]/screen">, "params">) {
  const { slug } = await params;
  return <ScreenRoot initialSnapshot={await loadSnapshot(slug)} />;
}
