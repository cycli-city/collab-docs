"use client";

import { Download, FilePlus2, FileText, FileUp, Loader2, LogOut, MoreHorizontal, Search, Trash2, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Avatar, RoleBadge } from "@/components/people";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useUser } from "@/components/user-context";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import type { DocumentSummary } from "@/lib/server/documents";

import { ImportDialog } from "./import-dialog";
import { useImport } from "./use-import";

export function DocumentLibrary({ owned, shared }: { owned: DocumentSummary[]; shared: DocumentSummary[] }) {
  const router = useRouter();
  const importer = useImport();
  const [importOpen, setImportOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const dropping = usePageDrop((file) => {
    setImportOpen(true);
    void importer.importFile(file);
  });

  const filter = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (docs: DocumentSummary[]) =>
      q ? docs.filter((d) => d.title.toLowerCase().includes(q) || d.excerpt.toLowerCase().includes(q)) : docs;
  }, [query]);

  async function create() {
    setCreating(true);
    try {
      const { id } = await api<{ id: string }>("/api/documents", { json: {} });
      router.push(`/d/${id}?new=1`);
    } catch (e) {
      setCreating(false);
      if (e instanceof ApiError && e.status === 401) return redirectToSignIn();
      toast.error(e instanceof ApiError ? e.message : "Couldn't create a document. Try again.");
    }
  }

  const total = owned.length + shared.length;
  const visibleOwned = filter(owned);
  const visibleShared = filter(shared);

  return (
    <>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">Documents</h1>
          <p className="mt-1 text-ink-2">Everything you own, and everything shared with you.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setImportOpen(true)}>
            <FileUp aria-hidden /> Import file
          </Button>
          <Button variant="primary" onClick={() => void create()} disabled={creating}>
            {creating ? <Loader2 className="animate-spin" aria-hidden /> : <FilePlus2 aria-hidden />}
            New document
          </Button>
        </div>
      </div>

      {total > 3 ? (
        <div className="relative mt-8 max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter documents"
            aria-label="Filter documents by title or text"
            className="h-9 w-full rounded-lg border border-line-strong bg-panel pr-3 pl-9 text-sm shadow-xs outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
        </div>
      ) : null}

      <Section
        title="Owned by you"
        count={owned.length}
        className="mt-10"
        empty={
          query ? (
            <Empty>No documents you own match “{query.trim()}”.</Empty>
          ) : (
            <Empty>
              <span className="block font-medium text-ink">You don&apos;t have any documents yet</span>
              Create one, or import a Word, Markdown or text file to start from what you have.
            </Empty>
          )
        }
      >
        {visibleOwned.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </Section>

      <Section
        title="Shared with you"
        count={shared.length}
        className="mt-12"
        empty={
          query ? (
            <Empty>No shared documents match “{query.trim()}”.</Empty>
          ) : (
            <Empty>
              <span className="block font-medium text-ink">Nothing has been shared with you yet</span>
              When someone shares a document with you, it shows up here, along with what you can do in it.
            </Empty>
          )
        }
      >
        {visibleShared.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </Section>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} importer={importer} />

      {dropping ? (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-accent/10 p-6 backdrop-blur-[1px]"
        >
          <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-panel px-8 py-6 text-lg font-medium shadow-2xl">
            <UploadCloud className="size-6 text-accent" /> Drop to import as a new document
          </div>
        </div>
      ) : null}
    </>
  );
}

function Section({
  title,
  count,
  empty,
  className,
  children,
}: {
  title: string;
  count: number;
  empty: ReactNode;
  className?: string;
  children: ReactNode[];
}) {
  const id = title.toLowerCase().replace(/\W+/g, "-");
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="flex items-baseline gap-2 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">
        {title}
        <span className="font-medium text-ink-3 tabular-nums">{count}</span>
      </h2>
      {children.length > 0 ? (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel shadow-xs">
          {children}
        </ul>
      ) : (
        <div className="mt-3">{empty}</div>
      )}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center text-sm text-ink-2">
      {children}
    </p>
  );
}

