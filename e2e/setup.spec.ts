import { expect, test } from '@playwright/test';

test('setup choices change the game', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play solo' }).click();
  for (const name of ['Geography', 'History', 'Science and nature']) {
    const b = page.getByRole('button', { name, exact: true });
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'false');
  }
  await page.getByRole('button', { name: 'Food and drink', exact: true }).click();
  await page.getByRole('button', { name: '20', exact: true }).click();
  await expect(page.getByText(/Maximum score: \$110/)).toBeVisible();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByText('Question 1 of 20')).toBeVisible();
  await expect(page.locator('.bar .title')).toHaveText('Food and drink');
  // Two of each coin in a 20-question game.
  await expect(page.locator('.pool .badge').first()).toHaveText('×2');
});
