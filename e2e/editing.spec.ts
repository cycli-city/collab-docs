import { expect, test } from "@playwright/test";

import { editorOf, expectSaved, signUpNew } from "./support";

test("create a document, name it, format it, and find it all again after a reload @phone", async ({ page, isMobile }) => {
  await signUpNew(page, "Dana Writer");
  await page.goto("/");
  await expect(page.getByText("You don't have any documents yet")).toBeVisible();

  await page.getByRole("button", { name: "New document" }).click();
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}/);

  // A new document opens with its title selected, ready to be named.
  const title = page.getByRole("textbox", { name: "Document title" });
  await expect(title).toBeFocused();
  await title.fill("Launch plan");
  await title.press("Enter");

  const editor = editorOf(page);
  await expect(editor).toBeFocused();
  await page.getByLabel("Text style").selectOption("h2");
  await page.keyboard.type("Goals");
  await page.keyboard.press("Enter");

  const toolbar = page.getByRole("toolbar", { name: "Formatting", exact: true });
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type("Bold");
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type(" then ");
  await toolbar.getByRole("button", { name: "Italic" }).click();
  await page.keyboard.type("italic");
  await toolbar.getByRole("button", { name: "Italic" }).click();
  await page.keyboard.type(" then ");
  await toolbar.getByRole("button", { name: "Underline" }).click();
  await page.keyboard.type("underlined");
  await toolbar.getByRole("button", { name: "Underline" }).click();
  await page.keyboard.press("Enter");

  await toolbar.getByRole("button", { name: "Bulleted list" }).click();
  await page.keyboard.type("First point");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second point");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // leaves the list
  // Markdown-style shortcut: "1. " starts a numbered list.
  await page.keyboard.type("1. Step one");

  // Toggles report their state to assistive technology.
  await page.keyboard.press("Home");
  await expect(toolbar.getByRole("button", { name: "Numbered list" })).toHaveAttribute("aria-pressed", "true");

  await expectSaved(page);
  await page.reload();

  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue("Launch plan");
  await expect(page).toHaveTitle("Launch plan · Margin");
  const reloaded = editorOf(page);
  await expect(reloaded.locator("h2")).toHaveText("Goals");
  await expect(reloaded.locator("strong")).toHaveText("Bold");
  await expect(reloaded.locator("em")).toHaveText("italic");
  await expect(reloaded.locator("u")).toHaveText("underlined");
  await expect(reloaded.locator("ul > li")).toHaveText(["First point", "Second point"]);
  await expect(reloaded.locator("ol > li")).toHaveText(["Step one"]);
  if (!isMobile) await expect(page.getByText(/^\d+ words · \d+ min read$/)).toHaveText("12 words · 1 min read");

  await page.getByRole("link", { name: "Back to all documents" }).click();
  const owned = page.getByRole("region", { name: /Owned by you/ });
  await expect(owned.getByRole("link", { name: "Launch plan" })).toBeVisible();
  await expect(owned.getByText("Bold then italic then underlined")).toBeVisible();
});

test("keyboard shortcuts format text and Ctrl+S saves at once", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByRole("textbox", { name: "Document title" }).press("Enter");

  await page.keyboard.type("plain ");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("strong");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page.reload();
  await expect(editorOf(page).locator("strong")).toHaveText("strong");
});

test("an empty title falls back to 'Untitled document'", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New document" }).click();
  const title = page.getByRole("textbox", { name: "Document title" });
  await title.fill("Temporary");
  await title.press("Enter");
  await title.fill("");
  await title.press("Enter");
  await expect(title).toHaveValue("Untitled document");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue("Untitled document");
});

test("links can only point to web or email addresses", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByRole("textbox", { name: "Document title" }).press("Enter");
  await page.keyboard.type("Read the brief");
  await page.keyboard.press("Shift+Home");

  await page.getByRole("button", { name: "Add link" }).click();
  const href = page.getByLabel("Link to");
  await href.fill("javascript:alert(1)");
  await href.press("Enter");
  await expect(page.getByText("Use a web address (https://…) or an email address.")).toBeVisible();

  await href.fill("example.com/brief");
  await href.press("Enter");
  await expect(editorOf(page).getByRole("link", { name: "Read the brief" })).toHaveAttribute("href", "https://example.com/brief");
});

test("focus mode hides everything but the words, and Esc brings it back", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByRole("textbox", { name: "Document title" }).press("Enter");
  await page.keyboard.type("Only the words.");
  await page.keyboard.press("ControlOrMeta+.");
  await expect(page.getByRole("button", { name: "Leave focus mode" })).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Formatting", exact: true })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: "Formatting", exact: true })).toBeVisible();
  await expectSaved(page);
});
