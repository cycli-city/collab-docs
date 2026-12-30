import { expect, type Page, test } from "@playwright/test";

import { asSomeoneElse, BEN, CHLOE, createDocument, editorOf, expectAccessible, expectSaved, share, signUpNew } from "./support";

async function documentWithText(page: Page, text: string) {
  const id = await createDocument(page.request, "Review notes");
  const response = await page.request.put(`/api/documents/${id}/content`, {
    data: { baseRevision: 1, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } },
  });
  expect(response.ok()).toBe(true);
  return id;
}

/** Selects the first occurrence of `words` in the editor, the way a person drags over them. */
async function select(page: Page, words: string) {
  await editorOf(page).evaluate((el, target) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(target);
      if (at === -1) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + target.length);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    throw new Error(`"${target}" isn't in the document`);
  }, words);
}

test("comment on words, reply as someone else, resolve, and read as a viewer", async ({ page, browser }) => {
  await signUpNew(page, "Ava Comments");
  const id = await documentWithText(page, "We will launch the intake form in March across three clinics.");
  await share(page.request, id, BEN.email, "editor");
  await share(page.request, id, CHLOE.email, "viewer");

  // Ava selects a phrase and comments on it.
  await page.goto(`/d/${id}`);
  await editorOf(page).click();
  await select(page, "in March");
  await page.getByRole("toolbar", { name: "Formatting", exact: true }).getByRole("button", { name: "Comment" }).click();
  const panel = page.getByRole("complementary", { name: "Comments" });
  await expect(panel.getByText("in March")).toBeVisible();
  await panel.getByLabel("Your comment").fill("Is March realistic with the accessibility fixes?");
  await panel.getByRole("button", { name: "Comment", exact: true }).click();
  const thread = panel.getByRole("article", { name: "Comment thread on “in March”" });
  await expect(thread).toContainText("Is March realistic");
  // The anchor is in the text and saved with it.
  await expect(editorOf(page).locator("[data-thread-id]")).toHaveText("in March");
  await expectSaved(page);
  await expectAccessible(page);

  // Ben sees one open comment, opens it from the highlighted words, and replies.
  const ben = await asSomeoneElse(browser, BEN.email);
  await ben.page.goto(`/d/${id}`);
  await expect(ben.page.getByRole("button", { name: "Comments, 1 open" })).toBeVisible();
  await editorOf(ben.page).locator("[data-thread-id]").click();
  const bensThread = ben.page.getByRole("complementary", { name: "Comments" }).getByRole("article");
  await bensThread.getByLabel("Reply to this thread").fill("Only if the fixes land by mid-February.");
  await bensThread.getByRole("button", { name: "Send reply" }).click();
  await expect(bensThread).toContainText("Only if the fixes land by mid-February.");

  // Ava's open panel picks up Ben's reply on its own.
  await expect(thread).toContainText("Only if the fixes land by mid-February.", { timeout: 15_000 });

  // Chloe can read the thread but not take part, and the API agrees.
  const chloe = await asSomeoneElse(browser, CHLOE.email);
  await chloe.page.goto(`/d/${id}`);
  await chloe.page.getByRole("button", { name: "Comments, 1 open" }).click();
  const chloesPanel = chloe.page.getByRole("complementary", { name: "Comments" });
  await expect(chloesPanel.getByRole("article")).toContainText("Is March realistic");
  await expect(chloesPanel.getByLabel("Reply to this thread")).toHaveCount(0);
  await expect(chloesPanel.getByRole("button", { name: "Resolve thread" })).toHaveCount(0);
  const attempt = await chloe.page.request.post(`/api/documents/${id}/comments`, {
    data: { threadId: crypto.randomUUID(), quote: "three clinics", body: "Sneaky" },
  });
  expect(attempt.status()).toBe(403);

  // Resolving removes the highlight but keeps the conversation, ready to reopen.
  await thread.getByRole("button", { name: "Resolve thread" }).click();
  await expect(page.getByRole("button", { name: "Comments, 0 open" })).toBeVisible();
  await expect(editorOf(page).locator("[data-thread-id]")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await panel.getByRole("button", { name: "Resolved (1)" }).click();
  await panel.getByRole("button", { name: "Reopen thread" }).click();
  await expect(page.getByRole("button", { name: "Comments, 1 open" })).toBeVisible();

  await ben.context.close();
  await chloe.context.close();
});

test("a comment stays on its words while the text around it changes", async ({ page }) => {
  await signUpNew(page, "Ava Anchors");
  const id = await documentWithText(page, "Budget approved for the pilot.");
  await page.goto(`/d/${id}`);
  await editorOf(page).click();
  await select(page, "the pilot");
  await page.keyboard.press("ControlOrMeta+Alt+m");
  await page.getByLabel("Your comment").fill("Which clinics?");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByRole("article", { name: "Comment thread on “the pilot”" })).toBeVisible();

  // Type before the commented words; the anchor moves with them.
  await editorOf(page).press("ControlOrMeta+Home");
  await page.keyboard.type("Update: ");
  await expectSaved(page);
  await page.reload();
  await expect(editorOf(page)).toHaveText("Update: Budget approved for the pilot.");
  await expect(editorOf(page).locator("[data-thread-id]")).toHaveText("the pilot");

  // Delete the words, and the thread says its text is gone rather than vanishing.
  await page.getByRole("button", { name: "Comments, 1 open" }).click();
  await select(page, "the pilot");
  await page.keyboard.press("Backspace");
  await expect(page.getByText("The text this was on has been deleted.")).toBeVisible();
});
