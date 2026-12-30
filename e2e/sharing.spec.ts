import { expect, test } from "@playwright/test";

import { asSomeoneElse, BEN, CHLOE, createDocument, editorOf, expectSaved, share, signIn, signUpNew } from "./support";

test("the owner shares with an editor and a viewer, and each sees what their role allows", async ({ page, browser }) => {
  const owner = await signUpNew(page, "Olive Owner");
  const id = await createDocument(page.request, `Shared plan ${Date.now()}`);
  await page.goto(`/d/${id}`);
  await editorOf(page).click();
  await page.keyboard.type("Draft from Olive.");
  await expectSaved(page);

  // Share through the dialog, the way a person would.
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog", { name: /Share/ });
  await dialog.getByLabel("Email address").fill("NOBODY@example.com");
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "No one with nobody@example.com has an account yet. Ask them to sign up, then share again.",
  );
  await dialog.getByLabel("Email address").fill(BEN.email);
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByText(BEN.email)).toBeVisible();
  await dialog.getByLabel("Email address").fill(CHLOE.email);
  await dialog.getByLabel("Access for this person").selectOption("viewer");
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByLabel(`Access for ${CHLOE.name}`)).toHaveValue("viewer");
  await expect(dialog.getByLabel(`Access for ${BEN.name}`)).toHaveValue("editor");
  await page.keyboard.press("Escape");

  // Ben: in "Shared with you" as an editor, and can change the text.
  const ben = await asSomeoneElse(browser, BEN.email);
  await ben.page.goto("/");
  const sharedWithBen = ben.page.getByRole("region", { name: /Shared with you/ }).getByRole("listitem").filter({ hasText: owner.name });
  await expect(sharedWithBen).toContainText("Can edit");
  await sharedWithBen.getByRole("link").click();
  await expect(ben.page.getByRole("toolbar", { name: "Formatting", exact: true })).toBeVisible();
  await editorOf(ben.page).click();
  await ben.page.keyboard.press("ControlOrMeta+End");
  await ben.page.keyboard.type(" Reviewed by Ben.");
  await expectSaved(ben.page);

  // Olive's open editor picks up Ben's change on its own, and shows that he's there.
  await expect(editorOf(page)).toContainText("Reviewed by Ben.", { timeout: 15_000 });
  await expect(page.getByRole("group", { name: /Also here: Ben Okafor/ })).toBeVisible();

  // Chloe: view only. No toolbar, the text can't be changed, and the API refuses too.
  const chloe = await asSomeoneElse(browser, CHLOE.email);
  await chloe.page.goto(`/d/${id}`);
  await expect(chloe.page.getByText(`You can view this document. Ask ${owner.name} if you need to edit it.`)).toBeVisible();
  await expect(chloe.page.getByRole("toolbar", { name: "Formatting", exact: true })).toHaveCount(0);
  await expect(editorOf(chloe.page)).toHaveAttribute("contenteditable", "false");
  await expect(editorOf(chloe.page)).toContainText("Reviewed by Ben.");
  const attempt = await chloe.page.request.put(`/api/documents/${id}/content`, {
    data: { content: { type: "doc", content: [{ type: "paragraph" }] }, baseRevision: 99 },
  });
  expect(attempt.status()).toBe(403);

  // The owner takes Ben's access away; his next request is refused.
  await page.getByRole("button", { name: "Share" }).click();
  await dialog.getByLabel(`Access for ${BEN.name}`).selectOption("remove");
  await expect(dialog.getByText(BEN.email)).toHaveCount(0);
  expect((await ben.page.request.get(`/api/documents/${id}`)).status()).toBe(404);

  await ben.context.close();
  await chloe.context.close();
});

test("someone without access gets the same answer whether or not the document exists", async ({ page, browser }) => {
  await signIn(page, BEN.email);
  const id = await createDocument(page.request, "Private notes");

  const stranger = await browser.newContext({ baseURL: "http://localhost:3200" });
  const strangerPage = await stranger.newPage();
  await signUpNew(strangerPage, "Sam Stranger");
  for (const target of [id, "00000000-0000-4000-8000-000000000000"]) {
    await strangerPage.goto(`/d/${target}`);
    await expect(strangerPage.getByRole("heading", { name: "You can't open this document" })).toBeVisible();
    expect((await strangerPage.request.get(`/api/documents/${target}`)).status()).toBe(404);
  }
  await stranger.close();
});

test("a signed-out visit to a document link signs in and comes back to it", async ({ page }) => {
  await signIn(page, BEN.email);
  const id = await createDocument(page.request, "Come back here");
  await page.context().clearCookies();

  await page.goto(`/d/${id}`);
  await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(`/d/${id}`)}`));
  await page.getByRole("button", { name: `Continue as ${BEN.name}` }).click();
  await expect(page).toHaveURL(`/d/${id}`);
  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue("Come back here");
});

test("a person can leave a document shared with them", async ({ page, browser }) => {
  await signIn(page, BEN.email);
  const title = `Leave me ${Date.now()}`;
  const id = await createDocument(page.request, title);
  const guest = await signUpNew(page, "Gail Guest");
  await signIn(page, BEN.email);
  await share(page.request, id, guest.email, "viewer");

  const other = await browser.newContext({ baseURL: "http://localhost:3200" });
  const otherPage = await other.newPage();
  await otherPage.request.post("/api/auth/sign-in", { data: { email: guest.email, password: "a long password" } });
  await otherPage.goto("/");
  const row = otherPage.getByRole("listitem").filter({ hasText: title });
  await row.getByRole("button", { name: `Actions for ${title}` }).click();
  await otherPage.getByRole("menuitem", { name: "Remove from my documents" }).click();
  await otherPage.getByRole("button", { name: "Remove" }).click();
  await expect(otherPage.getByText(`You left “${title}”`)).toBeVisible();
  await expect(row).toHaveCount(0);
  await other.close();
});
