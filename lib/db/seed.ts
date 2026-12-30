import { randomUUID } from "node:crypto";

import type { JSONContent } from "@tiptap/core";
import { eq } from "drizzle-orm";

import { excerptOf, parseContent } from "@/lib/editor/content";
import { markdownToJson } from "@/lib/editor/markdown";
import { hashPassword } from "@/lib/server/password";

import type { Database } from "./client";
import { comments, commentThreads, documents, documentShares, documentVersions, type ShareRole, users } from "./schema";

/**
 * Demo accounts for reviewers. Between them they cover every state of the sharing model:
 * owned, shared with edit access and shared view-only. Safe to run on every deploy: it does
 * nothing once the first account exists.
 */
export const DEMO_PASSWORD = "margin-demo";

export const DEMO_USERS = [
  { key: "ava", name: "Ava Patel", email: "ava@example.com" },
  { key: "ben", name: "Ben Okafor", email: "ben@example.com" },
  { key: "chloe", name: "Chloe Martin", email: "chloe@example.com" },
] as const;

type Key = (typeof DEMO_USERS)[number]["key"];

type DemoThread = { on: string; comments: [Key, string][] };

const DEMO_DOCUMENTS: {
  owner: Key;
  title: string;
  daysAgo: number;
  shares: Partial<Record<Key, ShareRole>>;
  markdown: string;
  /** A comment thread on the first text node that is exactly `on`. */
  thread?: DemoThread;
}[] = [
  {
    owner: "ava",
    title: "Patient intake redesign: product brief",
    daysAgo: 1,
    shares: { ben: "editor", chloe: "viewer" },
    thread: {
      on: "one in five",
      comments: [
        ["ben", "Is this from the October funnel report? Worth linking it here."],
        ["ava", "Yes, I'll add the link before the review."],
      ],
    },
    markdown: `## Problem

New patients spend a median of **14 minutes** on our intake form, and *one in five* abandons it before booking. Most of that time goes to questions we already know the answer to, or that only apply to a few people.

## Goals

- Cut median completion time to under 6 minutes
- Ask each question only when it applies to the patient
- Let a patient stop and come back without losing answers

## Non-goals

- Changing what the clinic collects. <u>Clinical and legal review own the question list.</u>
- Insurance verification, which is a separate project

## Rollout

1. Prototype with five patients at the Lakeside clinic
2. Ship behind a flag to 10% of new bookings
3. Compare completion and abandonment for two weeks, then decide

## Open questions

- Do we need a paper fallback at the front desk?
- Who signs off on the wording of the consent step?`,
  },
  {
    owner: "ava",
    title: "Clinic onboarding checklist",
    daysAgo: 3,
    shares: {},
    markdown: `## Before go-live

1. Confirm opening hours and appointment types with the practice manager
2. Import the provider list and check every provider's specialties
3. Run a test booking end to end, including the confirmation message

## Go-live day

- Someone from our team is on call from **8 AM** to **6 PM** clinic time
- Front desk has the support number and the escalation path

## After a week

Review booking volume and every support ticket with the practice manager.`,
  },
  {
    owner: "ben",
    title: "Engineering sync notes",
    daysAgo: 0,
    shares: { ava: "editor" },
    markdown: `## This week

- Save-and-resume for the intake form is in review
- The appointment search endpoint now responds in **under 200 ms** at p95

## Decisions

1. Keep answers on the server, not in the browser, so a patient can resume on another device
2. Answers expire after *30 days* if the booking is never completed

## Follow-ups

- Ava: confirm the 30-day expiry with clinical review
- Ben: load test with a full day of traffic`,
  },
  {
    owner: "chloe",
    title: "Accessibility review: intake form",
    daysAgo: 2,
    shares: { ava: "viewer" },
    markdown: `## Summary

The new intake form passes automated checks. Testing with a screen reader and keyboard found **three issues** that block some patients.

## Issues

1. Date of birth uses three dropdowns with no shared label
2. Error messages appear in red only, with no text that says what is wrong
3. The progress bar is announced as "image"

## Recommendation

Fix all three before the 10% rollout. Each is <u>under a day of work</u>.`,
  },
];

export async function seed(db: Database): Promise<void> {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_USERS[0].email));
  if (existing) return;

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.transaction(async (tx) => {
    const created = await tx
      .insert(users)
      .values(DEMO_USERS.map(({ name, email }) => ({ name, email, passwordHash })))
      .returning({ id: users.id, email: users.email });
    const idOf = (key: Key) => {
      const email = DEMO_USERS.find((u) => u.key === key)!.email;
      return created.find((u) => u.email === email)!.id;
    };

    for (const doc of DEMO_DOCUMENTS) {
      const threadId = doc.thread ? randomUUID() : null;
      const json = markdownToJson(doc.markdown);
      if (doc.thread && threadId) anchor(json, doc.thread.on, threadId);
      const content = parseContent(json);
      const at = new Date(Date.now() - doc.daysAgo * 24 * 60 * 60 * 1000 - 45 * 60 * 1000);
      const ownerId = idOf(doc.owner);
      const [row] = await tx
        .insert(documents)
        .values({
          ownerId,
          title: doc.title,
          content,
          excerpt: excerptOf(content),
          updatedBy: ownerId,
          createdAt: at,
          updatedAt: at,
        })
        .returning({ id: documents.id });
      await tx.insert(documentVersions).values({
        documentId: row!.id,
        revision: 1,
        title: doc.title,
        content,
        reason: "edit",
        createdBy: ownerId,
        createdAt: at,
        updatedAt: at,
      });
      if (doc.thread && threadId) {
        await tx.insert(commentThreads).values({
          id: threadId,
          documentId: row!.id,
          quote: doc.thread.on,
          createdBy: idOf(doc.thread.comments[0]![0]),
          createdAt: at,
          updatedAt: at,
        });
        await tx.insert(comments).values(
          doc.thread.comments.map(([key, body], i) => ({
            threadId,
            authorId: idOf(key),
            body,
            createdAt: new Date(at.getTime() + (i + 1) * 20 * 60 * 1000),
          })),
        );
      }
      const shares = Object.entries(doc.shares) as [Key, ShareRole][];
      if (shares.length > 0) {
        await tx.insert(documentShares).values(
          shares.map(([key, role]) => ({ documentId: row!.id, userId: idOf(key), role, createdBy: ownerId })),
        );
      }
    }
  });
}

/** Adds a comment anchor to the first text node whose text is exactly `text`. */
function anchor(node: JSONContent, text: string, threadId: string): boolean {
  if (node.type === "text" && node.text === text) {
    node.marks = [...(node.marks ?? []), { type: "comment", attrs: { threadId } }];
    return true;
  }
  return (node.content ?? []).some((child) => anchor(child, text, threadId));
}