function DocumentRow({ doc }: { doc: DocumentSummary }) {
  const me = useUser();
  const router = useRouter();
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const isOwner = doc.role === "owner";
  const editedBy = doc.updatedBy && doc.updatedBy.name !== me.name ? doc.updatedBy.name : null;

  async function remove() {
    try {
      if (confirm === "delete") await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      else await api(`/api/documents/${doc.id}/access/${me.id}`, { method: "DELETE" });
      toast.success(confirm === "delete" ? `Deleted “${doc.title}”` : `You left “${doc.title}”`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return redirectToSignIn();
      toast.error(e instanceof ApiError ? e.message : "That didn't work. Try again.");
      throw e;
    }
  }

  return (
    <li className="group relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunk/60 sm:gap-4 sm:px-5">
      <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-sunk text-ink-3 sm:inline-flex">
        <FileText aria-hidden className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/d/${doc.id}`}
          className="line-clamp-2 font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:outline-accent sm:line-clamp-1"
        >
          {doc.title}
        </Link>
        <p className="mt-0.5 truncate text-sm text-ink-3">{doc.excerpt || "Empty document"}</p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 text-[13px] text-ink-3 md:flex">
        {!isOwner ? (
          <span className="flex items-center gap-1.5" title={`Owned by ${doc.owner.name}`}>
            <Avatar id={doc.owner.id} name={doc.owner.name} size="sm" />
            <span className="max-w-32 truncate">{doc.owner.name}</span>
          </span>
        ) : null}
      </div>
      {/* The section heading already says "owned"; a badge is only worth its space where roles vary. */}
      {!isOwner ? (
        <div className="flex shrink-0 justify-end sm:w-[5.5rem]">
          <RoleBadge role={doc.role} />
        </div>
      ) : null}
      <p className="hidden w-40 shrink-0 text-right text-[13px] text-ink-3 lg:block">
        <RelativeTime iso={doc.updatedAt} />
        {editedBy ? <span className="block truncate">by {editedBy}</span> : null}
      </p>
      <Menu>
        <MenuTrigger
          aria-label={`Actions for ${doc.title}`}
          className="relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-sunk hover:text-ink data-[state=open]:bg-sunk"
        >
          <MoreHorizontal aria-hidden className="size-4" />
        </MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => router.push(`/d/${doc.id}`)}>
            <FileText aria-hidden /> Open
          </MenuItem>
          <MenuItem asChild>
            <a href={`/api/documents/${doc.id}/export?format=md`} download>
              <Download aria-hidden /> Download as Markdown
            </a>
          </MenuItem>
          <MenuSeparator />
          {isOwner ? (
            <MenuItem danger onSelect={() => setConfirm("delete")}>
              <Trash2 aria-hidden /> Delete
            </MenuItem>
          ) : (
            <MenuItem danger onSelect={() => setConfirm("leave")}>
              <LogOut aria-hidden /> Remove from my documents
            </MenuItem>
          )}
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === "delete" ? `Delete “${doc.title}”?` : `Remove “${doc.title}”?`}
        description={
          confirm === "delete"
            ? "This deletes it for everyone it's shared with, along with its history. It can't be undone."
            : `You'll lose access. ${doc.owner.name} can share it with you again.`
        }
        confirmLabel={confirm === "delete" ? "Delete document" : "Remove"}
        onConfirm={remove}
      />
    </li>
  );
}

/** True while a file is dragged over the page; calls `onFile` with what was dropped. */
function usePageDrop(onFile: (file: File) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onFile);
  useEffect(() => {
    handler.current = onFile;
  });
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      // A drop inside the import dialog is handled there.
      if ((e.target as Element | null)?.closest?.("[role=dialog]")) return;
      const file = e.dataTransfer?.files[0];
      if (file) handler.current(file);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return dragging;
}
