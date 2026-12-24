/** A session that ends while a level is open: the page says so instead of failing to send. */
import { expect, test } from "./fixtures";
import { level, onboard, query, signIn } from "./helpers";

test("an answer or hint after the session ends asks the player to sign in", async ({
  page,
  context,
}) => {
  await signIn(page, "expired-one");
  await onboard(page, "ExpiredOne");
  await page.goto(`/play/level/${level(1).id}`);
  const panel = page.getByRole("tabpanel");
  await panel.locator("textarea").fill("Torch lit\nDoor open");

  await context.clearCookies();
  await panel.getByRole("button", { name: /^Submit/ }).click();
  await expect(panel.getByText("Your session ended.")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Sign in again" })).toBeVisible();

  await panel.getByRole("button", { name: /Reveal hint 1/ }).click();
  await expect(panel.getByText("Your session ended. Sign in again.")).toBeVisible();

  // Page visits still go to sign-in, and nothing was counted.
  await page.goto("/play");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const rows = await query<{ total: string }>(
    `SELECT count(*) AS total FROM submissions s JOIN players p ON p.id = s.player_id
     WHERE p.auth_subject = 'expired-one'`,
  );
  expect(Number(rows[0]!.total)).toBe(0);
});
