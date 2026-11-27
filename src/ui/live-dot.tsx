import { cn } from "./cn";

export type ConnectionStatus = "live" | "connecting" | "offline";

const label: Record<ConnectionStatus, string> = {
  live: "Live",
  connecting: "Connecting…",
  offline: "Reconnecting…",
};

/** The pulsing dot from signifly.com (`animate-halo-pulse`), wired to connection state. */
export function LiveDot({
  status,
  showLabel = true,
  className,
}: {
  status: ConnectionStatus;
  showLabel?: boolean;
  className?: string;
}) {
  const color =
    status === "live" ? "bg-dot-green" : status === "connecting" ? "bg-dot-yellow" : "bg-red";
  return (
    <span className={cn("inline-flex items-center gap-2", className)} role="status" aria-live="polite">
      <span className="relative inline-flex size-2">
        <span className={cn("absolute inset-0 rounded-full motion-safe:animate-halo-pulse", color)} />
        <span className={cn("relative inline-flex size-2 rounded-full", color)} />
      </span>
      {showLabel ? <span>{label[status]}</span> : <span className="sr-only">{label[status]}</span>}
    </span>
  );
}
