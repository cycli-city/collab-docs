# Submission: Margin, a collaborative document editor

## Links

| | |
|---|---|
| Live product | LIVE_URL |
| Source code | https://github.com/cycli-city/collab-docs (also in this folder) |
| Walkthrough video | In [VIDEO_URL.txt](VIDEO_URL.txt) |

## Test accounts

The sign-in page has one-click buttons for these. To sign in by hand, the password for all three
is **`margin-demo`**.

| Account | Email | Shows |
|---|---|---|
| Ava Patel | `ava@example.com` | Owner of a brief shared with Ben (edit) and Chloe (view). Has one document she can edit and one she can only view. |
| Ben Okafor | `ben@example.com` | Editor on Ava's brief |
| Chloe Martin | `chloe@example.com` | Viewer on Ava's brief |

To see live presence and conflict handling, open the same document as Ava in one window and as
Ben in a private window. You can also create a fresh account on the sign-up page.

## What's included

| Item | Where |
|---|---|
| Source code | The whole repository |
| README, with local setup and run instructions | [README.md](README.md) |
| Architecture note: priorities, data model, decisions and their costs | [docs/architecture.md](docs/architecture.md) |
| AI workflow note | [docs/ai-workflow.md](docs/ai-workflow.md) |
| This file | SUBMISSION.md |
| Walkthrough video link | [VIDEO_URL.txt](VIDEO_URL.txt) |
| Screenshots | [docs/images/](docs/images) |
| Automated tests | `tests/` (124 unit and integration tests), `e2e/` (27 browser tests) |
| CI | [.github/workflows/ci.yml](.github/workflows/ci.yml) |

## Requirements, and where they're met

| Requirement | Status | Notes |
|---|---|---|
| Create, rename, edit, save and reopen documents | Done | Autosave with a visible status. Ctrl/⌘+S. A warning before leaving with unsaved changes. |
| Bold, italic, underline, headings, bulleted and numbered lists | Done | Plus strikethrough, quotes, code, links, undo and redo, and Markdown shortcuts |
| File upload in the workflow | Done | `.docx`, `.md`, `.txt` up to 4 MB become new documents. Limits are stated in the UI and README. |
| An owner, a way to grant access, owned and shared shown apart | Done | Owner, editor and viewer roles. Change or remove access, and leave. Separate *Owned by you* and *Shared with you* lists. |
| Persistence of documents, formatting and sharing | Done | Postgres (Neon). Content stored as validated ProseMirror JSON. |
| Setup and run instructions | Done | `npm install && npm run dev`, with no database to install |
| A working deployment | Done | See the live product link above |
| Validation and error handling | Done | zod on every input, the schema check on every save, clear messages throughout, retries when offline |
| At least one meaningful automated test | Done | 151 in all, including the full permission matrix and multi-person browser tests |
| Architecture note | Done | [docs/architecture.md](docs/architecture.md) |
| AI workflow note | Done | [docs/ai-workflow.md](docs/ai-workflow.md) |

**Optional stretch, done:** version history with restore, Markdown export and print to PDF,
role-based permissions (editor and viewer), and presence indicators that show who is viewing or
editing.

## What's incomplete or left out

- **Real-time co-editing.** Edits from others appear within about 5 seconds, and simultaneous saves
  are caught and resolved by choice, not merged. This was a deliberate cut, with the reasoning in
  [the architecture note](docs/architecture.md#5-polling-not-websockets).
- **Comments, suggestion mode, images and tables** aren't built.
- **Sharing needs an existing account.** There are no email invites yet.
- **No password reset or email verification.**

## What I'd build next, with 2 to 4 more hours

1. **Real-time co-editing:** Yjs with a Hocuspocus server that authenticates with the existing
   session, keeping Postgres as the store of record. Access control, history and import stay as
   they are.
2. **Comments anchored to text,** with resolve and reopen. That's the most-used collaboration
   feature after editing.
3. **Invites by email for people without accounts,** as pending shares that are claimed at sign-up.
