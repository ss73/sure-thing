import { devices, expect, test } from '@playwright/test';
import { answerQuestion, shot } from './play';

// Uses the real public relays for the handshake, so it needs internet.
test('two phones play a group game over WebRTC', async ({ browser }) => {
  const hostCtx = await browser.newContext({ ...devices['Pixel 7'] });
  const playerCtx = await browser.newContext({ ...devices['iPhone 14'] });
  const host = await hostCtx.newPage();
  const player = await playerCtx.newPage();
  for (const p of [host, player]) {
    p.on('pageerror', (e) => console.log('pageerror', String(e)));
    p.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
  }

  await host.goto('./');
  await host.getByLabel('Your name').fill('Hosty');
  await host.getByRole('button', { name: 'Create game' }).click();
  const url = await host.locator('[data-url]').getAttribute('data-url');
  expect(url).toContain('#j=');
  await shot(host, 'group-lobby-host');

  await player.goto(url!);
  await player.getByLabel('Your name').fill('Pia');
  await player.getByRole('button', { name: 'Join' }).click();
  await expect(host.getByText('Pia')).toBeVisible({ timeout: 60_000 });
  await expect(player.getByText(/Waiting for Hosty/)).toBeVisible();
  await shot(player, 'group-lobby-player');

  await host.getByRole('button', { name: 'Continue to setup' }).click();
  await expect(player.getByText('Hosty is setting up the game.')).toBeVisible();
  await host.getByRole('button', { name: 'Off' }).first().click(); // timer off
  await shot(player, 'group-setup-player');
  await host.getByRole('button', { name: 'Start game' }).click();

  for (let i = 0; i < 10; i++) {
    const ballpark = await answerQuestion(player, 'group-player', i, true);
    await expect(host.getByText('1 of 2 locked in')).toBeVisible();
    await answerQuestion(host, 'group-host', i);
    const next = host.getByRole('button', { name: i === 9 ? 'See results' : 'Next question' });
    await expect(next).toBeVisible();
    await expect(player.getByText('Waiting for Hosty to continue…')).toBeVisible();
    if (i === 0 || ballpark) {
      await player.waitForTimeout(900);
      await shot(player, `group-reveal-player-${i + 1}`);
    }
    await next.click();
  }
  await expect(host.getByText('Final results')).toBeVisible();
  await expect(player.getByText('Final results')).toBeVisible();
  await expect(player.getByText('Where everyone landed')).toBeVisible();
  await shot(player, 'group-final-player');
  await shot(host, 'group-final-host');
  // Both phones agree on the ranking.
  const rank = (p: typeof host) => p.locator('.ranking li').allInnerTexts();
  expect(await rank(player)).toEqual(await rank(host));
  await hostCtx.close();
  await playerCtx.close();
});
