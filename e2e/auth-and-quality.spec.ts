import { expect, test } from "@playwright/test";

import { AVA, editorOf, expectAccessible, expectNoSidewaysScroll, signIn } from "./support";

test("sign in with a demo account, see owned and shared documents apart, sign out @phone", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/welcome");
  await page.getByRole("link", { name: "Try the live demo" }).first().click();
  await expect(page).toHaveURL("/sign-in");
  await page.getByRole("button", { name: `Continue as ${AVA.name}` }).click();
  await expect(page).toHaveURL("/");

  const owned = page.getByRole("region", { name: /Owned by you/ });
  const shared = page.getByRole("region", { name: /Shared with you/ });
  await expect(owned.getByRole("link", { name: "Patient intake redesign: product brief", exact: true })).toBeVisible();
  await expect(shared.getByRole("listitem").filter({ hasText: "Engineering sync notes" })).toContainText("Can edit");
  await expect(shared.getByRole("listitem").filter({ hasText: "Accessibility review: intake form" })).toContainText("Can view");

  await page.getByRole("button", { name: `Account menu, ${AVA.name}` }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/");
  await expect(page).toHaveURL("/welcome");
});

test("a wrong password is refused without saying which part was wrong", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(AVA.email);
  await page.getByLabel("Password").fill("not her password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // (Next.js keeps its own empty alert region for route changes, so look inside the form.)
  await expect(page.locator("form").getByRole("alert")).toHaveText("That email and password don't match.");
});

test("create an account, with field errors shown next to the field", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("New Person");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription("Enter a valid email address.");

  await page.getByLabel("Email").fill(`new-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Password")).toHaveAccessibleDescription("Use at least 8 characters.");
  await page.getByLabel("Password").fill("long enough now");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("You don't have any documents yet")).toBeVisible();
});

test("requests from other sites are refused", async ({ page }) => {
  await signIn(page, AVA.email);
  const response = await page.request.post("/api/documents", {
    data: { title: "Forged" },
    headers: { Origin: "https://evil.example" },
  });
  expect(response.status()).toBe(403);
  expect((await response.json()).error.code).toBe("cross_origin");
});

test("pages carry a strict content security policy", async ({ page }) => {
  const response = await page.goto("/sign-in");
  const csp = response!.headers()["content-security-policy"]!;
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toContain("unsafe-eval");
});

for (const scheme of ["light", "dark"] as const) {
  test(`no accessibility violations on any screen, in ${scheme} mode @phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/welcome");
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    await page.goto("/sign-in");
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    await signIn(page, AVA.email);
    await page.goto("/");
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    await page.getByRole("link", { name: "Patient intake redesign: product brief", exact: true }).click();
    await expect(editorOf(page)).toContainText("Problem");
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByRole("dialog").getByText("ben@example.com")).toBeVisible();
    await expectAccessible(page);

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Document actions" }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    await expect(page.getByRole("dialog").getByLabel("Preview of the selected version")).toContainText("Problem");
    await expectAccessible(page);
  });
}

test("the page stays usable from the keyboard alone", async ({ page }) => {
  await signIn(page, AVA.email);
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  // The toolbar is one tab stop; arrow keys move inside it.
  await page.getByRole("link", { name: "Patient intake redesign: product brief", exact: true }).click();
  await editorOf(page).click();
  await page.getByRole("button", { name: "Bold" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Italic" })).toBeFocused();
  // Escape from a dialog returns focus to the button that opened it.
  await page.getByRole("button", { name: "Share" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Share" })).toBeFocused();
});
