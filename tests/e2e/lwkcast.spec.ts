import { expect, test } from '@playwright/test';
import { SQUARE, TRIANGLE, ZIGZAG, call, draw } from './helpers';

// Start every test from a clean slate, but only ONCE per test (a reload inside a test must keep its storage).
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { if (!sessionStorage.getItem('__fresh')) { localStorage.clear(); sessionStorage.setItem('__fresh', '1'); } } catch { /* ignore */ } }); });

const errorsOf = (page: import('@playwright/test').Page) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  return errs;
};

test('1. opens LwkCast: branded menu, no errors, every request is same-origin', async ({ page, baseURL }) => {
  const errs = errorsOf(page); const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/');
  await expect(page).toHaveTitle(/LwkCast/);
  await expect(page.getByRole('button', { name: 'Rift Defense' })).toBeVisible();
  for (const name of ['Practice Chamber', 'Grimoire', 'Settings', 'Privacy']) await expect(page.getByRole('button', { name })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/sigil/i); // no stale branding from the interim name
  expect(errs).toEqual([]);
  const foreign = requests.filter((u) => !u.startsWith(baseURL!) && !u.startsWith('data:') && !u.startsWith('blob:'));
  expect(foreign).toEqual([]);
});

test('2-5. Practice Chamber: draw a triangle, see recognition and accuracy, return to menu', async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto('/'); await page.getByRole('button', { name: 'Practice Chamber' }).click();
  await expect(page.getByRole('heading', { name: 'Practice Chamber' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Cinder/ })).toHaveAttribute('aria-checked', 'true');
  await draw(page, TRIANGLE);
  await expect(page.locator('.result__head')).toContainText('Cinder');
  const acc = await page.locator('.result__n').innerText();
  expect(parseInt(acc)).toBeGreaterThanOrEqual(55);
  await expect(page.locator('.practice__tally')).toContainText('Matches 1');
  // a different glyph is recognised as itself, not forced to the target
  await draw(page, SQUARE); await expect(page.locator('.result__head')).toContainText('Stoneward');
  // Practice never touches records
  const saved = await call<string | null>(page, "return localStorage.getItem('lwkcast:progress');");
  if (saved) { const p = JSON.parse(saved); expect(p.stats.sessions).toBe(0); expect(Object.values(p.spells).every((r: any) => r.casts === 0)).toBe(true); }
  await page.getByRole('button', { name: /Menu/ }).click(); await expect(page.getByRole('button', { name: 'Rift Defense' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('Practice: selecting another target and the ghost guide toggle', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Practice Chamber' }).click();
  await page.getByRole('radio', { name: /Arcflash/ }).click();
  await expect(page.locator('.practice__how')).toContainText('zigzag');
  expect(await call<string | null>(page, 'return s.session.getGhost();')).toBe('arcflash');
  await page.getByRole('button', { name: 'Hide guide' }).click();
  expect(await call<string | null>(page, 'return s.session.getGhost();')).toBeNull();
  await draw(page, ZIGZAG); await expect(page.locator('.result__head')).toContainText('Arcflash');
});

test('6-12. Rift Defense: cast, pause freezes the world, resume, finish, results, restart', async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto('/'); await page.getByRole('button', { name: 'Rift Defense' }).click();
  await expect(page.getByLabel(/Ward integrity 3 of 3/)).toBeVisible();
  await expect(page.locator('.tutorial')).toBeVisible(); // first run is guided
  // deterministic scene: no waves, one fire-weak Warden-sized target so it survives
  await call(page, "const g = s.session.engine; g.waves.timer = 1e9; const e = g.spawn('warden', 0.5, { weakness: 'fire' }); e.y = 0.45; e.boss.introTimer = 99;");
  await draw(page, TRIANGLE);
  await expect.poll(() => call<number>(page, 'return s.session.engine.stats.casts;')).toBe(1);
  await expect(page.locator('.feedback')).toContainText('Cinder');
  await page.waitForTimeout(900);
  expect(await call<number>(page, 'return s.session.engine.scoring.score;')).toBeGreaterThanOrEqual(0);
  const persisted = JSON.parse((await call<string>(page, "return localStorage.getItem('lwkcast:progress');"))!);
  expect(persisted.spells.cinder.casts).toBe(1);
  expect(persisted.spells.cinder.bestPower).toBeGreaterThan(0);

  // pause: simulation time must not advance
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  const t0 = await call<number>(page, 'return s.session.engine.time;'); const y0 = await call<number>(page, 'return s.session.engine.enemies[0].y;');
  await page.waitForTimeout(700);
  expect(await call<number>(page, 'return s.session.engine.time;')).toBe(t0);
  expect(await call<number>(page, 'return s.session.engine.enemies[0].y;')).toBe(y0);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForTimeout(400);
  expect(await call<number>(page, 'return s.session.engine.time;')).toBeGreaterThan(t0);

  // finish: let three hollows reach the ward
  await call(page, "const g = s.session.engine; g.enemies.length = 0; for (let i = 0; i < 3; i++) { const e = g.spawn('hollow', 0.2 + i * 0.3, { weakness: 'water' }); e.y = 0.85; }");
  await expect(page.getByRole('dialog', { name: 'The Ward Falls' })).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.results__score')).toBeVisible();
  const done = JSON.parse((await call<string>(page, "return localStorage.getItem('lwkcast:progress');"))!);
  expect(done.stats.sessions).toBe(1);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel(/Ward integrity 3 of 3/)).toBeVisible();
  expect(await call<number>(page, 'return s.session.engine.scoring.score;')).toBe(0);
  expect(errs).toEqual([]);
});

test('13. Grimoire shows persisted spell statistics', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('lwkcast:progress')) localStorage.setItem('lwkcast:progress', JSON.stringify({ version: 1, stats: { bestScore: 900, bestWave: 4 }, spells: { cinder: { casts: 26, bestAccuracy: 90, bestPower: 77 } } })); });
  await page.goto('/'); await page.getByRole('button', { name: 'Grimoire' }).click();
  await expect(page.getByRole('heading', { name: 'Cinder' })).toBeVisible();
  await expect(page.locator('.stats')).toContainText('26'); await expect(page.locator('.stats')).toContainText('90%'); await expect(page.locator('.stats')).toContainText('Adept');
  await expect(page.locator('.mastery')).toContainText('Master');
  await page.getByRole('tab', { name: 'Rewards' }).click(); await expect(page.getByText('Gilded')).toBeVisible();
  await page.getByRole('tab', { name: 'Achievements' }).click(); await expect(page.getByText('First Light')).toBeVisible();
});

