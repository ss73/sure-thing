import { expect, test } from '@playwright/test';
import { answerQuestion, shot } from './play';

test('solo game from home screen to verdict', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Sure Thing' })).toBeVisible();
  await page.getByLabel('Your name').fill('Ada');
  await shot(page, 'solo-home');
  await page.getByRole('button', { name: 'Play solo' }).click();
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible();
  await shot(page, 'solo-setup');
  await page.getByRole('button', { name: 'Start game' }).click();
  for (let i = 0; i < 10; i++) {
    await answerQuestion(page, 'solo', i);
    const next = page.getByRole('button', { name: i === 9 ? 'See results' : 'Next question' });
    await expect(next).toBeVisible();
    if (i < 2) await shot(page, `solo-reveal${i + 1}`);
    await next.click();
  }
  await expect(page.getByText('Final results')).toBeVisible();
  await expect(page.getByText(/Right on \d+ of 10/)).toBeVisible();
  await expect(page.getByText(/Coin sense \d+%/)).toBeVisible();
  await shot(page, 'solo-final');
  await page.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByText(/10 questions: \$\d+ of \$55/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('Swedish interface follows the phone language', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'sv-SE' });
  const page = await ctx.newPage();
  await page.goto('./');
  await expect(page.getByText('Vet vad du vet. Satsa på det.')).toBeVisible();
  await page.getByRole('button', { name: 'Spela själv' }).click();
  await page.getByRole('button', { name: 'Starta spelet' }).click();
  await expect(page.getByText('Fråga 1 av 10')).toBeVisible();
  await shot(page, 'sv-question');
  await ctx.close();
});
