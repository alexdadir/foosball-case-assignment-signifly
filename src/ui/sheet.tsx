"use client";

import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { Close } from "./icons";

/**
 * Bottom sheet on phones, side panel from md up. Motion uses the
 * `.45s cubic-bezier(.22,1,.36,1)` curve from signifly.com's sheets.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  kicker,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  kicker?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] dark:bg-black/75" />
        <Dialog.Content
          aria-describedby={undefined}
          onInteractOutside={(event) => {
            // A toast's Undo is about the page behind; tapping it shouldn't throw away the sheet you're filling in.
            if (event.target instanceof Element && event.target.closest("[data-toast-region]")) event.preventDefault();
          }}
          className={cn(
            "sheet-content fixed z-50 flex flex-col bg-bg text-fg outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[1.25rem] dark:border-t dark:border-line",
            "md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[min(34rem,100vw)] md:rounded-none md:dark:border-t-0 md:dark:border-l",
            className,
          )}
        >
          <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-surface-2 md:hidden" />
          <header className="flex items-start justify-between gap-6 px-6 pt-5 pb-4 md:px-8 md:pt-8">
            <div className="min-w-0">
              {kicker ? <p className="kicker mb-2">{kicker}</p> : null}
              <Dialog.Title className="t-xl">{title}</Dialog.Title>
            </div>
            <Dialog.Close
              className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-surface"
              aria-label="Close"
            >
              <Close size={20} />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8 md:pb-8">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
