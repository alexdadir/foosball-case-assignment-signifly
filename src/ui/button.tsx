import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "./cn";

type Variant = "primary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

/** Signifly pill buttons: solid black (inverted in dark), opacity on hover. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full",
    "transition-[opacity,background-color,color,transform] duration-300 active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-35",
    {
      "bg-inverse-bg text-inverse-fg hover:opacity-80": variant === "primary",
      "border border-current hover:bg-inverse-bg hover:text-inverse-fg": variant === "outline",
      "hover:bg-surface": variant === "ghost",
      "bg-red text-white hover:opacity-85": variant === "danger",
    },
    {
      "h-9 px-4 t-regular": size === "sm",
      "h-11 px-6 t-medium": size === "md",
      "h-14 px-8 t-large": size === "lg",
      "size-9 t-medium": size === "icon",
    },
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses({ variant, size, className })} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}
