import { effectiveness, multiplierFor, type Effectiveness } from '@/config/elements';
import { BULWARK, SILENCED_MULTIPLIER, SPELL_BALANCE, WARDEN } from '@/config/balance';
import { SPELLS, type SpellId } from '@/config/spells';
import type { Enemy } from './types';

export type ElementalSpell = Exclude<SpellId, 'null'>;

export interface DamageInput {
  spell: ElementalSpell;
  /** Spell power from drawing quality (see powerFromQuality). */
  power: number;
  enemy: Enemy;
  /** True when an intact Bulwark ward is within aura range of this enemy. */
  auraActive: boolean;
  /** Extra factor, e.g. splash or chain falloff. */
  factor?: number;
}

export interface DamageResult {
  /** Damage to health. */
  hp: number;
  /** Damage to a Bulwark ward or Warden seal. */
  shield: number;
  /** What the player should be told: why the hit did what it did. */
  effectiveness: Effectiveness;
  /** True when the hit was absorbed by a ward/seal. */
  shielded: boolean;
  /** True when the hit landed on the Warden's seal. */
  onSeal: boolean;
}

/**
 * The single place damage rules live. Order of application:
 *   1. base × power × falloff
 *   2. elemental table (effective ×2, resisted ×0.55) — or the seal's own element rule for a sealed Warden
 *   3. situational modifiers (aura reduction, silenced/staggered exposure, Warden opening)
 *   4. ward / seal absorption (damage goes to the barrier, not health)
 */
export function computeDamage(i: DamageInput): DamageResult {
  const b = SPELL_BALANCE[i.spell];
  const e = i.enemy;
  const element = SPELLS[i.spell].element;
  let amount = b.damage * i.power * (i.factor ?? 1);

  // Warden seal: only the sealed element truly hurts it.
  if (e.boss && e.boss.sealHp > 0 && e.boss.sealElement) {
    const match = element === e.boss.sealElement;
    let seal = amount * (match ? WARDEN.sealWeaknessMultiplier : WARDEN.sealOtherMultiplier);
    if (i.spell === 'stoneward') seal *= 1.5;
    return { hp: 0, shield: seal, effectiveness: match ? 'effective' : 'resisted', shielded: true, onSeal: true };
  }

  const eff = effectiveness(element, { weakness: e.weakness, resistance: e.resistance });
  amount *= multiplierFor(eff);

  if (i.auraActive && e.kind !== 'bulwark') amount *= 1 - BULWARK.auraReduction;
  if (e.mode === 'silenced') amount *= SILENCED_MULTIPLIER;
  if (e.mode === 'staggered') amount *= BULWARK.exposedMultiplier;
  if (e.boss && e.boss.openingTimer > 0) amount *= WARDEN.openingMultiplier;

  // Bulwark ward soaks everything until broken.
  if (e.shield > 0) return { hp: 0, shield: amount * b.shieldMultiplier, effectiveness: eff, shielded: true, onSeal: false };
  return { hp: amount, shield: 0, effectiveness: eff, shielded: false, onSeal: false };
}

export const isElementalSpell = (s: SpellId): s is ElementalSpell => s !== 'null';
