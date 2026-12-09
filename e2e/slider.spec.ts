import { expect, test, type Page } from '@playwright/test';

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

async function drag(page: Page, selector: string, dx: number) {
  const b = (await page.locator(selector).boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

const val = (page: Page, which: 'lo' | 'hi') => page.locator(`.handle.${which}`).getAttribute('aria-valuenow').then(Number);

test('both slider handles drag smoothly, without jumping or selecting text', async ({ page }) => {
  test.skip(!(await toBallpark(page)), 'no ballpark question in this game');
  const lo0 = await val(page, 'lo');
  const hi0 = await val(page, 'hi');
  // Pressing a handle without moving must not change the value.
  await drag(page, '.handle.lo', 0);
  expect(await val(page, 'lo')).toBe(lo0);
  await drag(page, '.handle.hi', 0);
  expect(await val(page, 'hi')).toBe(hi0);
  await drag(page, '.handle.lo', -80);
  expect(await val(page, 'lo')).toBeLessThan(lo0);
  await drag(page, '.handle.lo', 40);
  const lo1 = await val(page, 'lo');
  await drag(page, '.handle.hi', 80);
  expect(await val(page, 'hi')).toBeGreaterThan(hi0);
  // Drag the left handle all the way to the start, then back right from there.
  await drag(page, '.handle.lo', -1000);
  const min = await val(page, 'lo');
  await drag(page, '.handle.lo', 30);
  expect(await val(page, 'lo')).toBeGreaterThan(min);
  expect(lo1).not.toBe(lo0);
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');
});
