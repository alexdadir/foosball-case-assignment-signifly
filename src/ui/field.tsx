import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

/** Underlined input in the Signifly form style: label as kicker, 1px rule, no box. */
export const Input = forwardRef<HTMLInputElement, ComponentProps<"input"> & { invalid?: boolean }>(
  function Input({ className, invalid, ...props }, ref) {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          "w-full border-0 border-b bg-transparent py-2 t-large outline-none transition-colors",
          "border-line/30 placeholder:text-muted/60 focus:border-fg",
          invalid && "border-red focus:border-red",
          className,
        )}
        {...props}
      />
    );
  },
);

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="kicker block">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block t-small text-red">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block t-small text-muted">{hint}</span>
      ) : null}
    </label>
  );
}
