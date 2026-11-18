import { useId, type ReactNode } from 'react';

export function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <div className="field__label"><label id={id}>{label}</label>{hint && <span className="field__hint">{hint}</span>}</div>
      <button role="switch" aria-checked={checked} aria-labelledby={id} className={`switch ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}><span className="switch__knob" /><span className="switch__text">{checked ? 'On' : 'Off'}</span></button>
    </div>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, format, hint }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <div className="field__label"><label htmlFor={id}>{label}</label>{hint && <span className="field__hint">{hint}</span>}</div>
      <div className="slider"><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e: { target: { value: string } }) => onChange(Number(e.target.value))} aria-valuetext={format ? format(value) : String(Math.round(value * 100))} /><output htmlFor={id}>{format ? format(value) : `${Math.round(value * 100)}%`}</output></div>
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field field--col" role="radiogroup" aria-labelledby={id}>
      <div className="field__label"><span id={id}>{label}</span>{hint && <span className="field__hint">{hint}</span>}</div>
      <div className="seg">{options.map((o) => <button key={o.value} role="radio" aria-checked={value === o.value} className={`seg__b ${value === o.value ? 'is-on' : ''}`} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return <section className="panel settings__sec" aria-labelledby={id}><h2 id={id} className="h2">{title}</h2>{children}</section>;
}
