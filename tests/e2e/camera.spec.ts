import { expect, test } from '@playwright/test';
import { TRIANGLE, call, draw } from './helpers';

/**
 * Camera lifecycle with a Chromium FAKE camera device (no hardware, no real hand). In the offline build the
 * MediaPipe package is stubbed, so the model load fails: this exercises permission → stream → model failure →
 * full teardown → fallback to mouse. Real hand tracking is NOT verified here (see docs/TESTING.md, manual procedure).
 */
test.describe('camera allowed (fake device)', () => {
  test.use({ permissions: ['camera'] }); // the fake camera device itself is enabled by launch flags in the Playwright config

  test('no camera until the player asks; a failed model releases every track and falls back to mouse', async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem('f')) { localStorage.clear(); sessionStorage.setItem('f', '1'); } });
    const requests: Array<{ url: string; method: string }> = []; page.on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
    await page.goto('/');
    // opening the app and menus never touches the camera
    expect(await page.evaluate(() => (window as any).__lwkcast.webcam.cameraActive)).toBe(false);
    await page.getByRole('button', { name: 'Settings' }).click();
    expect(await page.evaluate(() => (window as any).__lwkcast.webcam.cameraActive)).toBe(false);
    // instrument getUserMedia to observe every track
    await page.evaluate(() => { const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); (window as any).__tracks = []; navigator.mediaDevices.getUserMedia = async (c) => { const s = await orig(c); (window as any).__tracks.push(...s.getTracks()); return s; }; });
    await page.getByRole('button', { name: 'Turn camera on' }).click();
    // The model cannot load in the offline build: the player must be told, in words, with a way forward.
    await expect(page.locator('.notice').filter({ hasText: /Hand-tracking model failed/ })).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.notice')).toContainText(/mouse and touch still work/i);
    const state = await page.evaluate(() => ({ active: (window as any).__lwkcast.webcam.cameraActive, tracks: (window as any).__tracks.map((t: MediaStreamTrack) => t.readyState), src: (document.querySelector('.stage__video') as HTMLVideoElement).srcObject }));
    expect(state.tracks.length).toBeGreaterThan(0); expect(state.tracks.every((s: string) => s === 'ended')).toBe(true); // camera light off
    expect(state.active).toBe(false); expect(state.src).toBeNull();
    // the app is still playable with the mouse
    await page.getByRole('button', { name: /Back/ }).click(); await page.getByRole('button', { name: 'Practice Chamber' }).click();
    await expect(page.getByRole('heading', { name: 'Practice Chamber' })).toBeVisible({ timeout: 20000 }); // camera start-up is attempted first, then it falls back
    await draw(page, TRIANGLE); await expect(page.locator('.result__head')).toContainText('Cinder');
    // nothing was ever POSTed anywhere
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  test('starting Rift Defense in webcam mode prompts only after the click and falls back with a visible notice', async ({ page }) => {
    await page.addInitScript(() => { localStorage.clear(); localStorage.setItem('lwkcast:settings', JSON.stringify({ version: 1, inputMode: 'webcam' })); });
    await page.goto('/');
    expect(await page.evaluate(() => (window as any).__lwkcast.webcam.cameraActive)).toBe(false);
    await page.getByRole('button', { name: 'Rift Defense' }).click();
    await expect(page.getByLabel(/Ward integrity/)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.toast')).toContainText(/instead/i, { timeout: 15000 });
    await expect(page.locator('.toast')).toContainText(/model/i);
    expect(await call<boolean>(page, 'return s.webcam.cameraActive;')).toBe(false);
    expect(await call<string>(page, 'return s.input.mode;')).toBe('mouse');
  });
});

test.describe('camera denied', () => {
  test.use({ permissions: [] });
  test('permission denied produces a clear message and mouse play still works', async ({ page, context }) => {
    await context.clearPermissions();
    await page.addInitScript(() => { localStorage.clear(); navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('denied'), { name: 'NotAllowedError' }); }; });
    await page.goto('/'); await page.getByRole('button', { name: 'Settings' }).click(); await page.getByRole('button', { name: 'Turn camera on' }).click();
    await expect(page.getByText(/Camera permission was denied/).first()).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Back/ }).click(); await page.getByRole('button', { name: 'Practice Chamber' }).click();
    await draw(page, TRIANGLE); await expect(page.locator('.result__head')).toContainText('Cinder');
  });
});
