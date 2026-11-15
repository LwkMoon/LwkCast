import { COMBO } from '@/config/balance';
import type { SpellId } from '@/config/spells';

/**
 * Different spells in succession extend the chain; repeating the last spell refreshes the window but adds nothing;
 * letting the window lapse resets it. Multiplier = chain length, capped.
 */
export class ComboSystem {
  chain = 0;
  best = 0;
  lastSpell: SpellId | null = null;
  expiresAt = 0;

  get multiplier(): number { return Math.max(1, Math.min(COMBO.maxMultiplier, this.chain)); }

  register(spell: SpellId, now: number): { chain: number; multiplier: number; extended: boolean } {
    if (this.chain > 0 && now > this.expiresAt) this.reset();
    let extended = false;
    if (this.lastSpell === null) { this.chain = 1; extended = true; }
    else if (spell !== this.lastSpell) { this.chain = Math.min(COMBO.maxMultiplier, this.chain + 1); extended = true; }
    this.lastSpell = spell;
    this.expiresAt = now + COMBO.windowSeconds;
    this.best = Math.max(this.best, this.chain);
    return { chain: this.chain, multiplier: this.multiplier, extended };
  }

  /** Returns true on the step the window lapses. */
  update(now: number): boolean {
    if (this.chain > 0 && now > this.expiresAt) { this.reset(); return true; }
    return false;
  }

  remaining(now: number): number { return this.chain > 0 ? Math.max(0, this.expiresAt - now) : 0; }
  reset(): void { this.chain = 0; this.lastSpell = null; this.expiresAt = 0; }
}