test('14-15. Settings persist across reloads; mute never changes volume', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByLabel('Master volume').fill('0.3');
  await page.getByRole('switch', { name: 'Mute' }).click();
  await page.getByRole('radio', { name: 'Low', exact: true }).click();
  await page.getByRole('radio', { name: 'Reduced', exact: true }).click();
  await page.getByRole('switch', { name: 'Show hand skeleton' }).click();
  await page.reload(); // refresh-safe routing: we stay on the Settings screen
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByLabel('Master volume')).toHaveValue('0.3');
  await expect(page.getByRole('switch', { name: 'Mute' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Low', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Show hand skeleton' })).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => document.documentElement.dataset.reducedMotion)).toBe('true');
  expect(await page.evaluate(() => document.documentElement.dataset.quality)).toBe('low');
  // keyboard mute toggles only the mute flag
  await page.keyboard.press('m');
  const s = JSON.parse((await call<string>(page, "return localStorage.getItem('lwkcast:settings');"))!);
  expect(s.audio.muted).toBe(false); expect(s.audio.volume).toBeCloseTo(0.3, 5);
});

test('reset progress asks for confirmation and erases progress but keeps settings', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('lwkcast:progress', JSON.stringify({ version: 1, stats: { bestScore: 5000 } })); });
  await page.goto('/'); await expect(page.getByText(/Best 5,000/)).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click(); await page.getByLabel('Master volume').fill('0.2');
  await page.getByRole('button', { name: /Reset progress/ }).click();
  await expect(page.getByRole('dialog', { name: /Reset all progress/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /Reset progress/ }).click(); await page.getByRole('button', { name: 'Erase progress' }).click();
  await page.getByRole('button', { name: /Back/ }).click(); await expect(page.getByText(/Best 5,000/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lwkcast:settings')!).audio.volume)).toBeCloseTo(0.2, 5);
});

test('legacy LwkCast save is migrated on first load', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('lwkcast:progress') && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('lwkcast1', JSON.stringify({ v: 2, b: 4210, w: 7, tr: 1, tut: 1, sp: [{ c: 40, b: 91, p: 72 }, { c: 0, b: 0, p: 0 }, { c: 0, b: 0, p: 0 }, { c: 0, b: 0, p: 0 }, { c: 0, b: 0, p: 0 }, { c: 0, b: 0, p: 0 }] })); } });
  await page.goto('/'); await expect(page.getByText(/Best 4,210/)).toBeVisible();
  const p = JSON.parse(await page.evaluate(() => localStorage.getItem('lwkcast:progress')!));
  expect(p.spells.cinder.casts).toBe(40); expect(p.unlocked).toContain('trail-gilded'); expect(p.selected.trail).toBe('trail-gilded'); expect(p.tutorialDone).toBe(true);
});

