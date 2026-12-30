import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Autosave, type SaveFn, type SaveResult } from "@/lib/client/autosave";
import type { DocContent } from "@/lib/editor/content";
import type { ConflictDetails } from "@/lib/server/documents";

import { doc } from "./support/db";

const timers = { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as never) };

/** A server we control: each call waits until the test answers it. */
function fakeServer() {
  const calls: { content: DocContent; base: number; answer: (r: SaveResult) => void }[] = [];
  const save: SaveFn = (content, base) =>
    new Promise((resolve) => calls.push({ content, base, answer: resolve }));
  const ok = (revision: number): SaveResult => ({ ok: true, revision, updatedAt: `2027-01-01T00:00:0${revision}Z` });
  return { calls, save, ok };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("autosave", () => {
  it("waits for a pause in typing and sends one save for many edits", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    autosave.change(doc("H"));
    await vi.advanceTimersByTimeAsync(300);
    autosave.change(doc("Hi"));
    await vi.advanceTimersByTimeAsync(300);
    autosave.change(doc("Hi!"));
    expect(autosave.snapshot.status).toBe("pending");
    expect(server.calls).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(700);
    expect(server.calls.map((c) => [c.content, c.base])).toEqual([[doc("Hi!"), 1]]);
    expect(autosave.snapshot.status).toBe("saving");

    server.calls[0]!.answer(server.ok(2));
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "saved", revision: 2 });
    expect(autosave.hasUnsavedChanges).toBe(false);
  });

  it("saves edits made during a save right after it, from the new revision", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    autosave.change(doc("one"));
    await vi.advanceTimersByTimeAsync(700);
    autosave.change(doc("one two"));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(server.calls).toHaveLength(1); // never two requests at once

    server.calls[0]!.answer(server.ok(2));
    await settle();
    expect(server.calls[1]).toMatchObject({ content: doc("one two"), base: 2 });
    server.calls[1]!.answer(server.ok(3));
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "saved", revision: 3 });
  });

  it("stops on a conflict and keeps the edits until the person chooses", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    const theirs: ConflictDetails = { revision: 5, content: doc("theirs"), updatedAt: "2027-01-01T00:00:00Z", updatedBy: { name: "Ben" } };

    autosave.change(doc("mine"));
    await vi.advanceTimersByTimeAsync(700);
    server.calls[0]!.answer({ ok: false, kind: "conflict", message: "Ben saved changes while you were editing.", details: theirs });
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "conflict", conflict: theirs });
    expect(autosave.hasUnsavedChanges).toBe(true);

    // More typing doesn't save over Ben's work behind the person's back.
    autosave.change(doc("mine, more"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toHaveLength(1);

    autosave.keepMine();
    await settle();
    expect(server.calls[1]).toMatchObject({ content: doc("mine, more"), base: 5 });
    server.calls[1]!.answer(server.ok(6));
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "saved", revision: 6, conflict: null });
  });

  it("can take the other person's version instead, dropping the unsaved edits", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    autosave.change(doc("mine"));
    await vi.advanceTimersByTimeAsync(700);
    server.calls[0]!.answer({
      ok: false,
      kind: "conflict",
      message: "x",
      details: { revision: 4, content: doc("theirs"), updatedAt: "t", updatedBy: null },
    });
    await settle();
    autosave.acceptServer(4);
    expect(autosave.snapshot).toMatchObject({ status: "saved", revision: 4 });
    expect(autosave.hasUnsavedChanges).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toHaveLength(1);
  });

  it("retries a failed save with growing delays and keeps the newest edits", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    autosave.change(doc("a"));
    await vi.advanceTimersByTimeAsync(700);
    server.calls[0]!.answer({ ok: false, kind: "retryable", message: "You're offline." });
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "retrying", message: "You're offline." });

    autosave.change(doc("ab")); // typing while offline
    await vi.advanceTimersByTimeAsync(999);
    expect(server.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(server.calls[1]!.content).toEqual(doc("ab"));

    server.calls[1]!.answer({ ok: false, kind: "retryable", message: "You're offline." });
    await settle();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(server.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    server.calls[2]!.answer(server.ok(2));
    await settle();
    expect(autosave.snapshot).toMatchObject({ status: "saved", revision: 2, message: null });
  });

  it("treats a thrown error (no network at all) as retryable", async () => {
    const save: SaveFn = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({ ok: true, revision: 2, updatedAt: "t" });
    const autosave = new Autosave(save, { revision: 1 }, timers, 700);
    autosave.change(doc("a"));
    await vi.advanceTimersByTimeAsync(700);
    expect(autosave.snapshot.status).toBe("retrying");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(autosave.snapshot.status).toBe("saved");
  });

  it("stops on an error a retry can't fix, and can be retried by hand", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    autosave.change(doc("a"));
    await vi.advanceTimersByTimeAsync(700);
    server.calls[0]!.answer({ ok: false, kind: "fatal", message: "You can view this document but not edit it." });
    await settle();
    expect(autosave.snapshot.status).toBe("failed");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toHaveLength(1);

    autosave.retry();
    await settle();
    expect(server.calls).toHaveLength(2);
  });

  it("flush saves at once, and stops after one attempt when offline", async () => {
    const save = vi.fn<SaveFn>().mockResolvedValue({ ok: false, kind: "retryable", message: "offline" });
    const autosave = new Autosave(save, { revision: 1 }, timers, 700);
    autosave.change(doc("a"));
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(autosave.snapshot.status).toBe("retrying");
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("tells subscribers about every change of state", async () => {
    const server = fakeServer();
    const autosave = new Autosave(server.save, { revision: 1 }, timers, 700);
    const seen: string[] = [];
    autosave.subscribe((s) => seen.push(s.status));
    autosave.change(doc("a"));
    await vi.advanceTimersByTimeAsync(700);
    server.calls[0]!.answer(server.ok(2));
    await settle();
    expect(seen).toEqual(["pending", "saving", "saved"]);
  });
});
