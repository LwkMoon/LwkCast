import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { SPELLS, type SpellId } from '@/config/spells';
import { idealOutline } from '@/recognizer/templates';

/** Typed inline CSS custom properties (React's CSSProperties does not know `--x` keys). */
export const cssVars = (v: Record<`--${string}`, string>): CSSProperties => v as CSSProperties;

export function Button({ children, onClick, kind = 'secondary', disabled, label, autoFocus, type = 'button' }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; label?: string; autoFocus?: boolean; type?: 'button' | 'submit' }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  return <button ref={ref} type={type} className={`btn btn--${kind}`} onClick={onClick} disabled={disabled} aria-label={label}>{children}</button>;
}

/** The spell's symbol as SVG: the exact shape the player must draw. Text name accompanies it wherever it is used. */
const spiralPts = Array.from({ length: 50 }, (_, i) => { const t = i / 49; const a = t * 4 * Math.PI; const r = 0.5 * (1 - 0.9 * t); return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) }; });
const sPts = Array.from({ length: 36 }, (_, i) => { const t = i / 35; return { x: 0.5 - 0.4 * Math.sin(t * 2 * Math.PI), y: t }; });
export function glyphPath(spell: SpellId): string {
  const pts = spell === 'undertow' ? spiralPts : spell === 'gale' ? sPts : idealOutline(spell);
  return pts.map((p, i) => `${i ? 'L' : 'M'}${(p.x * 80 + 10).toFixed(1)} ${(p.y * 80 + 10).toFixed(1)}`).join(' ');
}
export function SpellGlyph({ spell, size = 64, label = false }: { spell: SpellId; size?: number; label?: boolean }) {
  const color = SPELLS[spell].color;
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label ? `${SPELLS[spell].name} symbol: ${SPELLS[spell].symbol}` : undefined} aria-hidden={label ? undefined : true}>
      <circle cx="50" cy="50" r="46" fill="rgba(8,10,28,.6)" stroke={color} strokeOpacity=".45" strokeWidth="1.5" />
      <path d={glyphPath(spell)} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
    </svg>
  );
}

export function Wordmark({ size = 'lg' }: { size?: 'sm' | 'lg' }) {
  return (
    <div className={`wordmark wordmark--${size}`} role="img" aria-label="LwkCast">
      <svg className="wordmark__ring" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity=".5" />
        <circle cx="100" cy="100" r="78" fill="none" stroke="currentColor" strokeWidth=".6" strokeDasharray="3 7" strokeOpacity=".6" />
        <path d="M100 18 L172 142 L28 142 Z M100 182 L28 58 L172 58 Z" fill="none" stroke="currentColor" strokeWidth=".8" strokeOpacity=".55" />
        {Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return <line key={i} x1={100 + Math.cos(a) * 92} y1={100 + Math.sin(a) * 92} x2={100 + Math.cos(a) * 97} y2={100 + Math.sin(a) * 97} stroke="currentColor" strokeWidth="1" strokeOpacity=".7" />; })}
      </svg>
      <span className="wordmark__text" aria-hidden="true">LWKCAST</span>
    </div>
  );
}

export function Modal({ title, children, onClose, labelledBy }: { title: string; children: ReactNode; onClose?: () => void; labelledBy?: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-autofocus], button, [href], input')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const first = f[0]!, last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal" role="presentation">
      <div ref={ref} className="modal__card" role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? id}>
        <h2 id={labelledBy ?? id} className="modal__title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Toasts({ items, onDismiss }: { items: Array<{ id: number; text: string }>; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timers = items.map((t) => setTimeout(() => onDismiss(t.id), 4200));
    return () => timers.forEach(clearTimeout);
  }, [items, onDismiss]);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => <div key={t.id} className="toast">{t.text}</div>)}
    </div>
  );
}

export function Meter({ value, max = 1, label, kind = 'mana' }: { value: number; max?: number; label: string; kind?: 'mana' | 'boss' | 'seal' | 'progress' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return <div className={`meter meter--${kind}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(value)}><div className="meter__fill" style={{ width: `${pct}%` }} /></div>;
}
