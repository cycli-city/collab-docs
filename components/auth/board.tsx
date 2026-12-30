"use client";

import { type PointerEvent, type ReactNode, useRef } from "react";

/** The sign-in board. Its edge lights up where the pointer is, so it feels like a physical panel. */
export function Board({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
    el.style.setProperty("--glow", "1");
  };
  return (
    <div
      ref={ref}
      onPointerMove={move}
      onPointerLeave={() => ref.current?.style.setProperty("--glow", "0.55")}
      className={`board mt-8 w-full ${wide ? "max-w-4xl" : "max-w-md"}`}
    >
      <span aria-hidden className="board-tick -top-px -left-px border-t-2 border-l-2" />
      <span aria-hidden className="board-tick -top-px -right-px border-t-2 border-r-2" />
      <span aria-hidden className="board-tick -bottom-px -left-px border-b-2 border-l-2" />
      <span aria-hidden className="board-tick -right-px -bottom-px border-r-2 border-b-2" />
      <div aria-hidden className="mono-label flex items-center justify-between border-b border-line px-6 py-2.5 sm:px-8">
        <span>01 — access</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-ok [animation:pulse-dot_2s_ease-in-out_infinite]" /> secure session
        </span>
      </div>
      <div className="p-6 sm:p-8">{children}</div>
    </div>
  );
}
