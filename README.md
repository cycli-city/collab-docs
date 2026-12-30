# Margin

[![CI](https://github.com/cycli-city/collab-docs/actions/workflows/ci.yml/badge.svg)](https://github.com/cycli-city/collab-docs/actions/workflows/ci.yml)

A small collaborative document editor. Write with rich text, turn Word, Markdown and text files
into documents, share them with people who can edit or only view, and never lose work to someone
else's save.

**[Live demo](https://margin-docs-one.vercel.app)** · [Architecture and decisions](docs/architecture.md) ·
[AI workflow](docs/ai-workflow.md) · [What's in this submission](SUBMISSION.md)

![Margin's landing page: "write together. lose nothing."](docs/images/landing-dark.png)

## Try it

The sign-in page has one-click demo accounts. To sign in by hand, the password for all three is
`margin-demo`.

| Account | Email | What it shows |
|---|---|---|
| Ava Patel | `ava@example.com` | Owns two documents. One is shared with Ben (can edit) and Chloe (can view). Has one document she can edit and one she can only view. |
| Ben Okafor | `ben@example.com` | An editor on Ava's product brief. |
| Chloe Martin | `chloe@example.com` | A viewer on Ava's product brief: no toolbar, and the server refuses her edits. |

You can also create your own account, which starts empty. Anyone can share with it by email.

**A two-minute tour of the parts that are easy to miss:**

1. Sign in as Ava and open *Patient intake redesign*. In a private window, sign in as Ben and open
   the same document. Each sees the other's avatar, and Ben's edits appear on Ava's screen within
   a few seconds.
2. Type in both windows at the same moment. The second save is refused rather than overwriting
   the first, and that person chooses which version to keep. Either way, the other version stays
   in **⋯ › Version history**, where it can be restored.
3. Click the highlighted *one in five* to read Ben's comment, and reply. To start your own, select
   a phrase and press Ctrl/⌘+Alt+M.
4. Select a sentence, choose ✨ › Make shorter, and compare before you accept.
5. Sign in as Chloe. The document is view-only, and that's enforced by the server, not just by a
   hidden toolbar. She can read comments but not add them.
6. On the home page, drop a `.docx` or `.md` file anywhere to make it a new document.

## What works

- **Writing.** Create, rename, edit and reopen documents. Formatting: bold, italic, underline,
  strikethrough, headings 1 to 3, bulleted and numbered lists, quotes, code and links. Keyboard
  shortcuts and Markdown shortcuts work too: `# ` for a heading, `- ` for a list, `1. ` for a numbered list.
- **Saving.** Changes save as you type, and the status is always visible: saved, saving, offline
  and retrying, or not saved and why. Ctrl/⌘+S saves at once. Leaving with unsaved changes warns you.
- **Importing.** `.docx`, `.md` and `.txt` files up to 4 MB become new documents. Headings,
  emphasis, underline, lists, quotes, code and links carry over. Images, tables and comments
  don't, and the import dialog says so.
- **Sharing.** Every document has one owner. The owner shares by email with **Can edit** or
  **Can view**, and can change or remove access. Anyone can leave a document shared with them.
  The home page lists *Owned by you* and *Shared with you* separately, with your role on each.
- **Working at the same time.** You see who else has the document open and whether they're
  typing. If you're not typing, other people's saves load on their own. A save made from an
  out-of-date copy is refused (409), and you choose between your version and theirs.
- **Comments.** Select text and comment on it (Ctrl/⌘+Alt+M). People reply, resolve and
  reopen, and can delete their own comments. The comment is attached to the words themselves, so
  it moves with them as the text changes. If the words are deleted, the thread stays and says so.
  Owners and editors comment, and viewers read along. New comments reach everyone within seconds.
- **Writing assistant (AI).** Select text and choose ✨ to make it clearer, shorter, or to fix
  spelling and grammar. Or use **⋯ › Summarize with AI**. It only suggests: you see the
  suggestion, can edit it, and choose whether to use it. An accepted rewrite is an ordinary edit,
  so it's saved, in history and undoable. It runs on Groq's free tier, falls back between three
  models when one is busy, and allows 20 requests per person per day. Without a key it simply
  isn't shown.
- **History.** Each person's editing session is one entry. Preview any entry, and restore it as a
  new version, so a restore can be undone too.
- **Export.** Download as Markdown, or print and save as PDF from the browser.

### Left out on purpose

- **Real-time co-editing.** Merging keystrokes needs a CRDT (such as Yjs) and a WebSocket server,
  which Vercel can't host. That would mean a second service to keep running, and it's where demos
  usually break. Margin catches conflicts instead and never overwrites silently. The
  [architecture note](docs/architecture.md#5-polling-not-websockets) covers the tradeoff and how
  Yjs would slot in.
- **Suggestion mode, images and tables.** Each is its own project. Doing them shallowly would
  have come at the expense of the core.
- **Invites for people without an account, password reset, single sign-on.** Sharing works with
  existing accounts, and anyone can sign up.

## Screenshots

| | |
|---|---|
| ![Your desk: documents as sheets, with who's on each and what's waiting](docs/images/home.png) | ![The editor, with a collaborator present](docs/images/editor.png) |
| *Your desk: documents as sheets, with who's on each and what's waiting* | *The editor: floating toolbar, presence, comments and ⌘K* |
| ![The landing page in light mode](docs/images/landing-light.png) | ![A save conflict: the person chooses, nothing is overwritten](docs/images/conflict.png) |
| *The landing page, in light mode with the Signal accent* | *Two people saved at once. The second sees both choices, and nothing is lost.* |
| ![Comments attached to the words they're about](docs/images/comments.png) | ![Version history, with preview and restore](docs/images/history.png) |
| *Comments attached to the words, with replies and resolve* | *Version history: preview any session, and restore it* |
| ![The writing assistant suggesting a shorter version](docs/images/assistant-rewrite.png) | ![An AI summary of the document](docs/images/assistant-summary.png) |
| *The writing assistant suggests, and you decide* | *Summarize with AI, for anyone with access* |
| ![Sharing with an editor and a viewer](docs/images/share.png) | ![Sign-in, with one-click demo accounts](docs/images/sign-in-dark.png) |
| *Share by email as Can edit or Can view* | *One-click demo accounts, shown in dark mode* |

<p>
  <img src="docs/images/phone-home.png" alt="The document list on a phone" width="260">
  <img src="docs/images/phone-editor.png" alt="The editor on a phone" width="260">
  <img src="docs/images/phone-comments.png" alt="Comments on a phone" width="260">
</p>

## Run it locally

You need Node 22. **You don't need a database.**

```bash
npm install
npm run dev
```

Open http://localhost:3000. On the first request, Margin creates a Postgres database in `.data/`
using [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly), applies the migrations and
adds the demo accounts. Delete `.data/` to start over.

To turn on the writing assistant, set `GROQ_API_KEY` to a free key from
[console.groq.com](https://console.groq.com/keys). To use your own Postgres instead, set `DATABASE_URL`, then run `npm run db:migrate` and
`npm run db:seed`. Every setting is in [.env.example](.env.example).

## Tests

```bash
npm test         # 169 unit and integration tests, about 7 seconds
npm run e2e      # 32 browser tests on a production build: desktop and phone, about 45 seconds
npm run lint && npm run typecheck
```

- **Integration tests** run the services against a real Postgres (in-memory PGlite, with the real
  migrations). They cover the whole permission model as a matrix (four roles × 15 actions),
  conflict detection including two saves racing, version history, sign-in throttling, and import
  of real Word files built in the test.
- **The writing assistant** is tested against a recording stand-in model: permissions, the daily
  limit, output cleaning, prompt framing, and fallback when Groq is out of quota or failing. No
  test calls Groq. It was also checked by hand against the real API, including a document that
  tries to give the model instructions.
- **The autosave state machine** is tested on its own, with fake timers: debouncing, edits during
  a save, conflicts, retries with backoff, and the offline case.
- **Browser tests** sign in as several people at once in separate browsers. They check sharing
  from each side, live updates, a forced save conflict, a comment thread passed between three
  people, import and export, and keyboard use.
  Every screen is checked with axe (WCAG 2.2 AA) in light and dark mode, with no sideways
  scrolling on a phone.
- **CI** runs all of it on every push, with the browser tests against a real Postgres service.
- **The live site** passes the same browser suite: `E2E_BASE_URL=https://margin-docs-one.vercel.app npm run e2e`.
  The assistant tests are left out there, because they use the stand-in model.

## Deploy

Margin runs on **Vercel** (the app) and **Neon** (Postgres). Both have free plans that need no card.

1. Import the repository at [vercel.com/new](https://vercel.com/new). Leave the settings as they are.
2. In the project, open **Storage › Create Database › Neon**, and connect it to the project. This
   sets `DATABASE_URL`. Optionally, add `GROQ_API_KEY` under **Settings › Environment Variables**
   to turn on the writing assistant.
3. Redeploy. Each deploy runs `vercel-build`, which applies migrations, adds the demo accounts
   if they're missing, then builds.

A deploy without a database fails straight away and says what to connect, rather than shipping a
site that errors.

## Project layout

```
app/                 Pages and the API (app/api/*, one folder per resource)
components/          UI: editor/, home/, auth/, and shared ui/ primitives
lib/access-rules.ts  Who may do what, as one table
lib/server/          Services: auth, access, documents, sharing, comments, assistant, versions, presence, import
lib/editor/          The document schema, shared by the editor, the server check, import and export
lib/client/          The browser's API client and the autosave state machine
lib/db/              Schema, connection (Postgres or PGlite) and demo data
drizzle/             SQL migrations
tests/  e2e/         Integration tests, and browser tests
```

## Security and privacy

- Passwords are hashed with scrypt. Sessions are random tokens in `HttpOnly`, `SameSite=Lax`
  cookies, and only a hash of each token is stored.
- Repeated failed sign-ins for the same email from the same address are refused for 15 minutes,
  so a stranger can't lock someone out.
- Every write must come from Margin's own origin. Pages carry a nonce-based Content Security
  Policy, and framing is refused.
- Access is checked on the server for every request, in one place. A document you can't access
  returns 404 whether or not it exists, so links reveal nothing.
- Documents are validated against the editor's schema before they're stored. Imports pass
  through the same check, which drops anything the editor can't show, such as scripts and styles.
- The writing assistant sends text to Groq only when someone asks it to, and says so in the
  dialog. The key stays on the server, and nothing the model returns is inserted without the
  person accepting it, as plain text.
- The demo says not to store patient or other personal health information. Real health data
  would need encryption at rest per tenant, audit logs and a BAA with each hosting provider.

## Limitations

- Collaborators see each other's changes within about 5 seconds, not as they type. Conflicts are
  resolved per document (yours or theirs), not merged.
- The demo accounts are shared by everyone who tries the live site, so what you see there may
  include other reviewers' changes.
- There's no email verification, password reset or session list.
