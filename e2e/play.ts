import { expect, type Page } from '@playwright/test';

const SHOTS = process.env.SHOTS;

export async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** Answers the current question with the first option and the first coin, then locks in. */
export async function answerQuestion(page: Page, tag: string, i: number, wide = false) {
  await expect(page.locator('button.lock')).toBeVisible();
  const answers = page.locator('button.answer');
  if (await answers.count()) await answers.first().click();
  else if (wide) {
    // Pick the widest spread on offer.
    await page.locator('.spreads .chip').last().click();
  }
  await page.locator('.pool .slot:not([disabled])').first().click();
  if (i < 2 || (await page.locator('.ballpark').count())) await shot(page, `${tag}-q${i + 1}`);
  const ballpark = (await page.locator('.ballpark').count()) > 0;
  await page.locator('button.lock').click();
  return ballpark;
}
