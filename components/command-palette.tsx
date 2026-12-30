"use client";

import { Command } from "cmdk";
import { Search } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";

export type PaletteItem = {
  id: string;
  label: string;
  icon: ReactNode;
  hint?: string;
  keywords?: string[];
  run: () => void;
};

export type PaletteGroup = { heading: string; items: PaletteItem[] };

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export function useModKey(): string {
  return useSyncExternalStore(
    () => () => {},
    () => (isMac() ? "⌘" : "Ctrl "),
    () => "Ctrl ",
  );
}

/**
 * ⌘K / Ctrl+K: every action in one searchable list. Inside the editor's text, Ctrl+K stays
 * "add link", as in every word processor; the palette opens from anywhere else.
 */
export function CommandPalette({
  groups,
  open,
  onOpenChange,
}: {
  groups: PaletteGroup[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k" || e.altKey || e.shiftKey) return;
      if ((e.target as HTMLElement | null)?.closest?.(".ProseMirror")) return;
      e.preventDefault();
      onOpenChange(!open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <D.Root
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[rgb(6_6_14/0.5)] backdrop-blur-sm data-[state=open]:animate-[fade-in_120ms_ease-out]" />
        <D.Content
          aria-describedby={undefined}
          className="animate-pop glass fixed top-[14vh] left-1/2 z-50 w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-line shadow-2xl outline-none"
        >
          <D.Title className="sr-only">Command palette</D.Title>
          <Command label="Commands" loop>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search aria-hidden className="size-4 shrink-0 text-ink-3" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder="Search documents or type a command…"
                className="h-13 w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3"
              />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 font-sans text-[11px] text-ink-3">Esc</kbd>
            </div>
            <Command.List className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-8 text-center text-sm text-ink-3">Nothing matches “{query}”.</Command.Empty>
              {groups
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <Command.Group
                    key={group.heading}
                    heading={group.heading}
                    className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-ink-3 [&_[cmdk-group-heading]]:uppercase"
                  >
                    {group.items.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.label} ${item.keywords?.join(" ") ?? ""}`}
                        onSelect={() => {
                          onOpenChange(false);
                          setQuery("");
                          // Let the palette close before the action opens its own dialog.
                          setTimeout(item.run, 10);
                        }}
                        className={cn(
                          "flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 text-sm outline-none select-none",
                          "data-[selected=true]:bg-accent-soft data-[selected=true]:text-ink [&_svg]:size-4 [&_svg]:text-ink-3 data-[selected=true]:[&_svg]:text-accent-ink",
                        )}
                      >
                        {item.icon}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.hint ? <span className="shrink-0 text-xs text-ink-3">{item.hint}</span> : null}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** The visible way in, for people who don't know the shortcut. */
export function PaletteButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const mod = useModKey();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-ink-2 transition-colors hover:bg-sunk hover:text-ink",
        className,
      )}
    >
      <Search aria-hidden className="size-4" />
      {/* Named from its visible word, so voice control ("click Search") works (WCAG 2.5.3). */}
      <span className="sr-only sm:not-sr-only">Search</span>
      <span className="sr-only"> and commands</span>
      <kbd aria-hidden className="hidden rounded-md border border-line px-1.5 py-0.5 font-sans text-[11px] text-ink-3 sm:inline" suppressHydrationWarning>
        {mod}K
      </kbd>
    </button>
  );
}
