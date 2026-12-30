"use client";

import {
  Download,
  FilePlus2,
  FileText,
  FileUp,
  Loader2,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Palette,
  PenLine,
  Search,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { CommandPalette, type PaletteGroup, PaletteButton } from "@/components/command-palette";
import { Avatar, RoleBadge } from "@/components/people";
import { RelativeTime } from "@/components/relative-time";
import { ACCENTS, useTheme } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useUser } from "@/components/user-context";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import { avatarColor, plural } from "@/lib/format";
import type { DocumentCard } from "@/lib/server/documents";

import { ImportDialog } from "./import-dialog";
import { useImport } from "./use-import";

function greeting(hour: number) {
  return hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** The local hour, known only in the browser; the server renders a neutral greeting. */
function useGreeting(): string {
  return useSyncExternalStore(
    () => () => {},
    () => greeting(new Date().getHours()),
    () => "Welcome back",
  );
}

export function DocumentLibrary({ owned, shared }: { owned: DocumentCard[]; shared: DocumentCard[] }) {
  const me = useUser();
  const router = useRouter();
  const importer = useImport();
  const theme = useTheme();
  const hello = useGreeting();
  // Motion's reduced mode stops movement but still fades; people who asked for less motion get neither.
  const still = useReducedMotion() ?? false;
  const [importOpen, setImportOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const dropping = usePageDrop((file) => {
    setImportOpen(true);
    void importer.importFile(file);
  });

  const filter = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (docs: DocumentCard[]) =>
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

  const all = [...owned, ...shared];
  const firstName = me.name.split(" ")[0];
  const pulse = buildPulse(all, me.name);

  const groups: PaletteGroup[] = [
    {
      heading: "Create",
      items: [
        { id: "new", label: "New document", icon: <FilePlus2 />, run: () => void create() },
        { id: "import", label: "Import a Word, Markdown or text file", icon: <FileUp />, keywords: ["upload", "docx"], run: () => setImportOpen(true) },
      ],
    },
    {
      heading: "Open",
      items: all.map((d) => ({
        id: d.id,
        label: d.title,
        icon: <FileText />,
        hint: d.role === "owner" ? "Yours" : `${d.owner.name.split(" ")[0]}'s`,
        keywords: [d.excerpt.slice(0, 80)],
        run: () => router.push(`/d/${d.id}`),
      })),
    },
    {
      heading: "Appearance",
      items: [
        { id: "light", label: "Light mode", icon: <Palette />, run: () => theme.setMode("light") },
        { id: "dark", label: "Dark mode", icon: <Palette />, run: () => theme.setMode("dark") },
        ...ACCENTS.map((a) => ({ id: a.id, label: `${a.name} accent`, icon: <Palette />, run: () => theme.setAccent(a.id) })),
      ],
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        data-reveal
        initial={still ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
        className="pt-4"
      >
        <div className="mono-label flex items-start justify-between gap-6">
          <span suppressHydrationWarning>
            {hello}, {firstName}
          </span>
          <span aria-hidden className="hidden text-right sm:block">
            {owned.length} owned · {shared.length} shared
            <br />
            {all.reduce((n, d) => n + d.openComments, 0)} open comments
          </span>
        </div>
        <h1 className="mt-2 text-[2.6rem] leading-[1] font-black tracking-[-0.045em] lowercase sm:text-7xl">
          your <span className="text-accent-ink">desk</span>
        </h1>
        {pulse.length > 0 ? (
          <ul aria-label="What's happening" className="mt-6 flex flex-wrap gap-2">
            {pulse.map((p, i) => (
              <motion.li
                key={p.key}
                data-reveal
                initial={still ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.06 }}
              >
                <Link
                  href={p.href}
                  className="glass group inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[13px] text-ink-2 transition-colors hover:border-accent hover:text-ink"
                >
                  {p.icon}
                  {p.text}
                </Link>
              </motion.li>
            ))}
          </ul>
        ) : null}
      </motion.section>

      {all.length > 3 ? (
        <div className="relative mt-8 max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter documents"
            aria-label="Filter documents by title or text"
            className="glass h-10 w-full rounded-xl border border-line pr-3 pl-9 text-sm outline-none placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </div>
      ) : null}

      <Shelf
        title="Owned by you"
        count={owned.length}
        className="mt-10"
        empty={
          query ? (
            <Empty>No documents you own match “{query.trim()}”.</Empty>
          ) : (
            <Empty>
              <span className="block text-base font-medium text-ink">You don&apos;t have any documents yet</span>
              Start a new one from the dock below, or drop a Word, Markdown or text file anywhere on this page.
            </Empty>
          )
        }
      >
        {filter(owned).map((doc, i) => (
          <Sheet key={doc.id} doc={doc} index={i} />
        ))}
      </Shelf>

      <Shelf
        title="Shared with you"
        count={shared.length}
        className="mt-14"
        empty={
          query ? (
            <Empty>No shared documents match “{query.trim()}”.</Empty>
          ) : (
            <Empty>
              <span className="block text-base font-medium text-ink">Nothing has been shared with you yet</span>
              When someone shares a document with you, it lands here with what you can do in it.
            </Empty>
          )
        }
      >
        {filter(shared).map((doc, i) => (
          <Sheet key={doc.id} doc={doc} index={i} />
        ))}
      </Shelf>

      {/* The dock: what you can do from here, always within reach. */}
      <nav
        aria-label="Quick actions"
        className="glass fixed inset-x-3 bottom-4 z-30 mx-auto flex max-w-max items-center gap-1 rounded-2xl border border-line p-1.5 shadow-2xl sm:bottom-6"
      >
        <Button variant="primary" onClick={() => void create()} disabled={creating} className="h-10 rounded-xl px-4">
          {creating ? <Loader2 className="animate-spin" aria-hidden /> : <FilePlus2 aria-hidden />}
          New document
        </Button>
        <Button variant="ghost" onClick={() => setImportOpen(true)} className="h-10 rounded-xl">
          <FileUp aria-hidden /> Import file
        </Button>
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        <PaletteButton onClick={() => setPaletteOpen(true)} />
      </nav>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} importer={importer} />
      <CommandPalette groups={groups} open={paletteOpen} onOpenChange={setPaletteOpen} />

      {dropping ? (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-accent/10 p-6 backdrop-blur-sm">
          <div className="animate-pop glow flex items-center gap-3 rounded-3xl border-2 border-dashed border-accent bg-panel px-10 py-8 text-lg font-medium">
            <UploadCloud className="size-7 text-accent" /> Drop to turn it into a document
          </div>
        </div>
      ) : null}
    </MotionConfig>
  );
}

type Pulse = { key: string; href: string; icon: ReactNode; text: ReactNode };

/** A few true sentences about what's going on, so collaboration is visible at a glance. */
function buildPulse(docs: DocumentCard[], me: string): Pulse[] {
  const items: Pulse[] = [];
  const byOthers = docs
    .filter((d) => d.updatedBy && d.updatedBy.name !== me)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (byOthers) {
    items.push({
      key: "edit",
      href: `/d/${byOthers.id}`,
      icon: <span aria-hidden className="size-2 rounded-full bg-ok [animation:pulse-dot_2s_ease-in-out_infinite]" />,
      text: (
        <>
          <span className="font-medium text-ink">{byOthers.updatedBy!.name}</span> edited {byOthers.title} ·{" "}
          <RelativeTime iso={byOthers.updatedAt} />
        </>
      ),
    });
  }
  const discussed = docs.filter((d) => d.openComments > 0);
  if (discussed.length > 0) {
    const total = discussed.reduce((n, d) => n + d.openComments, 0);
    items.push({
      key: "comments",
      href: `/d/${discussed[0]!.id}`,
      icon: <MessageSquare aria-hidden className="size-3.5 text-[var(--comment-line)]" />,
      text: (
        <>
          <span className="font-medium text-ink">{plural(total, "open comment")}</span> on {discussed[0]!.title}
          {discussed.length > 1 ? ` and ${discussed.length - 1} more` : ""}
        </>
      ),
    });
  }
  const people = new Set(docs.flatMap((d) => d.people.map((p) => p.name)).filter((n) => n !== me));
  if (people.size > 0) {
    items.push({
      key: "people",
      href: `/d/${docs[0]!.id}`,
      icon: <Users aria-hidden className="size-3.5 text-accent-ink" />,
      text: (
        <>
          Working with <span className="font-medium text-ink">{plural(people.size, "person", "people")}</span>
        </>
      ),
    });
  }
  return items;
}

function Shelf({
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
      <h2 id={id} className="mono-label flex items-center gap-2.5">
        {title}
        <span className="rounded-full bg-sunk px-2 py-0.5 text-xs font-medium text-ink-3 tabular-nums">{count}</span>
        <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
      </h2>
      {children.length > 0 ? (
        <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>
      ) : (
        <div className="mt-5">{empty}</div>
      )}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="glass rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center text-sm text-ink-2">
      {children}
    </p>
  );
}

/** A document as a sheet on the desk: its first lines, who's on it, and what's waiting. */
function Sheet({ doc, index }: { doc: DocumentCard; index: number }) {
  const me = useUser();
  const still = useReducedMotion() ?? false;
  const router = useRouter();
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const isOwner = doc.role === "owner";
  const editedBy = doc.updatedBy && doc.updatedBy.name !== me.name ? doc.updatedBy.name : null;
  const spine = avatarColor(doc.title);
  const tilt = [-0.8, 0.6, -0.4, 0.9, -0.6][index % 5];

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
    <motion.li
      data-reveal
      style={{ animationDelay: `${-index * 1.7}s` }}
      initial={still ? false : { opacity: 0, y: 14, rotate: 0 }}
      animate={{ opacity: 1, y: 0, rotate: still ? 0 : tilt }}
      whileHover={{ y: -6, rotate: 0, transition: { type: "spring", stiffness: 300, damping: 22 } }}
      transition={{ delay: 0.05 * index, duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="float-soft group relative"
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-page transition-shadow group-hover:glow">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(${spine}, color-mix(in oklab, ${spine} 40%, var(--accent-2)))` }} />
        {!isOwner ? (
          <span className="absolute top-3 right-12">
            <RoleBadge role={doc.role} />
          </span>
        ) : null}
        <div className="flex-1 px-6 pt-5 pb-4">
          <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-lg bg-sunk text-ink-3">
            <FileText className="size-4" />
          </span>
          <Link
            href={`/d/${doc.id}`}
            className="mt-3 line-clamp-2 block text-[1.05rem] leading-snug font-semibold tracking-tight outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-accent"
          >
            {doc.title}
          </Link>
          {/* The page itself, in miniature: ruled lines behind the first words. */}
          <p
            className="mt-2 line-clamp-3 text-[13px] leading-[1.55rem] text-ink-3"
            style={{ backgroundImage: "repeating-linear-gradient(transparent 0 calc(1.55rem - 1px), var(--line) calc(1.55rem - 1px) 1.55rem)" }}
          >
            {doc.excerpt || "Empty document"}
          </p>
        </div>
        <div className="flex items-center gap-3 border-t border-line px-6 py-3 text-xs text-ink-3">
          <span className="flex -space-x-1.5" title={doc.people.map((p) => p.name).join(", ")}>
            {doc.people.slice(0, 4).map((p) => (
              <Avatar key={p.id} id={p.id} name={p.name} size="sm" ring />
            ))}
          </span>
          <span className="sr-only">{`People with access: ${doc.people.map((p) => p.name).join(", ")}.`}</span>
          {doc.openComments > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--comment)] px-2 py-0.5 font-medium text-ink">
              <MessageSquare aria-hidden className="size-3" /> {doc.openComments}
              <span className="sr-only"> open {doc.openComments === 1 ? "comment" : "comments"}</span>
            </span>
          ) : null}
          <span className="ml-auto truncate text-right">
            {!isOwner ? <span className="mr-1">{doc.owner.name.split(" ")[0]}&apos;s ·</span> : null}
            <RelativeTime iso={doc.updatedAt} />
            {editedBy ? (
              <span className="inline-flex items-center gap-1">
                {" "}
                · <PenLine aria-hidden className="size-3" /> {editedBy.split(" ")[0]}
              </span>
            ) : null}
          </span>
        </div>
        <Menu>
          <MenuTrigger
            aria-label={`Actions for ${doc.title}`}
            className="absolute top-3 right-3 z-10 inline-flex size-8 items-center justify-center rounded-lg text-ink-3 opacity-100 transition hover:bg-sunk hover:text-ink data-[state=open]:bg-sunk sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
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
      </div>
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
    </motion.li>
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
