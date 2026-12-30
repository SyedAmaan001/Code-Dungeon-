/**
 * The 3D game with a stand-in for Unity's loader, so no Unity build is needed.
 * The server must run with WORLD_CLIENT=on. `next dev` allows eval, so these tests do not prove
 * that a real build runs under the production policy.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { correctSubmission, wrongSubmission } from "../tests/support/answers";
import { fillAnswer, level, LOADER, onboard, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

/** New for each run, as `npm run test:e2e:world` may meet a server that remembers the last one. */
const PLAYER = `walker${Date.now() % 1e8}`;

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
    setTimeout(() => window.stub.say("WorldReady", { bridgeVersion: 1 }), 0);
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
const dialog = (page: Page) => page.getByRole("dialog");
const cast = (page: Page) => dialog(page).getByRole("button", { name: "Cast" });

/** What Unity was told since the world opened, without the greeting. */
const told = async (page: Page) =>
  (await stub(page)).sent.slice(3).flatMap(([, method, json]) => {
    if (method === "ApplySnapshot") return [];
    return [[method, JSON.parse(json) as object]];
  });

async function openWorld(page: Page, name = PLAYER, path = "/play/world?level=py.L001") {
  await signIn(page, name);
  // Sign-in passes through /play before a new player is sent on to onboarding, so load /play and
  // let the redirect settle before deciding.
  await page.goto("/play");
  if (page.url().endsWith("/onboarding")) await onboard(page, name);
  await page.unrouteAll();
  await page.route(LOADER, (r) => r.fulfill({ contentType: "text/javascript", body: STUB }));
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/play/world" && r.status() === 200,
  );
  await page.goto(path);
  const document = await response;
  await expect(loading(page)).toHaveCount(0);
  return document;
}

const [c1, c2, c3] = level(1).challenges;

test("signed-out visitors cannot open the world", async ({ page }) => {
  await page.goto("/play/world");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});

test("the world opens in its own document and learns only ids and states", async ({ page }) => {
  const document = await openWorld(page);
  expect(document.headers()["content-security-policy"]).toContain("'wasm-unsafe-eval'");
  const { created, sent } = await stub(page);
  expect(created).toBe(1);
  expect(sent.map(([object, method]) => `${object}.${method}`)).toEqual([
    "WorldBridge.SetReducedMotion",
    "WorldBridge.ApplySnapshot",
    "WorldBridge.StartLevel",
  ]);
  expect(JSON.parse(sent[2]![2])).toEqual({
    levelId: "py.L001",
    monsters: [c1, c2, c3].map((c) => ({ challengeId: c!.id, beaten: false })),
  });
});

test("a rune stone shows its part of the lesson and gives the controls back", async ({ page }) => {
  await openWorld(page);
  await say(page, "RuneTouched", { index: 0 });
  await expect(dialog(page)).toBeFocused();
  await expect(dialog(page).getByText("The simplest useful instruction")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(canvas(page)).toBeFocused();
  expect(await told(page)).toEqual([["ClosePanel", {}]]);
});

test("the world has no accessibility violations, with and without a panel", async ({ page }) => {
  await openWorld(page);
  const check = async () => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  };
  await check();
  await say(page, "MonsterEngaged", { challengeId: c1!.id });
  await expect(cast(page)).toBeVisible();
  await page.waitForTimeout(500); // the panel fades in
  await check();
});

test("keyboard users can leave the canvas with Tab and Escape", async ({ page }) => {
  await openWorld(page);
  await canvas(page).click();
  await expect(canvas(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(canvas(page)).not.toBeFocused();
  await canvas(page).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Page version" })).toBeFocused();
});

test.describe("dropped connection", () => {
  test.use({ allowNetworkFailures: true });

  test("an unknown outcome moves nothing, and Retry finishes the fight", async ({ page }) => {
    await openWorld(page, "droppedlink");
    await say(page, "MonsterEngaged", { challengeId: c1!.id });
    await fillAnswer(dialog(page), c1!, correctSubmission(c1!));
    const drop = "**/play/world*";
    await page.route(drop, (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await cast(page).click();
    await expect(dialog(page).getByText("Something went wrong")).toBeVisible();
    expect(await told(page)).toEqual([]);
    await page.unroute(drop);
    await dialog(page).getByRole("button", { name: "Retry" }).click();
    await expect(dialog(page).getByText("The spell strikes true")).toBeVisible();
    expect(await told(page)).toEqual([["PlayOutcome", { challengeId: c1!.id, outcome: "hit" }]]);
  });
});

test("three fights win the level", async ({ page }) => {
  // Without a level, as after sign-in: finishing the level must not end the game early.
  await openWorld(page, PLAYER, "/play/world");
  await expect(page).toHaveURL(/\/play\/world\?level=py\.L001$/);
  await say(page, "MonsterEngaged", { challengeId: c1!.id });
  await fillAnswer(dialog(page), c1!, wrongSubmission(c1!));
  await cast(page).click();
  await expect(dialog(page).getByText("Not quite")).toBeVisible();
  expect(await told(page)).toEqual([["PlayOutcome", { challengeId: c1!.id, outcome: "miss" }]]);

  for (const c of [c1!, c2!, c3!]) {
    await say(page, "MonsterEngaged", { challengeId: c.id });
    await fillAnswer(dialog(page), c, correctSubmission(c));
    await cast(page).click();
    await expect(dialog(page).getByText("The spell strikes true")).toBeVisible();
    await expect(dialog(page).getByRole("link")).toHaveCount(0); // a link would end the game here
    await dialog(page).getByRole("button", { name: "Onward" }).click();
    expect((await told(page)).slice(-2)).toEqual([
      ["PlayOutcome", { challengeId: c.id, outcome: "hit" }],
      ["ClosePanel", {}],
    ]);
  }
  await say(page, "GateReached", { levelId: "py.L001" });
  await expect(dialog(page).getByText("The gate is open")).toBeVisible();
  const response = page.waitForResponse((r) => r.url().endsWith(`/play/level/${level(2).id}`));
  await dialog(page)
    .getByRole("link", { name: /^Level 2/ })
    .click();
  expect((await response).headers()["content-security-policy"]).not.toContain("wasm-unsafe-eval");
  await expect(page.getByRole("heading", { level: 1, name: level(2).title })).toBeVisible();
});

test("beaten monsters stay beaten after a refresh", async ({ page }) => {
  await openWorld(page);
  const { sent } = await stub(page);
  const { monsters } = JSON.parse(sent[2]![2]) as { monsters: { beaten: boolean }[] };
  expect(monsters.map((m) => m.beaten)).toEqual([true, true, true]);
});

test("a world error offers the page version", async ({ page }) => {
  await openWorld(page);
  await say(page, "WorldError", { code: "bad_snapshot" });
  await expect(page.getByRole("heading", { name: "The dungeon is out of reach" })).toBeVisible();
  await page.getByRole("link", { name: "Play this level as a page" }).click();
  await expect(page).toHaveURL(/\/play\/level\/py\.L001$/);
});

test.describe("without a build", () => {
  // The missing file is the point, and browsers log it as a console error.
  test.use({ allowNetworkFailures: true });

  test("a failed download offers the page version", async ({ page }) => {
    await signIn(page, PLAYER);
    await page.route(LOADER, (r) => r.fulfill({ status: 404, body: "" }));
    await page.goto("/play/world?level=py.L001");
    await expect(page.getByText("The dungeon could not be loaded.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Play this level as a page" })).toBeVisible();
  });
});
