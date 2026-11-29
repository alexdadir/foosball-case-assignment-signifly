"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/ui/button";
import { Check, Copy, Screen } from "@/ui/icons";
import { Sheet } from "@/ui/sheet";

/**
 * Share the tournament in one tap: copy the player link for Slack, scan the
 * QR code straight from a phone at the table, or open TV screen mode.
 */
export function ShareSheet({
  open,
  slug,
  name,
  isFinished,
  onClose,
}: {
  open: boolean;
  slug: string;
  name: string;
  isFinished: boolean;
  onClose: () => void;
}) {
  const origin = useOrigin();
  const [copied, setCopied] = useState<"player" | "screen" | null>(null);

  const playerUrl = origin ? `${origin}/t/${slug}` : `/t/${slug}`;
  const qrUrl = origin ? `${origin}/t/${slug}${isFinished ? "" : "?report=1"}` : playerUrl;
  const screenUrl = origin ? `${origin}/t/${slug}/screen` : `/t/${slug}/screen`;

  async function copy(text: string, which: "player" | "screen") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied((prev) => (prev === which ? null : prev)), 2500);
    } catch {
      // Clipboard blocked — URL stays visible to copy manually.
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} kicker={name} title="Share tournament">
      <div className="space-y-8">
        <div className="flex flex-col items-center gap-4 rounded-xs bg-surface p-6 text-center">
          <div className="rounded-xs bg-white p-3">
            <QRCodeSVG value={qrUrl} size={176} />
          </div>
          <div>
            <p className="t-medium">{isFinished ? "Scan to view final results" : "Scan to report a score"}</p>
            <p className="mt-1 t-small text-muted">
              {isFinished
                ? "Opens the final standings and match grid."
                : "Opens right on the match picker — no account needed."}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="hairline hairline-soft pt-4">
            <p className="kicker mb-2">Player link</p>
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 truncate t-regular text-muted">{playerUrl}</p>
              <Button size="sm" variant="primary" onClick={() => copy(playerUrl, "player")}>
                {copied === "player" ? <Check /> : <Copy />}
                {copied === "player" ? "Copied" : "Copy link"}
              </Button>
            </div>
          </div>

          <div className="hairline hairline-soft pt-4">
            <p className="kicker mb-2">Info-screen (TV)</p>
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 truncate t-regular text-muted">{screenUrl}</p>
              <Button size="sm" variant="outline" onClick={() => copy(screenUrl, "screen")}>
                {copied === "screen" ? <Check /> : <Copy />}
                {copied === "screen" ? "Copied" : "Copy"}
              </Button>
              <ButtonLink href={`/t/${slug}/screen`} size="sm" variant="outline" onClick={onClose}>
                <Screen /> Open
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function useOrigin() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}
