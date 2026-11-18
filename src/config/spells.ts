/** Central spell definitions. Spell ORDER matches the legacy LwkCast `sp[]` save array (index migration depends on it). */

export const SPELL_IDS = ['cinder', 'undertow', 'gale', 'stoneward', 'arcflash', 'null'] as const;
export type SpellId = (typeof SPELL_IDS)[number];

export const ELEMENTS = ['fire', 'water', 'wind', 'earth', 'lightning', 'antimagic'] as const;
export type Element = (typeof ELEMENTS)[number];

/** Elements that deal damage (Null is anti-magic and never counts as a weakness). */
export const DAMAGE_ELEMENTS = ['fire', 'water', 'wind', 'earth', 'lightning'] as const;
export type DamageElement = (typeof DAMAGE_ELEMENTS)[number];

export interface SpellDef {
  id: SpellId;
  index: number;
  name: string;
  element: Element;
  /** Plain-language name of the drawn symbol (shown with text, never colour alone). */
  symbol: string;
  /** How to draw it, for tutorial copy. */
  drawHint: string;
  color: string;
  /** Short text mark used next to colour so elements are never colour-only. */
  elementMark: string;
  role: string;
  description: string;
  casting: string;
  /** Initial mana cost; tuned in config/balance.ts. */
  cost: number;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  cinder: {
    id: 'cinder', index: 0, name: 'Cinder', element: 'fire', symbol: 'Triangle', drawHint: 'Draw a triangle',
    color: '#ff7a2e', elementMark: '▲', role: 'Explosive damage',
    description: 'A detonating ember. Bursts on impact and scorches everything near the target.',
    casting: 'Direct hit plus an area burst. Strong against foes weak to fire.', cost: 18,
  },
  undertow: {
    id: 'undertow', index: 1, name: 'Undertow', element: 'water', symbol: 'Spiral', drawHint: 'Draw a spiral',
    color: '#2fe3ff', elementMark: '◉', role: 'Damage and slowing',
    description: 'A drowning current that drags enemies to a crawl.',
    casting: 'Moderate damage. Slows the target and every enemy caught in the swirl.', cost: 22,
  },
  gale: {
    id: 'gale', index: 2, name: 'Gale', element: 'wind', symbol: 'S-curve', drawHint: 'Draw an S',
    color: '#a8ffd9', elementMark: '≋', role: 'Fast attack and knockback',
    description: 'A cutting gust that arrives almost instantly and shoves enemies back up the field.',
    casting: 'Fastest projectile. Knocks the target back. Ideal against Ravagers.', cost: 16,
  },
  stoneward: {
    id: 'stoneward', index: 3, name: 'Stoneward', element: 'earth', symbol: 'Square', drawHint: 'Draw a square',
    color: '#c8924f', elementMark: '■', role: 'Heavy damage',
    description: 'A falling slab of bronze-veined rock. Slow to land, impossible to ignore.',
    casting: 'Heaviest single hit. Shatters Bulwark wards. Slower and costlier.', cost: 24,
  },
  arcflash: {
    id: 'arcflash', index: 4, name: 'Arcflash', element: 'lightning', symbol: 'Zigzag', drawHint: 'Draw a zigzag',
    color: '#ffd23a', elementMark: '⚡', role: 'High burst damage',
    description: 'Lightning that strikes the instant it lands and arcs to a second foe.',
    casting: 'Near-instant burst. Chains to the nearest other enemy.', cost: 26,
  },
  null: {
    id: 'null', index: 5, name: 'Null', element: 'antimagic', symbol: 'X-glyph', drawHint: 'Draw the Null glyph: ↘ then ← then ↗ in one stroke',
    color: '#cdb8ff', elementMark: '✕', role: 'Counterspell',
    description: 'A silencing sigil. It deals no damage — it unmakes hostile magic.',
    casting: 'Interrupts charging Channelers, erases hostile projectiles and strips Bulwark wards.', cost: 32,
  },
};

export const SPELL_LIST: SpellDef[] = SPELL_IDS.map((id) => SPELLS[id]);

export function spellByIndex(i: number): SpellDef | undefined {
  const id = SPELL_IDS[i];
  return id ? SPELLS[id] : undefined;
}

/** The spell that deals a given damage element. */
export const SPELL_FOR_ELEMENT: Record<DamageElement, Exclude<SpellId, 'null'>> = {
  fire: 'cinder', water: 'undertow', wind: 'gale', earth: 'stoneward', lightning: 'arcflash',
};
