/** Static astral backdrop drawn once per resize onto its own canvas: cheap, and never covers the camera preview. */
export function paintStarField(canvas: HTMLCanvasElement, w: number, h: number, count: number, dpr: number): void {
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h, r = 0.4 + rnd() * rnd() * 1.6, a = 0.25 + rnd() * 0.65;
    ctx.fillStyle = `rgba(${200 + Math.floor(rnd() * 55)},${210 + Math.floor(rnd() * 45)},255,${a})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // a faint constellation line or two
  ctx.strokeStyle = 'rgba(180,190,255,0.08)'; ctx.lineWidth = 1;
  for (let c = 0; c < 3; c++) {
    ctx.beginPath(); let x = rnd() * w, y = rnd() * h * 0.7; ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.4) * w * 0.12; y += (rnd() - 0.3) * h * 0.1; ctx.lineTo(x, y); }
    ctx.stroke();
  }
}
