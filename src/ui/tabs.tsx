"use client";

import { motion } from "motion/react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "./cn";

export type TabItem<T extends string> = { id: T; label: ReactNode };

/**
 * Accessible tab list with a sliding underline. Panels are rendered by the
 * caller (via `tabPanelProps`) so they can stay visible on large screens
 * while behaving as tabs on phones.
 */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const id = useId();
  const refs = useRef(new Map<T, HTMLButtonElement>());

  function onKeyDown(event: KeyboardEvent) {
    const index = items.findIndex((i) => i.id === value);
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = items[(index + delta + items.length) % items.length];
    onChange(next.id);
    refs.current.get(next.id)?.focus();
  }

  return (
    <div
      role="tablist"
      onKeyDown={onKeyDown}
      className={cn("no-scrollbar flex gap-5 overflow-x-auto md:gap-7", className)}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              if (el) refs.current.set(item.id, el);
            }}
            role="tab"
            type="button"
            id={`${id}-${item.id}`}
            aria-selected={selected}
            aria-controls={`panel-${item.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative shrink-0 pb-3 t-regular transition-colors md:t-medium",
              selected ? "text-fg" : "text-muted hover:text-fg",
            )}
          >
            {item.label}
            {selected ? (
              <motion.span
                layoutId={`${id}-underline`}
                className="absolute inset-x-0 bottom-0 h-px bg-fg"
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
