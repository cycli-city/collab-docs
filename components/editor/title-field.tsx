"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "sonner";

import { api, ApiError, redirectToSignIn } from "@/lib/client/api";

export type TitleFieldHandle = {
  focus: () => void;
  isEditing: () => boolean;
  /** A title someone else may have set. Ignored unless it is newer than our own last rename. */
  setFromServer: (title: string, updatedAt: string) => void;
};

/**
 * The document's name, edited in place. Renames save on their own short timer and never
 * conflict with content edits. Enter or Escape moves on to the text.
 */
export const TitleField = forwardRef<
  TitleFieldHandle,
  {
    documentId: string;
    initial: string;
    initialUpdatedAt: string;
    editable: boolean;
    onChange: (title: string) => void;
    onDone: () => void;
  }
>(function TitleField({ documentId, initial, initialUpdatedAt, editable, onChange, onDone }, ref) {
  const [value, setValue] = useState(initial);
  const saved = useRef(initial);
  /** When our last rename landed. A check-in sent before it carries an older title. */
  const savedAt = useRef(initialUpdatedAt);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      input.current?.focus();
      input.current?.select();
    },
    isEditing: () => document.activeElement === input.current || saved.current !== latest.current,
    setFromServer: (title, updatedAt) => {
      if (updatedAt <= savedAt.current) return;
      savedAt.current = updatedAt;
      saved.current = title;
      latest.current = title;
      setValue(title);
      onChange(title);
    },
  }));

  /**
   * Renames go out one at a time, and each sends whatever is in the box *when it goes out*.
   * Enter, blur and the typing timer can all ask for a save; however their requests interleave,
   * the last word is what the person last typed, and repeats of the saved title are skipped.
   */
  const latest = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());

  function save(): Promise<void> {
    clearTimeout(timer.current);
    queue.current = queue.current.then(send);
    return queue.current;
  }

  async function send() {
    const next = latest.current;
    const wanted = next.replace(/\s+/g, " ").trim() || "Untitled document";
    if (wanted === saved.current) return;
    try {
      const { title, updatedAt } = await api<{ title: string; updatedAt: string }>(`/api/documents/${documentId}`, {
        method: "PATCH",
        json: { title: next },
      });
      saved.current = title;
      savedAt.current = updatedAt;
      // The server tidies whitespace and fills in a blank title; show it once they've moved on.
      if (document.activeElement !== input.current && latest.current === next) {
        latest.current = title;
        setValue(title);
      }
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
        latest.current = next;
        setValue(next);
        onChange(next || "Untitled document");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void save(), 800);
      }}
      onBlur={() => {
        void save().then(() => {
          // A blank title shows what was stored for it once the person has moved on.
          if (!latest.current.trim() && document.activeElement !== input.current) {
            latest.current = saved.current;
            setValue(saved.current);
          }
        });
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          void save();
          onDone();
        }
      }}
      placeholder="Untitled document"
      className="-ml-2 h-9 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 text-[15px] font-semibold outline-none hover:border-line focus:border-accent focus:bg-panel sm:text-base"
    />
  );
});
