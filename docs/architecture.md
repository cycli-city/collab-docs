# Architecture and decisions

## What I prioritised, and why

A document editor earns trust in three ways: your work is never lost, the right people (and only
they) can see it, and what you bring in arrives intact. I spent the timebox there, in that order,
and cut breadth to protect depth.

1. **The editing loop never loses work.** Autosave is a small, tested state machine, and every
   save names the revision it started from. A save made from an out-of-date copy is refused
   instead of overwriting. Every save is also kept in version history, so even "keep mine" in a
   conflict throws nothing away.
2. **Access control that's easy to verify.** Roles live in one table and are checked in one
   function. The tests try every action as every role.
3. **Imports that are safe and faithful.** Every format goes through the editor's own schema,
   which both validates and sanitises.
4. **Easy to review.** One-click demo accounts, `npm run dev` with no database to install, and a
   test suite that shows the behaviour rather than describing it.

The cost was real-time co-editing, suggestion mode, images and tables (see
[what was left out](../README.md#left-out-on-purpose)).

## Shape

```mermaid
flowchart LR
  subgraph Browser
    E[TipTap editor] --> A[Autosave state machine]
    P[Presence check-in, every 5 s]
  end
  subgraph Next.js on Vercel
    R[Route handlers, app/api] --> S[Services, lib/server]
    S --> X[requireAccess]
    PG[Pages, server components] --> S
  end
  A -- "PUT /content, baseRevision" --> R
  P -- "POST /presence" --> R
  S --> D[(Postgres: Neon in production, PGlite locally and in tests)]
```

- **One Next.js app** holds both the UI and the API. Route handlers are thin: parse with zod,
  call a service, return JSON. Pages call the same services directly, so the first paint of a
  document needs no extra request.
- **Services take the database as an argument** (`saveContent(db, userId, id, input)`). That
  keeps them free of framework code, and lets the tests run them against a fresh in-memory
  Postgres in milliseconds.
- **One document schema** (`lib/editor/extensions.ts`) is shared by the browser editor, the
  server's save check, the three importers and the Markdown export. They can't disagree about
  what a document may contain.

## Data model

| Table | Holds | Notes |
|---|---|---|
| `users` | Name, email (lower-cased), scrypt hash | |
| `sessions` | SHA-256 of the session token, expiry | A database leak gives no usable session |
| `documents` | Owner, title, content (ProseMirror JSON), excerpt, `revision` | `revision` goes up on every content save |
| `document_shares` | (document, user) → `editor` \| `viewer` | The owner isn't a row here, so they can't lose their own access |
| `document_versions` | Snapshots of title and content, with reason and author | One row per editing session; see below |
| `comment_threads` | Document, the quoted words, resolved by and when | The id is chosen by the browser, so the anchor and the thread are created together |
| `comments` | Thread, author, body | Deleting a thread's last comment deletes the thread |
| `presence` | (document, user) → last check-in, viewing or editing | Rows older than 20 s are ignored |
| `assistant_usage` | (user, day) → requests made | The per-person daily allowance |
| `sign_in_failures` | Hash of email and IP, time | Throttles password guessing |

Content is stored as **ProseMirror JSON in `jsonb`**, not HTML. It's what the editor works in, it
can be validated node by node, and it can't carry markup that would run in a browser.

## Decisions

Short records of the choices that shaped this, and what each one costs.

### 1. Conflicts are caught, not merged

A save sends `baseRevision`, and the update only applies `WHERE revision = baseRevision`. If
someone else saved first, the server answers 409 with their content, and the editor shows
*Ben saved changes while you were editing*, with **Keep mine** or **Use Ben's version**. Postgres
makes the check atomic, and a test races two saves to prove only one wins.
**Cost:** two people typing in the same document at the same moment must choose one version
rather than see both merged.

### 2. Every save is history, grouped into sessions

Each save writes into the person's current history entry, or starts a new one after 10 minutes,
or when someone else edited in between. So the newest entry always equals the current text, and
restoring or resolving a conflict never discards anything: the version being replaced is
already in history.
**Cost:** a long document edited often stores many full copies. Fine at this scale. At larger
scale, store diffs or prune old sessions.

### 3. The schema is the sanitiser

Markdown, Word (through mammoth) and text all become ProseMirror JSON, then pass the same
`parseContent` check as a save from the editor. Unknown nodes and marks are dropped, invalid
nesting is refused, and only `http`, `https` and `mailto` links are allowed. Raw HTML in a
Markdown file stays as visible text rather than becoming markup.
**Cost:** anything the editor can't show is lost on import, such as images and tables. The import
dialog says so up front.

### 4. One permission table, and 404 before 403

`lib/access-rules.ts` says which role may `read`, `edit`, `share` and `delete`, and
`requireAccess` is the only code that compares roles. With no access at all you get 404, the
same as for a document that doesn't exist, so a guessed link reveals nothing. A viewer gets 403,
with a message about asking the owner. Only the owner manages access; anyone can leave.
**Cost:** editors can't reshare. That's a deliberate, conservative default for team documents.

### 5. Polling, not WebSockets

Each open editor checks in every 5 seconds. One request records presence, returns who else is
here, and returns the current revision. An editor that's idle and behind loads the newer
content. Vercel functions can't hold sockets open, so WebSockets would mean a second service,
such as Hocuspocus on Fly, or Liveblocks.
**Cost:** up to 5 seconds of delay, and a small write every 5 seconds per open document.
**Path to real-time:** add Yjs with `y-prosemirror`, a Hocuspocus server that authenticates with
the same session, and keep Postgres as the record by saving Yjs snapshots through the same
`saveContent`. Access control, history and import would stay as they are.

### 6. Comments are anchored by a mark in the text

A comment thread's anchor is a `comment` mark, with the thread id, on the words themselves. The
conversation lives in its own tables. Because the anchor is part of the content, it moves with
the words through typing, other people's saves, conflicts, history and restores, with no position
bookkeeping. Deleting the words deletes the anchor, but not the thread, which then says its text
is gone. Resolving keeps the anchor and drops the highlight, so reopening puts it back. Imported
files can't bring anchors in, and Markdown exports leave them out.
**Cost:** placing an anchor is an edit, so only people who can edit can comment. A separate
*commenter* role would need anchors stored outside the content, mapped through every change.

### 7. The AI writing assistant suggests; people decide

Rewrite (clearer, shorter, fix grammar) and summarise run on the server, through Groq. The key
never reaches the browser. Nothing the model writes changes a document until the person accepts
it, and they can edit the suggestion first. An accepted rewrite goes in as plain text through the
normal save path, so it's validated, in history and undoable. Document text is treated as
untrusted input: it's sent in a delimited block with an instruction to treat it as content. That
was checked against the real API with a document that tries to give the model orders.
Rewriting needs edit access, and anyone with access can summarise. Each person gets 20 requests a
day. The free tier allows each model 100 requests a day, so the client falls back between three
models when one is out of quota or overloaded. Without a key, the feature isn't shown.
**Cost:** a rewrite replaces formatting in the selection with plain text (the dialog warns when
the selection has any), and text leaves Margin for Groq when someone asks, so the dialog says so.

### 8. Postgres everywhere, without installing one

Production uses Neon. Local development and the integration tests use PGlite, Postgres compiled
to WebAssembly, so `npm run dev` works on a fresh clone and every test file gets a clean,
migrated database in about a second. CI also runs the browser tests against a real Postgres
service, so the production driver is tested too.
**Cost:** two drivers behind one Drizzle interface. The browser tests in CI keep them honest.

### 9. Next.js for both the UI and the API

One deploy, one language, shared types between the API and the UI, and server components that
read data without an extra round trip.
**Cost:** the API is tied to Next.js routing. The services under `lib/server` aren't, so moving
to a separate API would mean rewriting only the thin route handlers.

### 10. Security defaults, not an afterthought

scrypt, hashed session tokens, `SameSite=Lax` cookies plus an origin check on every write, a
nonce-based Content Security Policy, no framing, and sign-in throttling keyed on email and IP
together, so a stranger can't lock someone out.
**Cost:** a strict CSP means every page renders per request. Margin's pages are per person
anyway.

### 11. Accessibility checked by machine, then by hand

Radix primitives handle focus, Escape and screen-reader semantics for dialogs, menus and the
toolbar. Toggles report `aria-pressed`, and save problems are announced. Axe runs on every
screen in both colour schemes. The browser tests found and fixed: toolbar clicks stealing focus
from the text, dialogs dropping focus on close, a scrolling panel unreachable by keyboard, and a
button whose spoken name didn't match its visible text.

## What would change at scale

- Content larger than a few hundred KB: send diffs, or move to Yjs updates.
- Many people in one document: Server-Sent Events or WebSockets for presence, with fewer writes.
- History: prune or compress old sessions, and keep diffs instead of copies.
- Sharing: invite by email before an account exists, plus groups, link sharing and an audit log.
- Comments: notifications and @mentions, and a commenter role (anchors stored outside the content).
