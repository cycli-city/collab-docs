"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "sonner";

import { api, ApiError, redirectToSignIn } from "@/lib/client/api";

export type TitleFieldHandle = { focus: () => void; isEditing: () => boolean; setFromServer: (title: string) => void };

/**
 * The document's name, edited in place. Renames save on their own short timer and never
 * conflict with content edits. Enter or Escape moves on to the text.
 */
export const TitleField = forwardRef<
  TitleFieldHandle,
  { documentId: string; initial: string; editable: boolean; onChange: (title: string) => void; onDone: () => void }
>(function TitleField({ documentId, initial, editable, onChange, onDone }, ref) {
  const [value, setValue] = useState(initial);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      input.current?.focus();
      input.current?.select();
    },
    isEditing: () => document.activeElement === input.current || saved.current !== value,
    setFromServer: (title) => {
      saved.current = title;
      setValue(title);
      onChange(title);
    },
  }));

  async function save(next: string) {
    clearTimeout(timer.current);
    if (next === saved.current) return;
    try {
      const { title } = await api<{ title: string }>(`/api/documents/${documentId}`, {
        method: "PATCH",
        json: { title: next },
      });
      saved.current = title;
      // The server tidies whitespace and fills in a blank title; show what it stored.
      if (document.activeElement !== input.current) setValue(title);
      onChange(title);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return redirectToSignIn();
      toast.error(e instanceof ApiError ? e.message : "Couldn't rename the document. Try again.");
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!editable) {
    return <h1 className="truncate text-[15px] font-semibold sm:text-base">{value}</h1>;
  }

  return (
    <input
      ref={input}
      aria-label="Document title"
      value={value}
      maxLength={200}
      onChange={(e) => {
        const next = e.target.value;
        setValue(next);
        onChange(next || "Untitled document");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void save(next), 800);
      }}
      onBlur={() => {
        void save(value).then(() => {
          if (!value.trim()) setValue(saved.current);
        });
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          void save(value);
          onDone();
        }
      }}
      placeholder="Untitled document"
      className="-ml-2 h-9 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 text-[15px] font-semibold outline-none hover:border-line focus:border-accent focus:bg-panel sm:text-base"
    />
  );
});