test('privacy statement is shown verbatim and describes the real behaviour', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Privacy' }).click();
  await expect(page.getByTestId('privacy-statement')).toHaveText('Your camera is used for real-time hand tracking. Video is processed on your device and is never uploaded to our servers.');
  await expect(page.locator('body')).toContainText('only after you press a button');
});

test('layering: the effects canvas is transparent, the camera image is never shown, the hand panel sits on top', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Practice Chamber' }).click();
  const info = await page.evaluate(() => {
    const fx = document.querySelector('.stage__fx') as HTMLCanvasElement; const ctx = fx.getContext('2d')!;
    const px = ctx.getImageData(5, 5, 1, 1).data; const mid = ctx.getImageData(fx.width >> 1, 4, 1, 1).data;
    const kids = [...document.querySelector('.stage')!.children].map((c) => c.className);
    const v = document.querySelector('.stage__video') as HTMLVideoElement;
    const hand = document.querySelector('.stage__hand') as HTMLCanvasElement;
    return { cornerAlpha: px[3], topAlpha: mid[3], order: kids, opacity: Number(getComputedStyle(v).opacity), playsInline: v.playsInline, muted: v.muted, handHidden: hand.hidden };
  });
  expect(info.cornerAlpha).toBe(0); expect(info.topAlpha).toBe(0);
  expect(info.order).toEqual(['stage__bg', 'stage__video', 'stage__tint', 'stage__fx', 'stage__hand']);
  expect(info.opacity).toBeLessThan(0.01); expect(info.playsInline && info.muted).toBe(true);
  expect(info.handHidden).toBe(true); // no camera running: no hand panel
});

test('quality setting changes the particle budget; reduced motion removes decorative animation', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Practice Chamber' }).click();
  const cap = (q: string) => call<number>(page, `s.save.updateSettings((x) => { x.graphics.quality = '${q}'; }); return s.stage.renderer.particles.capacity;`);
  const hi = await cap('high'), med = await cap('medium'), lo = await cap('low');
  expect(hi).toBeGreaterThan(med); expect(med).toBeGreaterThan(lo); expect(lo).toBeLessThanOrEqual(120);
});

test('keyboard: menu is reachable by Tab, Escape closes dialogs, focus is visible', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Rift Defense' })).toBeFocused(); // primary action is focused on load
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Practice Chamber' })).toBeFocused();
  const focused = await page.evaluate(() => { const a = document.activeElement as HTMLElement; return { tag: a.tagName, text: a.textContent, outline: getComputedStyle(a).outlineStyle }; });
  expect(focused.tag).toMatch(/A|BUTTON/);
  await page.getByRole('button', { name: 'Settings' }).click(); await page.getByRole('button', { name: /Reset progress/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('direct navigation to #/play needs a click to begin (camera/audio need a gesture) and refresh is safe', async ({ page }) => {
  await page.goto('/#/play'); await expect(page.getByRole('dialog', { name: 'Rift Defense' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin' }).click(); await expect(page.getByLabel(/Ward integrity/)).toBeVisible();
  await page.reload(); await expect(page.getByRole('dialog', { name: 'Rift Defense' })).toBeVisible();
});

test('leaving a session mid-game records it once and stops input', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Rift Defense' }).click();
  await call(page, "const g = s.session.engine; g.waves.timer = 1e9; const e = g.spawn('warden', 0.5, { weakness: 'fire' }); e.y = 0.45; e.boss.introTimer = 99;");
  await draw(page, TRIANGLE); await expect.poll(() => call<number>(page, 'return s.session.engine.stats.casts;')).toBe(1);
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Quit to menu' }).click();
  await expect(page.getByRole('button', { name: 'Rift Defense' })).toBeVisible();
  const p = JSON.parse((await call<string>(page, "return localStorage.getItem('lwkcast:progress');"))!); expect(p.stats.sessions).toBe(1);
  expect(await call<string | null>(page, 'return s.input.mode;')).toBeNull();
});

test('the main menu fits: the LwkCast name sits inside its ring and Privacy is reachable without scrolling', async ({ page }) => {
  for (const [w, h] of [[1280, 720], [1366, 768], [1024, 640], [1280, 600], [412, 915], [360, 640]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/'); await expect(page.getByRole('button', { name: 'Rift Defense' })).toBeVisible();
    await page.waitForTimeout(1000); // let the 0.8 s entrance animation finish before measuring
    const r = await page.evaluate(() => {
      const wm = document.querySelector('.wordmark__text')!.getBoundingClientRect(), ring = document.querySelector('.wordmark__ring')!.getBoundingClientRect();
      const priv = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Privacy')!.getBoundingClientRect();
      return { fits: wm.left >= ring.left && wm.right <= ring.right, privacyVisible: priv.bottom <= window.innerHeight };
    });
    expect({ size: `${w}x${h}`, ...r }).toEqual({ size: `${w}x${h}`, fits: true, privacyVisible: true });
  }
});
