import type { DamageElement, Element } from './spells';

/**
 * Centralised elemental effectiveness.
 * Every enemy shows ONE visible weakness. Its hidden-in-plain-sight resistance is the element that
 * "grounds" that weakness on the wheel below (shown in the Grimoire), so nothing is random or secret.
 *
 *   fire → wind → earth → lightning → water → fire   (each element is resisted by the one it feeds/answers)
 */
export const ELEMENT_WHEEL: DamageElement[] = ['fire', 'wind', 'earth', 'lightning', 'water'];

/** If an enemy is weak to key, it resists the mapped element. */
export const RESISTANCE_FOR_WEAKNESS: Record<DamageElement, DamageElement> = {
  fire: 'water', water: 'lightning', lightning: 'earth', earth: 'wind', wind: 'fire',
};

export const EFFECTIVE_MULTIPLIER = 2.0;
export const RESISTED_MULTIPLIER = 0.55;
export const NEUTRAL_MULTIPLIER = 1.0;

export type Effectiveness = 'effective' | 'normal' | 'resisted';

export interface ElementProfile {
  weakness: DamageElement;
  resistance: DamageElement | null;
}

export function profileFor(weakness: DamageElement, resistant = true): ElementProfile {
  return { weakness, resistance: resistant ? RESISTANCE_FOR_WEAKNESS[weakness] : null };
}

/** Anti-magic never participates in the elemental table. */
export function effectiveness(attack: Element, target: ElementProfile): Effectiveness {
  if (attack === 'antimagic') return 'normal';
  if (attack === target.weakness) return 'effective';
  if (target.resistance && attack === target.resistance) return 'resisted';
  return 'normal';
}

export function multiplierFor(e: Effectiveness): number {
  return e === 'effective' ? EFFECTIVE_MULTIPLIER : e === 'resisted' ? RESISTED_MULTIPLIER : NEUTRAL_MULTIPLIER;
}

export const EFFECTIVENESS_LABEL: Record<Effectiveness, string> = {
  effective: 'Weakness hit', normal: '', resisted: 'Resisted',
};
