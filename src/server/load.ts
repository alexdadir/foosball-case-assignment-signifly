import "server-only";
import { notFound } from "next/navigation";
import type { TournamentSnapshot } from "@/domain";
import { container } from "./container";
import { isAppError } from "./errors";

/** Server-side read for pages: same use-case the API uses, 404 when missing. */
export async function loadSnapshot(slug: string): Promise<TournamentSnapshot> {
  try {
    return await container().service.getSnapshot(slug);
  } catch (error) {
    if (isAppError(error) && error.code === "not_found") notFound();
    throw error;
  }
}

export async function findSnapshot(slug: string): Promise<TournamentSnapshot | null> {
  try {
    return await container().service.getSnapshot(slug);
  } catch {
    return null;
  }
}
