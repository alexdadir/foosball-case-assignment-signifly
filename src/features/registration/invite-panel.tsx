"use client";

import { QRCodeSVG } from "qrcode.react";
import type { SignUpEntry, SignUpState } from "@/domain";
import { Button } from "@/ui/button";
import { Check, Copy, Share } from "@/ui/icons";
import { useIsClient } from "@/ui/use-is-client";
import { formatDeadline } from "./deadline";
import { nativeShare, useCanNativeShare, useCopy, useJoinUrl } from "./share";

/**
 * Everything needed to get the word out: the sign-up link to copy, a
 * ready-to-paste Slack message, the OS share sheet on phones and a QR code
 * for a poster or the TV.
 */
export function InvitePanel({
  slug,
  name,
  closesAt,
  spotsLeft,
  state,
  entry = "teams",
}: {
  slug: string;
  name: string;
  closesAt: string | null;
  spotsLeft: number;
  state: SignUpState;
  /** Random teams: everyone signs up on their own. */
  entry?: SignUpEntry;
}) {
  const draw = entry === "players";
  const url = useJoinUrl(slug);
  const isClient = useIsClient();
  const canShare = useCanNativeShare();
  const { copied, copy } = useCopy<"link" | "message">();
  const message = [
    draw
      ? `⚽ ${name} is on! Sign up on your own, teams of two are drawn at random. Takes ten seconds: ${url}`
      : `⚽ ${name} is on! Sign up your team, it takes a minute: ${url}`,
    [closesAt && isClient ? `Sign-ups close ${formatDeadline(closesAt)}` : null, `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left.`]
      .filter(Boolean)
      .join(". "),
  ].join("\n");

  return (
    <section aria-labelledby="invite-title">
      <p className="kicker mb-3">Invite players</p>
      <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 id="invite-title" className="max-w-[28ch] t-xl">
            {state.open
              ? draw
                ? "Share the link. Everyone signs up on their own and appears below as they do."
                : "Share the link. Teams sign themselves up and appear below as they do."
              : draw
                ? "Sign-ups are closed for now. The link shows who's in until you draw the teams."
                : "Sign-ups are closed for now. The link shows who's in until you start."}
          </h2>

          <div className="mt-6 flex items-center gap-2 rounded-full bg-surface py-1.5 pr-1.5 pl-5">
            <p className="min-w-0 flex-1 truncate t-regular" title={url}>
              {url.replace(/^https?:\/\//, "")}
            </p>
            <Button size="sm" onClick={() => copy(url, "link")} aria-live="polite">
              {copied === "link" ? <Check /> : <Copy />}
              {copied === "link" ? "Copied" : "Copy link"}
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(message, "message")}>
              {copied === "message" ? <Check /> : <Copy />}
              {copied === "message" ? "Message copied" : "Copy Slack message"}
            </Button>
            {canShare ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  nativeShare({
                    title: name,
                    text: draw ? `Sign up for ${name}: teams are drawn at random` : `Sign up your team for ${name}`,
                    url,
                  })
                }
              >
                <Share /> Share…
              </Button>
            ) : null}
          </div>
        </div>

        <figure className="flex shrink-0 items-center gap-4 md:flex-col md:items-end md:text-right">
          <div className="rounded-xs bg-white p-2.5">
            {url.startsWith("http") ? (
              <QRCodeSVG value={url} size={112} aria-label="QR code for the sign-up link" />
            ) : (
              <div className="size-[112px]" />
            )}
          </div>
          <figcaption className="max-w-[18ch] t-small text-muted">Scan to sign up. Screen mode shows it big.</figcaption>
        </figure>
      </div>
    </section>
  );
}
