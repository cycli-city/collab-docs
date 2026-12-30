"use client";

import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Popover } from "radix-ui";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";

export type Mode = "light" | "dark" | "system";
export type Accent = "signal" | "aurora" | "lagoon" | "sunset" | "volt";

export const ACCENTS: { id: Accent; name: string; swatch: [string, string] }[] = [
  { id: "signal", name: "Signal", swatch: ["#ff5a1f", "#1a1a1a"] },
  { id: "aurora", name: "Aurora", swatch: ["#7c5cff", "#e879f9"] },
  { id: "lagoon", name: "Lagoon", swatch: ["#22d3ee", "#818cf8"] },
  { id: "sunset", name: "Sunset", swatch: ["#ff6b9a", "#fb923c"] },
  { id: "volt", name: "Volt", swatch: ["#a3e635", "#2dd4bf"] },
];

const STORAGE_KEY = "margin-theme";

/**
 * Runs before the first paint (inline, with the CSP nonce), so the page never flashes the
 * wrong theme. Kept tiny and dependency-free on purpose.
 */
export const THEME_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem("${STORAGE_KEY}")||"{}");var m=s.mode||"system";var d=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.dataset.mode=d?"dark":"light";e.dataset.accent=s.accent||"signal";}catch(_){}})();`;

type Theme = { mode: Mode; accent: Accent; setMode: (m: Mode) => void; setAccent: (a: Accent) => void };
const ThemeContext = createContext<Theme | null>(null);

function apply(mode: Mode, accent: Accent) {
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.documentElement.dataset.accent = accent;
}

function stored(): { mode: Mode; accent: Accent } {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<{ mode: Mode; accent: Accent }>;
    return { mode: value.mode ?? "system", accent: value.accent ?? "signal" };
  } catch {
    return { mode: "system", accent: "signal" };
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<{ mode: Mode; accent: Accent }>({ mode: "system", accent: "signal" });

  // Read what the inline script already applied; there is nothing to set during render.
  useEffect(() => {
    const initial = stored();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from localStorage once
    setTheme(initial);
  }, []);

  // Follow the operating system while "System" is chosen.
  useEffect(() => {
    if (theme.mode !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system", theme.accent);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [theme]);

  const update = useCallback((next: { mode: Mode; accent: Accent }) => {
    setTheme(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    apply(next.mode, next.accent);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        ...theme,
        setMode: (mode) => update({ ...theme, mode }),
        setAccent: (accent) => update({ ...theme, accent }),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme needs ThemeProvider");
  return theme;
}

const MODES: { id: Mode; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

/** Light, dark or system, and one of four accents. Remembered in this browser. */
export function AppearanceMenu() {
  const { mode, accent, setMode, setAccent } = useTheme();
  return (
    <Popover.Root>
      <Tooltip label="Appearance">
        <Popover.Trigger
          aria-label="Appearance"
          className="inline-flex size-9 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-sunk hover:text-ink data-[state=open]:bg-sunk"
        >
          <Palette aria-hidden className="size-[18px]" />
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="animate-pop glass z-50 w-72 rounded-2xl border border-line p-4 shadow-2xl"
        >
          <p className="text-sm font-semibold">Appearance</p>
          <div role="radiogroup" aria-label="Colour mode" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-sunk p-1">
            {MODES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mode === id}
                onClick={() => setMode(id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[13px] font-medium transition-all",
                  mode === id ? "bg-panel text-ink shadow-sm" : "text-ink-2 hover:text-ink",
                )}
              >
                <Icon aria-hidden className="size-3.5" /> {label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs font-medium text-ink-3">Accent</p>
          <div role="radiogroup" aria-label="Accent colour" className="mt-2 grid grid-cols-5 gap-1.5">
            {ACCENTS.map(({ id, name, swatch }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={accent === id}
                aria-label={name}
                onClick={() => setAccent(id)}
                className="group flex flex-col items-center gap-1.5"
              >
                <span
                  className={cn(
                    "relative flex size-9 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-panel transition-transform group-hover:scale-105",
                    accent === id ? "ring-ink" : "ring-transparent",
                  )}
                  style={{ background: `linear-gradient(135deg, ${swatch[0]}, ${swatch[1]})` }}
                >
                  {accent === id ? <Check aria-hidden className="size-4 text-white drop-shadow" /> : null}
                </span>
                <span className="text-[11px] text-ink-2">{name}</span>
              </button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
