"use client";

import { FileText, Loader2, UploadCloud } from "lucide-react";
import { type DragEvent, useId, useState } from "react";

import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { ACCEPT_ATTRIBUTE } from "@/lib/import-formats";

import type { useImport } from "./use-import";

export function ImportDialog({
  open,
  onOpenChange,
  importer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  importer: ReturnType<typeof useImport>;
}) {
  const inputId = useId();
  const [over, setOver] = useState(false);
  const { importFile, uploading, error, clearError } = importer;

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) void importFile(file);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (uploading) return;
        if (!next) clearError();
        onOpenChange(next);
      }}
      title="Import a file"
      description="It becomes a new document that you own and can edit."
    >
      <div className="px-5 pb-5">
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
            over ? "border-accent bg-accent-soft" : "border-line-strong bg-sunk hover:border-ink-3",
            uploading && "pointer-events-none",
          )}
        >
          {uploading ? (
            <>
              <Loader2 aria-hidden className="size-7 animate-spin text-accent" />
              <span className="mt-3 text-sm font-medium" role="status">
                Importing {uploading}…
              </span>
            </>
          ) : (
            <>
              <UploadCloud aria-hidden className="size-8 text-ink-3" />
              <span className="mt-3 text-sm font-medium">
                Drop a file here, or <span className="text-accent-ink underline underline-offset-4">choose one</span>
              </span>
              <span className="mt-1 text-[13px] text-ink-3">.docx, .md or .txt, up to 4 MB</span>
            </>
          )}
          <input
            id={inputId}
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            className="sr-only"
            disabled={!!uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importFile(file);
            }}
          />
        </label>
        {error ? (
          <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2.5 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <div className="mt-4 rounded-lg border border-line px-3.5 py-3 text-[13px] text-ink-2">
          <p className="flex items-center gap-1.5 font-medium text-ink">
            <FileText aria-hidden className="size-3.5" /> What carries over
          </p>
          <p className="mt-1">
            Headings, bold, italic, underline, strikethrough, lists, quotes, code and links. Images, tables and
            comments aren&apos;t imported.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
