/**
 * The optional Unity world with a stand-in for Unity's loader, so no Unity build is needed.
 * The server must run with WORLD_CLIENT=on. `next dev` allows eval, so these tests do not prove
 * that a real build runs under the production policy.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { level, onboard, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

const LOADER = "**/unity/world/Build/world.loader.js";

/** Behaves like Unity at the edges the page depends on, including cancelling every key. */
const STUB = `
  window.stub = { created: 0, quit: 0, sent: [] };
  window.stub.say = (event, payload) =>
    window.dispatchEvent(
      new CustomEvent("codedungeon:world", { detail: JSON.stringify({ event, payload }) }),
    );
  window.createUnityInstance = async (canvas, config, onProgress) => {
    window.stub.created++;
    window.stub.config = config;
    canvas.addEventListener("keydown", (e) => e.preventDefault());
    onProgress(1);
    setTimeout(() => window.stub.say("WorldReady", { bridgeVersion: 0 }), 0);
    return {
      SendMessage: (...args) => window.stub.sent.push(args),
      Quit: async () => { window.stub.quit++; },
    };
  };`;

interface Stub {
  created: number;
  quit: number;
  sent: [string, string, string][];
  say(event: string, payload: object): void;
}
const stub = (page: Page) =>
  page.evaluate(() => {
    const { created, quit, sent } = (window as unknown as { stub: Stub }).stub;
    return { created, quit, sent };
  });
const say = (page: Page, event: string, payload: object) =>
  page.evaluate(
    ([e, p]) => (window as unknown as { stub: Stub }).stub.say(e as string, p as object),
    [event, payload] as const,
  );

const canvas = (page: Page) => page.getByRole("application", { name: "3D world" });
const loading = (page: Page) => page.getByRole("progressbar", { name: "Loading the 3D world" });

async function openWorld(page: Page) {
  await page.route(LOADER, (r) => r.fulfill({ contentType: "text/javascript", body: STUB }));
  await signIn(page, "worldwalker");
  // Sign-in passes through /play before a new player is sent on to onboarding, so load /play and
  // let the redirect settle before deciding.
  await page.goto("/play");
  if (page.url().endsWith("/onboarding")) {
    await onboard(page, "Worldwalker");
    await page.goto("/play");
  }
  const response = page.waitForResponse((r) => new URL(r.url()).pathname === "/play/world");
  await page.getByRole("link", { name: /Explore in 3D/ }).click();
  const document = await response;
  await expect(page).toHaveURL(/\/play\/world$/);
  await expect(loading(page)).toHaveCount(0);
  return document;
}

test("signed-out visitors cannot open the world", async ({ page }) => {
  await page.goto("/play/world");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});

test("the world opens in its own document, gets the snapshot once and enters level 1", async ({
  page,
}) => {
  const document = await openWorld(page);
  expect(document.request().resourceType()).toBe("document");
  expect(document.headers()["content-security-policy"]).toContain("'wasm-unsafe-eval'");

  const { created, sent } = await stub(page);
  expect(created).toBe(1);
  expect(sent.map(([object, method]) => `${object}.${method}`)).toEqual([
    "WorldBridge.SetReducedMotion",
    "WorldBridge.ApplySnapshot",
  ]);
  const snapshot = JSON.parse(sent[1]![2]) as { resumeLevelId: string; levels: object[] };
  expect(snapshot.resumeLevelId).toBe(level(1).id);
  expect(snapshot.levels).toHaveLength(25);

  await say(page, "RequestEnterLevel", { levelId: level(1).id });
  await expect(page.getByRole("heading", { level: 1, name: level(1).title })).toBeVisible();
  await expect.poll(async () => (await stub(page)).quit).toBe(1);
});

test("a sealed level is explained in the page, and the server refuses it too", async ({ page }) => {
  await openWorld(page);
  await say(page, "RequestEnterLevel", { levelId: level(2).id });
  await expect(page.getByText("Level 2 is still sealed.")).toBeVisible();
  await expect(page).toHaveURL(/\/play\/world$/);
  await page.goto(`/play/level/${level(2).id}`);
  await expect(page.getByText("This room is sealed.")).toBeVisible();
});

test("keyboard users can leave the canvas with Tab and Escape", async ({ page }) => {
  await openWorld(page);
  await canvas(page).click();
  await expect(canvas(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(canvas(page)).not.toBeFocused();
  await canvas(page).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("link", { name: "Use the 2D map instead" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(canvas(page)).toBeFocused();
});

test("the world page has no accessibility violations", async ({ page }) => {
  await openWorld(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test("leaving for the 2D map restores the normal policy", async ({ page }) => {
  await openWorld(page);
  const response = page.waitForResponse((r) => new URL(r.url()).pathname === "/play/map");
  await page.getByRole("link", { name: "Use the 2D map instead" }).click();
  const document = await response;
  expect(document.request().resourceType()).toBe("document");
  expect(document.headers()["content-security-policy"]).not.toContain("wasm-unsafe-eval");
  await expect(page.getByRole("heading", { name: "The dungeon map" })).toBeVisible();
});

test("a world error falls back to the 2D map", async ({ page }) => {
  await openWorld(page);
  await say(page, "WorldError", { code: "bad_snapshot" });
  await expect(page.getByRole("heading", { name: "The 3D world is not available" })).toBeVisible();
  await page.getByRole("link", { name: "Open the 2D map" }).click();
  await expect(page).toHaveURL(/\/play\/map$/);
});

test.describe("without a build", () => {
  // The missing file is the point, and browsers log it as a console error.
  test.use({ allowNetworkFailures: true });

  test("a failed download offers the 2D map", async ({ page }) => {
    await page.route(LOADER, (r) => r.fulfill({ status: 404, body: "" }));
    await signIn(page, "worldwalker");
    await page.goto("/play/world");
    await expect(page.getByText("The 3D world could not be loaded.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the 2D map" })).toBeVisible();
  });
});
