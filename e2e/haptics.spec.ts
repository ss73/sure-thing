import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __buzz: (number | number[])[];
  }
}

const calls = (page: Page) => page.evaluate(() => window.__buzz.length);

async function playOne(page: Page) {
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('button.lock')).toBeVisible();
  const answers = page.locator('button.answer');
  if (await answers.count()) await answers.first().click();
  await page.locator('.pool .slot:not([disabled])').first().click();
  await page.locator('button.lock').click();
  await expect(page.locator('.next')).toBeVisible();
}

test('haptics follow the setting', async ({ page }) => {
  await page.addInitScript(() => {
    window.__buzz = [];
    navigator.vibrate = (p: VibratePattern) => {
      window.__buzz.push(p as number | number[]);
      return true;
    };
  });
  await page.goto('./');
  const toggle = page.getByRole('button', { name: 'Haptics' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  await playOne(page);
  // Coin pick, lock-in and the result at least (plus the answer tap on non-ballpark questions).
  expect(await calls(page)).toBeGreaterThanOrEqual(3);

  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Leave game' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave', exact: true }).click();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const before = await calls(page);
  await playOne(page);
  expect(await calls(page)).toBe(before);
});
