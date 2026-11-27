import type { Metadata } from "next";
import { Suspense } from "react";
import { ScreenApp } from "@/features/screen/screen-app";
import { findSnapshot, loadSnapshot } from "@/server/load";

export async function generateMetadata({ params }: PageProps<"/t/[slug]/screen">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await findSnapshot(slug);
  return { title: `${snapshot?.tournament.name ?? "Tournament"} — screen` };
}

export default function ScreenPage({ params }: PageProps<"/t/[slug]/screen">) {
  return (
    <Suspense fallback={<div data-screen="" data-theme="dark" className="h-dvh bg-bg" />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: Pick<PageProps<"/t/[slug]/screen">, "params">) {
  const { slug } = await params;
  return <ScreenApp initialSnapshot={await loadSnapshot(slug)} />;
}
