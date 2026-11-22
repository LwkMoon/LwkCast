import { chromium } from 'playwright';
const out = 'docs/screenshots';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('lwkcast:progress', JSON.stringify({ version: 1, tutorialDone: true, stats: { bestScore: 18420, bestWave: 9, sessions: 12, kills: 180, bosses: 1, interrupts: 31, perfectCasts: 6, bestCombo: 5 }, spells: { cinder: { casts: 120, bestAccuracy: 97, bestPower: 188, effectiveHits: 64 }, undertow: { casts: 60, bestAccuracy: 90, bestPower: 61 }, gale: { casts: 95, bestAccuracy: 88, bestPower: 40 }, stoneward: { casts: 40, bestAccuracy: 92, bestPower: 210 }, arcflash: { casts: 33, bestAccuracy: 86, bestPower: 120 }, null: { casts: 28, bestAccuracy: 84, bestPower: 0 } } })); } });
const box = async () => (await page.locator('.stage').boundingBox());
async function draw(path, { hold = false } = {}) {
  const bb = await box(); const pt = ([x, y]) => ({ x: bb.x + x * bb.width, y: bb.y + y * bb.height });
  const dense = []; for (let i = 0; i < path.length - 1; i++) for (let s = 0; s < 9; s++) { const t = s / 9; dense.push([path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]); } dense.push(path.at(-1));
  const f = pt(dense[0]); await page.mouse.move(f.x, f.y); await page.mouse.down(); for (const d of dense.slice(1)) { const p = pt(d); await page.mouse.move(p.x, p.y); } if (!hold) await page.mouse.up();
}
const S = {
  cinder: [[0.5, 0.3], [0.62, 0.58], [0.38, 0.58], [0.5, 0.3]], stoneward: [[0.4, 0.32], [0.6, 0.32], [0.6, 0.58], [0.4, 0.58], [0.4, 0.32]],
  arcflash: [[0.36, 0.55], [0.43, 0.33], [0.5, 0.55], [0.57, 0.33], [0.64, 0.55]], null: [[0.4, 0.32], [0.6, 0.58], [0.4, 0.58], [0.6, 0.32]],
  gale: Array.from({ length: 28 }, (_, i) => { const t = i / 27; return [0.5 - 0.09 * Math.sin(t * 6.283), 0.28 + 0.32 * t]; }),
  undertow: Array.from({ length: 40 }, (_, i) => { const t = i / 39; const a = t * 4 * Math.PI; const r = 0.15 * (1 - 0.85 * t); return [0.5 + r * 0.56 * Math.cos(a), 0.45 + r * Math.sin(a)]; }),
};
await page.goto('' + (process.env.BASE_URL ?? 'http://localhost:4173/') + ''); await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/01-menu.png` });
await page.getByRole('button', { name: 'Practice Chamber' }).click(); await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/02-practice-guide.png` });
await draw(S.cinder, { hold: true }); await page.screenshot({ path: `${out}/03-trail-midstroke.png` }); await page.mouse.up();
for (const [name, key] of [['cinder', 'cinder'], ['undertow', 'undertow'], ['gale', 'gale'], ['stoneward', 'stoneward'], ['arcflash', 'arcflash'], ['null', 'null']]) {
  await page.getByRole('radio', { name: new RegExp(name, 'i') }).click(); await page.waitForTimeout(150);
  await draw(S[key]); await page.waitForTimeout(430); await page.screenshot({ path: `${out}/circle-${name}.png` }); await page.waitForTimeout(1100);
}
await page.getByRole('button', { name: /Menu/ }).click(); await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Rift Defense' }).click(); await page.waitForTimeout(500);
await page.evaluate(() => { const g = window.__lwkcast.session.engine; g.waves.timer = 1e9; g.wave = 8;
  const mk = (k, x, y, w) => { const e = g.spawn(k, x, { weakness: w }); e.y = y; return e; };
  mk('hollow', 0.18, 0.5, 'fire'); mk('ravager', 0.34, 0.36, 'wind'); const c = mk('channeler', 0.52, 0.3, 'earth'); c.mode = 'channel'; c.modeTimer = 1.6;
  const bu = mk('bulwark', 0.72, 0.52, 'lightning'); bu.shield = 38; mk('hollow', 0.82, 0.34, 'water'); mk('hollow', 0.65, 0.58, 'water');
  g.combo.register('cinder', g.time); g.combo.register('gale', g.time + 0.1); g.scoring.add(4820); g.mana.value = 64; });
await page.waitForTimeout(400); await page.screenshot({ path: `${out}/04-rift-defense.png` });
await page.evaluate(() => { const g = window.__lwkcast.session.engine; g.enemies.length = 0; const w = g.spawn('warden', 0.5, { weakness: 'fire', tier: 1 }); w.boss.introTimer = 0; w.y = 0.4; w.boss.sealElement = 'water'; w.boss.sealHp = 62; w.boss.sealTimer = 9; w.hp = 520; });
await page.waitForTimeout(500); await page.screenshot({ path: `${out}/05-warden-seal.png` });
await page.evaluate(() => { const w = window.__lwkcast.session.engine.enemies[0]; w.boss.sealHp = 0; w.boss.sealElement = null; w.boss.pattern = 'barrage'; w.boss.telegraphTotal = 2; w.boss.timer = 1.0; w.boss.addTimer = 99; });
await page.waitForTimeout(300); await page.screenshot({ path: `${out}/06-warden-barrage-telegraph.png` });
await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/07-pause.png` });
await page.getByRole('button', { name: 'Resume' }).click();
await page.evaluate(() => { const g = window.__lwkcast.session.engine; g.enemies.length = 0; for (let i = 0; i < 3; i++) { const e = g.spawn('hollow', 0.2 + i * 0.3, { weakness: 'water' }); e.y = 0.85; } g.scoring.add(12650); });
await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/08-results.png` });
await page.getByRole('button', { name: 'Menu' }).click(); await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Grimoire' }).click(); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/09-grimoire-spell.png` });
await page.getByRole('tab', { name: 'Rewards' }).click(); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/10-grimoire-rewards.png` });
await page.getByRole('button', { name: /Back/ }).click(); await page.getByRole('button', { name: 'Settings' }).click(); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/11-settings.png`, fullPage: false });
await page.evaluate(() => { location.hash = '#/calibrate'; }); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/12-calibration.png` });
await page.evaluate(() => { location.hash = '#/privacy'; }); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/13-privacy.png` });
const m = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const mp = await m.newPage(); await mp.addInitScript(() => { localStorage.setItem('lwkcast:progress', JSON.stringify({ version: 1, tutorialDone: true })); });
await mp.goto('' + (process.env.BASE_URL ?? 'http://localhost:4173/') + ''); await mp.waitForTimeout(800); await mp.screenshot({ path: `${out}/14-mobile-menu.png` });
await mp.getByRole('button', { name: 'Rift Defense' }).click(); await mp.waitForTimeout(500);
await mp.evaluate(() => { const g = window.__lwkcast.session.engine; g.waves.timer = 1e9; g.wave = 4; const a = g.spawn('hollow', 0.3, { weakness: 'fire' }); a.y = 0.45; const c = g.spawn('channeler', 0.7, { weakness: 'earth' }); c.y = 0.3; c.mode = 'channel'; c.modeTimer = 2; g.scoring.add(1300); });
await mp.waitForTimeout(400); await mp.screenshot({ path: `${out}/15-mobile-rift.png` });
console.log('errors:', errs.length ? errs : 'none'); await b.close();
