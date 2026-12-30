# Submission: Margin, a collaborative document editor

## Links

| | |
|---|---|
| Live product | https://margin-docs-one.vercel.app |
| Source code | https://github.com/cycli-city/collab-docs |
| Walkthrough video | In `VIDEO_URL.txt` |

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

Everything is in the Google Drive folder, and the source code is also on GitHub.

| Item | In the Drive folder |
|---|---|
| Source code | `margin-source.zip`: the repository at the submitted commit. Also at https://github.com/cycli-city/collab-docs |
| README, with local setup and run instructions | `README.md` |
| Architecture note: priorities, data model, decisions and their costs | `architecture.md` |
| AI workflow note | `ai-workflow.md` |
| This file | `SUBMISSION.md` |
| Live product URL | `LIVE_URL.txt`: https://margin-docs-one.vercel.app |
| Walkthrough video URL | `VIDEO_URL.txt` |
| Screenshots | `Screenshots/` (no extra setup steps are needed; the demo accounts work with one click) |
| Readable copies | `Readable copies (Google Docs)/`: the same three notes as Google Docs |

Inside the source code: `tests/` (169 unit and integration tests), `e2e/` (32 browser tests), and CI
in `.github/workflows/ci.yml`.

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
| At least one meaningful automated test | Done | 201 in all, including the full permission matrix and multi-person browser tests |
| Architecture note | Done | `architecture.md` |
| AI workflow note | Done | `ai-workflow.md` |

**Optional stretch: all five are done.**

| Stretch item | What's there |
|---|---|
| Real-time collaboration indicators | Avatars show who has the document open and who is typing. Others' saves load within about 5 seconds. |
| Commenting | Comments attached to the selected words, with replies, resolve and reopen, and deleting your own. They survive edits, and say so when their text is deleted. |
| Version history | One entry per editing session, with preview and restore. A restore can itself be undone. |
| Export to PDF or Markdown | Markdown download, and print or save as PDF |
| Role-based permissions | Owner, editor and viewer, all checked on the server |

**Beyond the brief: an AI writing assistant** (it's an AI-native role). Rewrite a selection, or
summarise a document, on Groq's free tier. It only suggests, and the person accepts, edits or
discards. Each person gets a daily allowance, and requests fall back between models when one is
busy. See [decision 7](https://github.com/cycli-city/collab-docs/blob/main/docs/architecture.md#7-the-ai-writing-assistant-suggests-people-decide).

## What's incomplete or left out

- **Real-time co-editing.** Edits from others appear within about 5 seconds, and simultaneous saves
  are caught and resolved by choice, not merged. This was a deliberate cut, with the reasoning in
  [the architecture note](https://github.com/cycli-city/collab-docs/blob/main/docs/architecture.md#5-polling-not-websockets).
- **Suggestion mode (tracked changes), images and tables** aren't built. Comments have no
  notifications or @mentions yet.
- **Sharing needs an existing account.** There are no email invites yet.
- **No password reset or email verification.**

## What I'd build next, with 2 to 4 more hours

1. **Real-time co-editing:** Yjs with a Hocuspocus server that authenticates with the existing
   session, keeping Postgres as the store of record. Access control, history and import stay as
   they are.
2. **Suggestion mode:** edits by people with a new *suggester* role are recorded as proposed
   insertions and deletions, built on the same mark approach as comments, for the owner to accept
   or reject.
3. **Invites by email for people without accounts,** as pending shares that are claimed at sign-up.
