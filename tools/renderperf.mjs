// Render stress test in headless Chromium (software-rendered; NOT representative of a user's GPU). Reports measured numbers only.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('lwkcast:progress', JSON.stringify({ version: 1, tutorialDone: true })); localStorage.setItem('lwkcast:settings', JSON.stringify({ version: 1, graphics: { quality: 'high', motion: 'full', showDiagnostics: false } })); } });
await page.goto('' + (process.env.BASE_URL ?? 'http://localhost:4173/') + ''); await page.getByRole('button', { name: 'Rift Defense' }).click(); await page.waitForTimeout(500);
for (const q of ['high', 'medium', 'low']) {
  const r = await page.evaluate(async (q) => {
    const s = window.__lwkcast; s.save.updateSettings((x) => { x.graphics.quality = q; });
    const g = s.session.engine; g.waves.timer = 1e9; g.enemies.length = 0; g.ward = 99;
    const kinds = ['hollow', 'ravager', 'channeler', 'bulwark']; for (let i = 0; i < 14; i++) { const e = g.spawn(kinds[i % 4], 0.08 + (i / 14) * 0.84, {}); e.y = 0.12 + (i % 5) * 0.1; e.slowUntil = 1e9; e.slowFactor = 0.01; if (e.kind === 'channeler') { e.mode = 'channel'; e.modeTimer = 3; } }
    const spells = ['cinder', 'undertow', 'gale', 'stoneward', 'arcflash', 'null']; const samples = []; let n = 0; const t0 = performance.now();
    await new Promise((res) => { const tick = () => { const now = performance.now(); if ((now - t0) % 450 < 17) { const sp = spells[n++ % 6]; const cx = 0.25 + Math.random() * 0.5, cy = 0.35 + Math.random() * 0.2; const pts = Array.from({ length: 30 }, (_, i) => ({ x: cx + 0.09 * Math.cos(i / 4.7), y: cy + 0.12 * Math.sin(i / 4.7), t: i })); s.stage.renderer.castCircle(sp, pts, 92); g.mana.value = 100; g.spellState.recoveryUntil = 0; g.cast({ spell: sp, quality: 92, aim: { x: cx, y: cy } }); for (const e of g.enemies) { e.hp = e.maxHp; if (e.shield !== undefined && e.kind === 'bulwark') e.shield = e.maxShield; } }
      if (now - t0 > 1500 && samples.length < 1) { /* warm-up done */ } if (now - t0 > 7500) return res(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const d = s.stage.diagnostics; return { quality: d.quality, fps: +d.fps.toFixed(1), meanMs: +d.frameMeanMs.toFixed(1), p95Ms: +d.frameP95Ms.toFixed(1), drawMs: +d.renderMs.toFixed(2), particles: d.particles, enemies: g.enemies.length, cap: s.stage.renderer.particles.capacity };
  }, q);
  console.log(JSON.stringify(r));
}
await b.close();
