import { test, expect } from '@playwright/test';
import { open } from '../src/db.js';
import { createApp } from '../src/app.js';
import { listenForTest } from '../test/listen.js';

test('lab forms and operations fit narrow and desktop screens', async ({ page }) => {
  const db = open(':memory:', { seed: 'accounts' });
  const server = createApp(db, { opsToken: 'test-observer', publicHome: true });
  const base = await listenForTest(server);
  async function checkWidth(name) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth, name + ' at ' + width).toBeLessThanOrEqual(width);
    }
  }
  async function signIn(token) {
    await page.goto(base + '/app#/');
    await page.getByLabel('Access token').fill(token);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Labs', { exact: true })).toBeVisible();
  }
  try {
    await page.goto(base + '/');
    await expect(page).toHaveURL(base + '/app');
    await signIn('tok-ta-a');
    await page.getByText('+ New lab').click();
    await expect(page.locator('#f-title')).toBeVisible();
    await checkWidth('new lab');
    await expect(page.getByLabel('Access token')).toBeHidden();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByLabel('Access token')).toBeVisible();
    await expect(page.locator('#f-title')).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Sign in with an access token.')).toBeVisible();
    await signIn('tok-stu1');
    await page.getByText('Appeal by submission number').click();
    await expect(page.getByLabel('Submission number', { exact: true })).toBeVisible();
    await checkWidth('appeals');
    await page.goto(base + '/ops');
    await page.getByLabel('Observer token').fill('test-observer');
    await page.getByRole('button', { name: 'Connect' }).click();
    await expect(page.locator('#metrics')).toBeVisible();
    await expect(page.locator('#access')).toBeHidden();
    await checkWidth('operations');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
