import { expect, test } from "@playwright/test";

import { asSomeoneElse, BEN, createDocument, editorOf, expectSaved, share, signUpNew } from "./support";

test("two people editing at once: the second save is caught, and nothing is lost", async ({ page, browser }) => {
  await signUpNew(page, "Ava Again");
  const id = await createDocument(page.request, "Busy document");
  await share(page.request, id, BEN.email, "editor");

  // Hold back this editor's check-ins, so it can't pick up Ben's save before typing.
  await page.route(`**/api/documents/${id}/presence`, (route) => route.abort());
  await page.goto(`/d/${id}`);
  await editorOf(page).click();

  const ben = await asSomeoneElse(browser, BEN.email);
  await ben.page.goto(`/d/${id}`);
  await editorOf(ben.page).click();
  await ben.page.keyboard.type("Ben's paragraph.");
  await expectSaved(ben.page);

  await page.keyboard.type("Ava's paragraph.");
  const banner = page.getByRole("alert").filter({ hasText: "Ben Okafor saved changes while you were editing." });
  await expect(banner).toBeVisible();
  await expect(page.locator("[data-save-status]:visible")).toHaveAttribute("data-save-status", "conflict");

  await banner.getByRole("button", { name: "Keep mine" }).click();
  await expectSaved(page);
  await expect(banner).toHaveCount(0);

  // Ben's version wasn't overwritten silently: it's in history, and can be brought back.
  await page.getByRole("button", { name: "Document actions" }).click();
  await page.getByRole("menuitem", { name: "Version history" }).click();
  const history = page.getByRole("dialog", { name: "Version history" });
  const versions = history.getByRole("navigation", { name: "Versions" }).getByRole("button");
  await expect(versions).toHaveCount(2);
  await expect(versions.nth(0)).toContainText("Current");
  await versions.nth(1).click();
  await expect(history.getByLabel("Preview of the selected version")).toHaveText("Ben's paragraph.");
  await history.getByRole("button", { name: "Restore this version" }).click();
  await expect(editorOf(page)).toHaveText("Ben's paragraph.");
  await expect(page.getByText(/^Restored the version from/)).toBeVisible();
  await ben.context.close();
});

test("choosing the other person's version replaces unsaved edits with theirs", async ({ page, browser }) => {
  await signUpNew(page, "Ava Third");
  const id = await createDocument(page.request, "Their version wins");
  await share(page.request, id, BEN.email, "editor");
  await page.route(`**/api/documents/${id}/presence`, (route) => route.abort());
  await page.goto(`/d/${id}`);
  await editorOf(page).click();

  const ben = await asSomeoneElse(browser, BEN.email);
  await ben.page.goto(`/d/${id}`);
  await editorOf(ben.page).click();
  await ben.page.keyboard.type("Keep this.");
  await expectSaved(ben.page);

  await page.keyboard.type("Throw this away.");
  await page.getByRole("button", { name: "Use Ben Okafor's version" }).click();
  await expect(editorOf(page)).toHaveText("Keep this.");
  await expectSaved(page);
  await page.unroute(`**/api/documents/${id}/presence`);
  await page.reload();
  await expect(editorOf(page)).toHaveText("Keep this.");
  await ben.context.close();
});
