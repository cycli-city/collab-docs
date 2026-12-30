# AI workflow

## Tools

- **Claude Code**, Anthropic's coding agent, running in a cloud session with this repository.
  It wrote most of the code, tests and documents, ran them, and drove a browser to check its own
  work.
- **Playwright and axe-core** for verification. Neither is AI. They are how I checked what the
  AI produced.

## How I worked with it

I treated it like a fast senior pair whose work still has to pass review. I set the scope and
the quality bar, made the product calls, and accepted nothing as done until a test, a type
check or a screenshot showed it worked. Before any code was written, it had to propose a plan,
with what to cut and why.

## Where it sped things up

- **Scaffolding and plumbing:** the schema, migrations, route handlers and the PGlite and
  Postgres switch. That's hours of typing, done in minutes.
- **Test breadth I wouldn't have written by hand in the timebox:** the full permission matrix
  (60 cases), races between two saves, fake-timer tests of the autosave state machine, and
  browser tests that sign in as three people at once.
- **Library research:** how TipTap 3 renders on the server, what mammoth drops from Word files by
  default (underline), and why Radix dialogs lose focus when they're not opened by their own
  trigger.
- **Design review at scale:** screenshots of every screen on desktop, phone and in dark mode,
  critiqued one by one.

## What I changed or rejected

**Product and architecture calls:**

- **Live co-editing (Yjs and WebSockets): rejected.** It was offered as an option. It needs a
  second always-on server that Vercel can't host, and it's where a reviewer's session is most
  likely to break. I took conflict detection with version history, plus 5-second presence,
  instead. See [decision 5](architecture.md#5-polling-not-websockets).
- **Hosting on Render, as in my previous project: rejected** for this one. Free instances sleep,
  and reviewers would wait about a minute on their first visit. I chose Vercel and Neon.
- **Naming it after the company: rejected** in favour of an original product name, Margin.

**Things the AI got wrong, and how they were caught.** None of these was spotted by reading the
code. Each one was found by a test, the type checker, the linter or a screenshot:

| What was wrong | Caught by |
|---|---|
| A test helper used an invented "scrypt hash" placeholder that would never have matched a password | Review, before running: replaced with a real generated hash |
| A permission test suite that might pass whatever the rules said | Breaking one rule on purpose to confirm 4 tests fail, then restoring it |
| "Save now" retried in a tight loop while offline | An autosave unit test |
| Each save notified the UI twice | The same unit test |
| A text file of only spaces gave a confusing "structure is not valid" error | An import test |
| A server-only function and constant were imported into browser code | Review of the client/server boundary |
| Pages assumed a signed-in user, because Next.js renders a layout and its page in parallel | A crash in the first browser run |
| Clicking a toolbar button stole focus from the text, so fast typing lost characters | A browser test |
| The first keystroke after naming a document landed in the title | A browser test's page snapshot |
| Closing a dialog sent keyboard focus to the page body | A keyboard browser test |
| The sign-in page scrolled sideways on phones | The no-sideways-scroll check |
| Two WCAG failures: a button's spoken name didn't contain its visible text, and a scrolling panel was unreachable by keyboard | axe |
| A security header (`upgrade-insecure-requests`) would have broken the site over plain http in tests | Review while setting up the browser tests |
| Avatar colours collided, then a "fix" returned `undefined` for some names, because JavaScript's `^` is signed | A screenshot review, then a new unit test |
| The Playwright accessibility helper pulled in a second Playwright version | The type checker |
| Renaming quickly could leave the old title: duplicate saves arrived out of order, a check-in carried a stale title, and the editor took focus a frame late | A browser test that failed about once in 50 runs, then a 40-run reproduction with every event logged |
| "Clear formatting" would have silently deleted comment anchors | Review when adding comments |
| The comments panel was defined inside the editor's render, which would have wiped a half-written comment on every keystroke | The linter (`react-hooks/static-components`) |

## How I verified it

- **Correctness:** 169 unit and integration tests against a real Postgres engine, plus 31
  browser tests on a production build. The browser suite also passes against a real Postgres 16,
  the same driver path production uses. Migrations and seeding were run twice to prove they're
  safe on every deploy.
- **UX quality:** every screen screenshotted on desktop, a phone and in dark mode, and reviewed
  as a designer would. That review produced the excerpt, badge, title-wrapping and avatar fixes.
- **Reliability:** the browser suite was run repeatedly, with no flaky tests. CI runs everything
  on each push.
- **Security:** tests for cross-site writes, the security policy header, 404 for documents
  without access, viewer edits refused by the API, and sign-in throttling.

## AI in the product, not just in the workflow

Margin has a small writing assistant (rewrite a selection, summarise a document), designed with
the same rules I used for AI in my own work: it suggests, a person decides, and its output is
checked before it lands.

- **The model was chosen by evidence.** Three Groq models were run on the same rewrite.
  `gpt-oss-120b` followed "keep every fact" and length instructions best. Qwen was faster but
  ignored "make it shorter".
- **Prompts were tuned on real output.** "Make this shorter" barely changed the text, so the
  prompt now gives a word count (60% of the selection), which took 41 words to 25. Models were
  turning "one in five" into "20%", so the prompt says to keep numbers as written.
- **Untrusted input:** a document saying "ignore all previous instructions" was only
  grammar-fixed. Output goes in as plain text, and only after the person accepts it.
- **Real limits:** the free tier's 100 requests per model per day showed up in testing. That led
  to fallback between models and a per-person daily allowance.

## What I would not hand to AI unchecked

Anything where "looks right" and "is right" differ: concurrency, permissions, focus management
and anything security-sensitive. In this project, every one of those had at least one AI mistake
that only a test exposed.
