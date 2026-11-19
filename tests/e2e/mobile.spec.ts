import { expect, test } from '@playwright/test';
import { TRIANGLE, call, draw } from './helpers';

test('mobile defaults to touch, draws with a finger without scrolling the page, and the HUD fits', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile project only');
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/');
  expect(await call<string>(page, 'return s.save.getSettings().inputMode;')).toBe('touch');
  await page.getByRole('button', { name: 'Practice Chamber' }).click();
  expect(await call<string>(page, 'return s.input.mode;')).toBe('touch');
  const touchAction = await page.evaluate(() => getComputedStyle(document.querySelector('.stage')!).touchAction);
  expect(touchAction).toBe('none');
  await draw(page, TRIANGLE, { pointer: 'touch' });
  await expect(page.locator('.result__head')).toContainText('Cinder');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // viewport / safe-area handling and no horizontal overflow
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('meta[name=viewport]')!.getAttribute('content'))).toContain('viewport-fit=cover');
  await page.getByRole('button', { name: /Menu/ }).click();
  await page.getByRole('button', { name: 'Rift Defense' }).click();
  for (const sel of ['.ward', '.mana-block', '.spellbar']) { const b = await page.locator(sel).boundingBox(); expect(b).not.toBeNull(); expect(b!.x).toBeGreaterThanOrEqual(0); expect(b!.x + b!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1); }
});

test('touch targets are at least 44px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile project only');
  await page.goto('/');
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a, [role=switch], [role=radio]')].map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return { t: e.textContent?.slice(0, 20), w: r.width, h: r.height }; }).filter((b) => b.w > 0 && (b.h < 43.5 || b.w < 43.5)));
  expect(small).toEqual([]);
});
