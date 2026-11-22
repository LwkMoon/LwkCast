import { useState } from 'react';
import { COSMETICS, MASTERY_RANKS, cosmeticsOf, describeCondition, masteryRank, nextMastery, type Cosmetic, type CosmeticKind, type SelectionKind } from '@/config/progression';
import { ELEMENT_WHEEL, RESISTANCE_FOR_WEAKNESS } from '@/config/elements';
import { SPELLS, SPELL_FOR_ELEMENT, SPELL_LIST, type SpellId } from '@/config/spells';
import { spellCost } from '@/config/balance';
import { useProgress, useServices } from '@/app/ServicesContext';
import { Button, Meter, SpellGlyph, cssVars } from '@/ui/components/common';

type Tab = 'spells' | 'cosmetics' | 'achievements';
const KIND_LABEL: Record<Exclude<CosmeticKind, 'achievement'>, string> = { trail: 'Trails', circle: 'Magic circles', rune: 'Rune styles', theme: 'Colour themes', title: 'Titles' };

export function GrimoireScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('spells');
  const [sel, setSel] = useState<SpellId>('cinder');
  return (
    <section className="grimoire" aria-labelledby="grim-h">
      <div className="page-head"><Button kind="ghost" onClick={onBack}>← Back</Button><h1 id="grim-h" className="page-title">Grimoire</h1></div>
      <div className="tabs" role="tablist" aria-label="Grimoire sections">
        {(['spells', 'cosmetics', 'achievements'] as Tab[]).map((t) => <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} className={`tabs__t ${tab === t ? 'is-on' : ''}`} onClick={() => setTab(t)}>{t === 'spells' ? 'Spells' : t === 'cosmetics' ? 'Rewards' : 'Achievements'}</button>)}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'spells' && <Spells sel={sel} setSel={setSel} />}
        {tab === 'cosmetics' && <Rewards />}
        {tab === 'achievements' && <Achievements />}
      </div>
    </section>
  );
}

function Spells({ sel, setSel }: { sel: SpellId; setSel: (s: SpellId) => void }) {
  const p = useProgress();
  const s = SPELLS[sel];
  const rec = p.spells[sel];
  const rank = masteryRank(rec);
  const next = nextMastery(rec);
  return (
    <div className="spells">
      <ul className="spells__list" aria-label="Spells">
        {SPELL_LIST.map((x) => (
          <li key={x.id}><button className={`spells__b ${sel === x.id ? 'is-on' : ''}`} aria-current={sel === x.id} style={cssVars({ '--c': x.color })} onClick={() => setSel(x.id)}>
            <SpellGlyph spell={x.id} size={44} /><span className="spells__n">{x.name}<small>{masteryRank(p.spells[x.id])}</small></span>
          </button></li>
        ))}
      </ul>
      <article className="spell panel" style={cssVars({ '--c': s.color })} aria-labelledby="spell-h">
        <div className="spell__art"><SpellGlyph spell={sel} size={150} label /></div>
        <div className="spell__body">
          <h2 id="spell-h" className="spell__name">{s.name}</h2>
          <p className="spell__tags"><span className="chip">{s.elementMark} {s.element}</span><span className="chip">{s.symbol}</span><span className="chip">{spellCost(sel)} mana</span></p>
          <p>{s.description}</p>
          <p className="muted"><strong>In combat:</strong> {s.casting}</p>
          <p className="muted"><strong>How to draw:</strong> {s.drawHint}.</p>
          <dl className="stats">
            <div><dt>Casts</dt><dd>{rec.casts}</dd></div>
            <div><dt>Best accuracy</dt><dd>{rec.bestAccuracy}%</dd></div>
            <div><dt>Best hit</dt><dd>{rec.bestPower || '—'}</dd></div>
            <div><dt>Weakness hits</dt><dd>{rec.effectiveHits}</dd></div>
            <div><dt>Mastery</dt><dd><strong>{rank}</strong></dd></div>
          </dl>
          <div className="mastery" aria-label="Mastery progress">
            <div className="mastery__ranks">{MASTERY_RANKS.map((r) => <span key={r} className={MASTERY_RANKS.indexOf(r) <= MASTERY_RANKS.indexOf(rank) ? 'is-on' : ''}>{r}</span>)}</div>
            {next ? <><Meter kind="progress" value={Math.min(rec.casts, nextCasts(rank))} max={nextCasts(rank)} label={`Casts toward ${next.rank}`} /><p className="muted">Next: <strong>{next.rank}</strong>, with {next.need}.</p></> : <p className="muted">Fully mastered.</p>}
          </div>
        </div>
      </article>
      <aside className="panel wheel" aria-labelledby="wheel-h">
        <h2 id="wheel-h" className="h2">Element wheel</h2>
        <p className="muted">Every foe wears the symbol of the spell it is weak to (double damage) and resists exactly one other element (about half damage), listed below. Null stands outside the wheel.</p>
        <ol className="wheel__ring">{ELEMENT_WHEEL.map((w) => <li key={w}>Foes marked <strong>{SPELLS[SPELL_FOR_ELEMENT[w]].name}</strong> ({w}) take double damage from {SPELLS[SPELL_FOR_ELEMENT[w]].name} and resist <strong>{SPELLS[SPELL_FOR_ELEMENT[RESISTANCE_FOR_WEAKNESS[w]]].name}</strong>.</li>)}</ol>
      </aside>
    </div>
  );
}
const nextCasts = (rank: string): number => (rank === 'Novice' ? 25 : rank === 'Adept' ? 100 : 300);

