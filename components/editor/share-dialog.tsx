"use client";

import { Check, Link2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Avatar, roleLabel } from "@/components/people";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useUser } from "@/components/user-context";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import type { Role } from "@/lib/access-rules";
import type { AccessEntry } from "@/lib/server/sharing";

type ShareRole = Exclude<Role, "owner">;

const selectClass =
  "h-9 cursor-pointer rounded-lg border border-line-strong bg-panel pr-8 pl-2.5 text-sm shadow-xs outline-none focus:border-accent focus:ring-2 focus:ring-accent/25";

export function ShareDialog({
  open,
  onOpenChange,
  documentId,
  title,
  role,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  title: string;
  role: Role;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Share “${title}”`}
      description={
        role === "owner"
          ? "Add people by the email they use for Margin. Editors can change the text; viewers can only read it."
          : "Only the owner can change who has access."
      }
    >
      {/* Mounted only while open, so every opening starts from a fresh list. */}
      {open ? <ShareBody documentId={documentId} title={title} role={role} /> : null}
    </Dialog>
  );
}

function messageOf(e: unknown, fallback: string): string {
  if (e instanceof ApiError && e.status === 401) redirectToSignIn();
  return e instanceof ApiError ? e.message : fallback;
}

function ShareBody({ documentId, title, role }: { documentId: string; title: string; role: Role }) {
  const me = useUser();
  const router = useRouter();
  const isOwner = role === "owner";
  const [people, setPeople] = useState<AccessEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<ShareRole>("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [version, setVersion] = useState(0);
  const emailId = useId();

  useEffect(() => {
    let cancelled = false;
    api<AccessEntry[]>(`/api/documents/${documentId}/access`)
      .then((list) => {
        if (!cancelled) setPeople(list);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(messageOf(e, "Couldn't load who has access."));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, version]);

  /** Fetches the list again after a change. */
  const reload = () => {
    setLoadError(null);
    setVersion((v) => v + 1);
  };

  async function share(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      setError("Enter the email address of the person to share with.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entry = await api<AccessEntry>(`/api/documents/${documentId}/access`, {
        json: { email, role: newRole },
      });
      setEmail("");
      toast.success(`${entry.user.name} ${entry.role === "editor" ? "can now edit" : "can now view"} this document`);
      reload();
    } catch (e) {
      setError(messageOf(e, "Couldn't share. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function change(entry: AccessEntry, value: ShareRole | "remove") {
    try {
      if (value === "remove") {
        await api(`/api/documents/${documentId}/access/${entry.user.id}`, { method: "DELETE" });
        toast.success(`Removed ${entry.user.name}`);
      } else {
        await api(`/api/documents/${documentId}/access/${entry.user.id}`, { method: "PATCH", json: { role: value } });
        toast.success(`${entry.user.name} ${value === "editor" ? "can now edit" : "can now only view"}`);
      }
      reload();
    } catch (e) {
      toast.error(messageOf(e, "That didn't work. Try again."));
    }
  }

  async function leave() {
    try {
      await api(`/api/documents/${documentId}/access/${me.id}`, { method: "DELETE" });
      toast.success(`You left “${title}”`);
      router.replace("/");
      router.refresh();
    } catch (e) {
      toast.error(messageOf(e, "Couldn't leave the document. Try again."));
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href.split("?")[0]!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Copy the address from your browser instead.");
    }
  }

  return (
    <>
      {isOwner ? (
        <form onSubmit={share} noValidate className="px-5">
          <label htmlFor={emailId} className="sr-only">
            Email address
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={emailId}
              type="email"
              autoComplete="off"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${emailId}-error` : undefined}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-panel px-3 text-sm shadow-xs outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
            <div className="flex gap-2">
              <select
                aria-label="Access for this person"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as ShareRole)}
                className={selectClass}
              >
                <option value="editor">Can edit</option>
                <option value="viewer">Can view</option>
              </select>
              <Button type="submit" variant="primary" disabled={busy} className="flex-1 sm:flex-none">
                {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                Share
              </Button>
            </div>
          </div>
          {error ? (
            <p id={`${emailId}-error`} role="alert" className="mt-2 text-[13px] text-bad">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}

      <section aria-labelledby="people-heading" className="mt-5 min-h-0 flex-1 overflow-y-auto border-t border-line px-5 py-4">
        <h3 id="people-heading" className="text-[13px] font-medium text-ink-2">
          People with access
        </h3>
        {loadError ? (
          <p role="alert" className="mt-3 text-sm text-bad">
            {loadError}{" "}
            <button type="button" className="font-medium underline" onClick={reload}>
              Try again
            </button>
          </p>
        ) : !people ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-3">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Loading…
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {people.map((entry) => (
              <li key={entry.user.id} className="flex items-center gap-3 py-1.5">
                <Avatar id={entry.user.id} name={entry.user.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {entry.user.name}
                    {entry.user.id === me.id ? <span className="font-normal text-ink-3"> (you)</span> : null}
                  </p>
                  <p className="truncate text-[13px] text-ink-3">{entry.user.email}</p>
                </div>
                {entry.role === "owner" ? (
                  <span className="text-[13px] text-ink-3">Owner</span>
                ) : isOwner ? (
                  <select
                    aria-label={`Access for ${entry.user.name}`}
                    value={entry.role}
                    onChange={(e) => void change(entry, e.target.value as ShareRole | "remove")}
                    className={selectClass}
                  >
                    <option value="editor">Can edit</option>
                    <option value="viewer">Can view</option>
                    <option value="remove">Remove access</option>
                  </select>
                ) : entry.user.id === me.id ? (
                  <span className="flex items-center gap-2">
                    <span className="text-[13px] text-ink-3">{roleLabel(entry.role)}</span>
                    <Button size="sm" variant="ghost" onClick={() => void leave()}>
                      Leave
                    </Button>
                  </span>
                ) : (
                  <span className="text-[13px] text-ink-3">{roleLabel(entry.role)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3.5">
        <p className="text-[13px] text-ink-3">Only the people listed can open this link.</p>
        <Button size="sm" onClick={() => void copyLink()}>
          {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </>
  );
}
