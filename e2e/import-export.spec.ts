import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { expect, test } from "@playwright/test";

import { createDocument, editorOf, signUpNew } from "./support";

test("import a Markdown file as a new document @phone", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Import file" }).click();
  const dialog = page.getByRole("dialog", { name: "Import a file" });
  await expect(dialog.getByText(".docx, .md or .txt, up to 4 MB")).toBeVisible();

  await dialog.locator("input[type=file]").setInputFiles({
    name: "Rollout notes.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Rollout\n\nShip **carefully** and *quickly*.\n\n- Lakeside\n- Riverside\n"),
  });
  await expect(page).toHaveURL(/\/d\//);
  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue("Rollout notes");
  const editor = editorOf(page);
  await expect(editor.locator("h1")).toHaveText("Rollout");
  await expect(editor.locator("strong")).toHaveText("carefully");
  await expect(editor.locator("li")).toHaveText(["Lakeside", "Riverside"]);
});

test("import a Word document, keeping its formatting", async ({ page }) => {
  await signUpNew(page);
  const docx = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: "Clinic onboarding", heading: HeadingLevel.HEADING_1 }),
          new Paragraph({
            children: [new TextRun({ text: "Read this first", bold: true }), new TextRun({ text: " and sign", underline: {} })],
          }),
        ],
      },
    ],
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Import file" }).click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({
    name: "Onboarding.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: await Packer.toBuffer(docx),
  });
  await expect(page.getByRole("textbox", { name: "Document title" })).toHaveValue("Onboarding");
  await expect(editorOf(page).locator("h1")).toHaveText("Clinic onboarding");
  await expect(editorOf(page).locator("strong")).toHaveText("Read this first");
  await expect(editorOf(page).locator("u")).toHaveText("and sign");
  // The import is the first entry in history.
  await page.getByRole("button", { name: "Document actions" }).click();
  await page.getByRole("menuitem", { name: "Version history" }).click();
  await expect(page.getByRole("dialog").getByText("Imported from Onboarding.docx")).toBeVisible();
});

test("unsupported and broken files are refused with a clear reason", async ({ page }) => {
  await signUpNew(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Import file" }).click();
  const dialog = page.getByRole("dialog", { name: "Import a file" });
  const input = dialog.locator("input[type=file]");

  await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50]) });
  await expect(dialog.getByRole("alert")).toHaveText('Margin can import .txt, .md, .docx files. "photo.png" isn\'t one of them.');

  // Passes the browser's quick check, then the server looks inside and refuses it.
  await input.setInputFiles({ name: "fake.docx", mimeType: "application/octet-stream", buffer: Buffer.from("not a zip") });
  await expect(dialog.getByRole("alert")).toHaveText('"fake.docx" isn\'t a valid Word document.');
  await expect(page).toHaveURL("/");
});

test("download a document as Markdown", async ({ page }) => {
  await signUpNew(page);
  const id = await createDocument(page.request, "Weekly update");
  await page.request.put(`/api/documents/${id}/content`, {
    data: {
      baseRevision: 1,
      content: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Done" }] },
          { type: "paragraph", content: [{ type: "text", marks: [{ type: "bold" }], text: "Shipped" }] },
        ],
      },
    },
  });
  await page.goto(`/d/${id}`);
  await page.getByRole("button", { name: "Document actions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download as Markdown" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Weekly update.md");
  const text = await (await file.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(text).toBe("# Weekly update\n\n## Done\n\n**Shipped**\n");
});