function Rewards() {
  const p = useProgress();
  const { save, stage } = useServices();
  const choose = (kind: SelectionKind, id: string) => { if (save.select(kind, id)) stage.applyCosmetics(); };
  return (
    <div className="rewards">
      {(Object.keys(KIND_LABEL) as Array<keyof typeof KIND_LABEL>).map((kind) => (
        <section key={kind} className="panel" aria-labelledby={`r-${kind}`}>
          <h2 id={`r-${kind}`} className="h2">{KIND_LABEL[kind]}</h2>
          <ul className="grid">{cosmeticsOf(kind).map((c) => <CosmeticCard key={c.id} c={c} unlocked={p.unlocked.includes(c.id)} selected={p.selected[kind as SelectionKind] === c.id} onSelect={() => choose(kind as SelectionKind, c.id)} />)}</ul>
        </section>
      ))}
    </div>
  );
}

function CosmeticCard({ c, unlocked, selected, onSelect }: { c: Cosmetic; unlocked: boolean; selected: boolean; onSelect: () => void }) {
  const swatch = c.rgb ? { background: `rgb(${c.rgb.join(',')})` } : undefined;
  return (
    <li className={`cos ${unlocked ? '' : 'is-locked'} ${selected ? 'is-sel' : ''}`}>
      {swatch && <span className="cos__sw" style={swatch} aria-hidden="true" />}
      <div className="cos__b"><strong>{c.name}</strong><span className="muted">{unlocked ? c.description : `Locked · ${describeCondition(c.condition)}`}</span></div>
      {unlocked ? <Button kind={selected ? 'primary' : 'secondary'} onClick={onSelect} label={`${selected ? 'Equipped' : 'Equip'} ${c.name}`}>{selected ? 'Equipped' : 'Equip'}</Button> : <span className="cos__lock" role="img" aria-label="Locked">🔒</span>}
    </li>
  );
}

function Achievements() {
  const p = useProgress();
  const list = COSMETICS.filter((c) => c.kind === 'achievement');
  const done = list.filter((c) => p.unlocked.includes(c.id)).length;
  return (
    <section className="panel" aria-labelledby="ach-h">
      <h2 id="ach-h" className="h2">Achievements <span className="muted">{done}/{list.length}</span></h2>
      <ul className="ach">{list.map((c) => { const on = p.unlocked.includes(c.id); return <li key={c.id} className={on ? 'is-on' : ''}><span className="ach__i" aria-hidden="true">{on ? '★' : '☆'}</span><div><strong>{c.name}</strong><span className="muted"> {c.description}</span>{!on && <div className="muted">{describeCondition(c.condition)}</div>}</div><span className="sr-only">{on ? 'Earned' : 'Not yet earned'}</span></li>; })}</ul>
    </section>
  );
}
