import { expect, type Page, test } from "@playwright/test";

import { asSomeoneElse, CHLOE, createDocument, editorOf, expectAccessible, expectSaved, share, signUpNew } from "./support";

async function documentWithText(page: Page, text: string) {
  const id = await createDocument(page.request, "Launch plan");
  await page.request.put(`/api/documents/${id}/content`, {
    data: { baseRevision: 1, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } },
  });
  return id;
}

async function select(page: Page, words: string) {
  await editorOf(page).evaluate((el, target) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(target);
      if (at === -1) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + target.length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      return;
    }
  }, words);
}

test("rewrite a selection with AI: review it, then replace or discard", async ({ page }) => {
  await signUpNew(page, "Ava Assistant");
  const id = await documentWithText(page, "We will launch the intake form in March across three clinics.");
  await page.goto(`/d/${id}`);
  await editorOf(page).click();
  await select(page, "launch the intake form");

  await page.getByRole("button", { name: "Rewrite with AI" }).click();
  await page.getByRole("menuitem", { name: "Make clearer" }).click();
  const dialog = page.getByRole("dialog", { name: "Make clearer" });
  await expect(dialog.getByText("launch the intake form", { exact: true })).toBeVisible();
  const suggestion = dialog.getByLabel("Suggestion");
  await expect(suggestion).toHaveValue("LAUNCH THE INTAKE FORM");
  await expect(dialog.getByText(/sent to Groq to write this\. Margin doesn't store it\./)).toBeVisible();
  await expectAccessible(page);

  // The person has the last word: tweak the suggestion, then replace.
  await suggestion.fill("roll out the new intake form");
  await dialog.getByRole("button", { name: "Replace selection" }).click();
  await expect(editorOf(page)).toHaveText("We will roll out the new intake form in March across three clinics.");
  await expectSaved(page);

  // Discarding changes nothing.
  await select(page, "across three clinics");
  await page.getByRole("button", { name: "Rewrite with AI" }).click();
  await page.getByRole("menuitem", { name: "Make shorter" }).click();
  await expect(page.getByRole("dialog").getByLabel("Suggestion")).toHaveValue("across three clinics.");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(editorOf(page)).toHaveText("We will roll out the new intake form in March across three clinics.");

  // An accepted rewrite is an ordinary edit, so it's in history.
  await page.reload();
  await expect(editorOf(page)).toContainText("roll out the new intake form");
});

test("summarise a document: viewers read it, editors can put it at the top", async ({ page, browser }) => {
  await signUpNew(page, "Ava Summary");
  const id = await documentWithText(page, "A long plan about the March launch.");
  await share(page.request, id, CHLOE.email, "viewer");

  const chloe = await asSomeoneElse(browser, CHLOE.email);
  await chloe.page.goto(`/d/${id}`);
  await chloe.page.getByRole("button", { name: "Document actions" }).click();
  await chloe.page.getByRole("menuitem", { name: "Summarize with AI" }).click();
  const summary = chloe.page.getByRole("dialog", { name: "Summary" });
  await expect(summary.getByRole("list", { name: "Summary" }).getByRole("listitem")).toHaveText([
    "The first point of the document",
    "A second point",
  ]);
  await expect(summary.getByRole("button", { name: "Insert at top" })).toHaveCount(0);
  await expect(chloe.page.getByRole("button", { name: "Rewrite with AI" })).toHaveCount(0);
  await chloe.context.close();

  await page.goto(`/d/${id}`);
  await page.getByRole("button", { name: "Document actions" }).click();
  await page.getByRole("menuitem", { name: "Summarize with AI" }).click();
  await page.getByRole("button", { name: "Insert at top" }).click();
  await expect(editorOf(page).locator("h3")).toHaveText("Summary");
  await expect(editorOf(page).locator("ul > li")).toHaveText(["The first point of the document", "A second point"]);
  await expectSaved(page);
});
