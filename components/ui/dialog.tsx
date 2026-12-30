"use client";

import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { type ReactNode, useRef } from "react";

import { cn } from "@/lib/cn";

/**
 * Radix Dialog with Margin's styling. Radix handles focus trapping, Escape, returning focus to
 * the button that opened it, and hiding the rest of the page from screen readers.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  size?: "md" | "lg" | "xl";
}) {
  // Radix returns focus only to its own Dialog.Trigger. These dialogs open from ordinary
  // buttons and menus, so remember what had focus and go back there on close.
  const returnTo = useRef<HTMLElement | null>(null);
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[rgb(6_6_14/0.55)] backdrop-blur-sm data-[state=open]:animate-[fade-in_120ms_ease-out]" />
        <D.Content
          onOpenAutoFocus={() => {
            returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnTo.current?.isConnected) returnTo.current.focus();
          }}
          className={cn(
            "animate-pop fixed z-50 flex flex-col border border-line bg-panel text-ink shadow-2xl outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[86dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl",
            size === "md" && "sm:w-[30rem]",
            size === "lg" && "sm:w-[40rem]",
            size === "xl" && "sm:h-[80dvh] sm:w-[min(68rem,calc(100vw-3rem))]",
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
            <div className="min-w-0">
              <D.Title className="text-base font-semibold tracking-tight">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-sm text-ink-2">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{title}</D.Description>
              )}
            </div>
            <D.Close
              className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-sunk hover:text-ink"
              aria-label="Close"
            >
              <X className="size-4" />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
