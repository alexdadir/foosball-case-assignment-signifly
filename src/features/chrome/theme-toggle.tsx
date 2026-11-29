"use client";

import { useTheme } from "@/client/hooks/use-theme";
import { Moon, Sun } from "@/ui/icons";
import { Tooltip } from "@/ui/tooltip";

/**
 * Pill switch for light and dark mode, built in Signifly's hairline + inverted
 * pill language. The sliding thumb and icon tones are driven by CSS `dark:` so
 * initial paint matches `data-theme` on `<html>` with zero jump before hydration.
 */
export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  const label = theme === null ? "Toggle dark mode" : isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <Tooltip content={label}>
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={label}
        onClick={toggle}
        className="relative grid h-7 w-[3.25rem] shrink-0 cursor-pointer grid-cols-2 items-center rounded-full border border-fg/20 bg-surface p-[2px] transition-colors duration-300 hover:border-fg/50 active:scale-[0.97] sm:h-8 sm:w-[3.75rem]"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] w-[calc(50%-2px)] translate-x-0 rounded-full bg-inverse-bg transition-transform duration-300 ease-[var(--ease-out-expo)] dark:translate-x-full"
        />
        <span
          aria-hidden="true"
          className="relative z-10 flex items-center justify-center text-inverse-fg transition-[color,transform] duration-300 ease-[var(--ease-out-expo)] rotate-0 dark:-rotate-45 dark:text-muted"
        >
          <Sun size="0.875rem" />
        </span>
        <span
          aria-hidden="true"
          className="relative z-10 flex items-center justify-center text-muted transition-[color,transform] duration-300 ease-[var(--ease-out-expo)] rotate-12 dark:rotate-0 dark:text-inverse-fg"
        >
          <Moon size="0.875rem" />
        </span>
      </button>
    </Tooltip>
  );
}
