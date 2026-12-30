import AxeBuilder from "@axe-core/playwright";
import { type APIRequestContext, type Browser, expect, type Page } from "@playwright/test";

export const DEMO_PASSWORD = "margin-demo";
export const AVA = { name: "Ava Patel", email: "ava@example.com" };
export const BEN = { name: "Ben Okafor", email: "ben@example.com" };
export const CHLOE = { name: "Chloe Martin", email: "chloe@example.com" };

/** Signs in through the API, which sets the session cookie for the page's browser context. */
export async function signIn(page: Page, email: string, password = DEMO_PASSWORD) {
  const response = await page.request.post("/api/auth/sign-in", { data: { email, password } });
  expect(response.ok(), await response.text()).toBe(true);
}

/** A new person, so a test can't be affected by what other tests did to the demo accounts. */
export async function signUpNew(page: Page, name = "Test Person") {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await page.request.post("/api/auth/sign-up", { data: { name, email, password: "a long password" } });
  expect(response.ok(), await response.text()).toBe(true);
  return { name, email };
}

/** A second person in their own browser context (their own cookies), signed in. */
export async function asSomeoneElse(browser: Browser, email: string) {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const page = await context.newPage();
  await signIn(page, email);
  return { context, page };
}

/** The site under test: a local production build, or a deployment via E2E_BASE_URL. */
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3200";

export async function createDocument(request: APIRequestContext, title: string): Promise<string> {
  const response = await request.post("/api/documents", { data: { title } });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

export async function share(request: APIRequestContext, id: string, email: string, role: "editor" | "viewer") {
  const response = await request.post(`/api/documents/${id}/access`, { data: { email, role } });
  expect(response.ok(), await response.text()).toBe(true);
}

/** The editable area of the document. */
export const editorOf = (page: Page) => page.getByRole("textbox", { name: "Document text" });

export async function expectSaved(page: Page) {
  await expect(page.locator("[data-save-status]:visible")).toHaveAttribute("data-save-status", "saved");
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
}
