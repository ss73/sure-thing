import { expect, test } from '@playwright/test';
import { shot } from './play';

test('leaving a game asks in an in-app dialog', async ({ page }) => {
  // Any native alert/confirm/prompt fails the test.
  page.on('dialog', (d) => {
    throw new Error(`native ${d.type()} shown: ${d.message()}`);
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByText('Question 1 of 10')).toBeVisible();

  const leave = page.getByRole('button', { name: 'Leave game' });
  const dialog = page.getByRole('dialog', { name: 'Leave the game?' });

  await leave.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("This game ends and its score isn't saved.")).toBeVisible();
  await shot(page, 'leave-dialog');
  await dialog.getByRole('button', { name: 'Keep playing' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Question 1 of 10')).toBeVisible();

  await leave.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Question 1 of 10')).toBeVisible();

  await leave.click();
  await dialog.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play solo' })).toBeVisible();
});
