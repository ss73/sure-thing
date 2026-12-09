import { expect, test, type Page } from '@playwright/test';
import { shot } from './play';

/** Plays solo until a ballpark question appears. */
async function toBallpark(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.getByRole('button', { name: '30', exact: true }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  for (let i = 0; i < 30; i++) {
    await expect(page.locator('button.lock')).toBeVisible();
    if (await page.locator('.ballpark').count()) return true;
    await page.locator('button.answer').first().click();
    await page.locator('.pool .slot:not([disabled])').first().click();
    await page.locator('button.lock').click();
    await page.locator('.next').click();
  }
  return false;
}

test('ballpark: set a guess and a spread', async ({ page }) => {
  test.skip(!(await toBallpark(page)), 'no ballpark question in this game');
  const guess = page.locator('button.guess');
  const readout = page.locator('.readout');
  const slider = page.getByRole('slider', { name: 'Your guess' });
  await shot(page, 'ballpark');

  // + and − step the guess and move the range with it.
  const g0 = await guess.textContent();
  const r0 = await readout.textContent();
  await page.getByRole('button', { name: 'Raise the guess' }).click();
  await expect(guess).not.toHaveText(g0!);
  await expect(readout).not.toHaveText(r0!);
  await page.getByRole('button', { name: 'Lower the guess' }).click();
  await expect(guess).toHaveText(g0!);

  // Holding + keeps stepping.
  const plus = page.getByRole('button', { name: 'Raise the guess' });
  const b = (await plus.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  const held = Number(await slider.inputValue());
  expect(held).toBeGreaterThan(500);

  // Dragging the slider moves the guess.
  const s = (await slider.boundingBox())!;
  await page.mouse.click(s.x + s.width * 0.2, s.y + s.height / 2);
  expect(Number(await slider.inputValue())).toBeLessThan(held);

  // Spread chips: exactly one is picked; a wider one widens the range.
  const chips = page.locator('.spreads .chip');
  await expect(page.locator('.spreads .chip[aria-checked="true"]')).toHaveCount(1);
  const before = await readout.textContent();
  await chips.last().click();
  await expect(chips.last()).toHaveAttribute('aria-checked', 'true');
  await expect(readout).not.toHaveText(before!);

  // Tapping the number lets you type a guess.
  const minText = (await page.locator('.ends span').first().textContent())!;
  await guess.click();
  const box = page.locator('input.guess-input');
  await expect(box).toBeFocused();
  await box.fill(minText.replace(/[^\d.,\s]/g, '').trim());
  await box.press('Enter');
  await expect(slider).toHaveValue('0');
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');

  // The bet locks in with the range shown.
  await page.locator('.pool .slot:not([disabled])').first().click();
  await page.locator('button.lock').click();
  await expect(page.locator('.next')).toBeVisible();
});
