import { MANA } from '@/config/balance';

export class ManaSystem {
  value: number;
  readonly max: number;
  readonly regen: number;

  constructor(max: number = MANA.max, regen: number = MANA.regenPerSecond) {
    this.max = max;
    this.regen = regen;
    this.value = max;
  }
  update(dt: number): void { this.value = Math.min(this.max, this.value + this.regen * dt); }
  canAfford(cost: number): boolean { return this.value + 1e-9 >= cost; }
  spend(cost: number): boolean {
    if (!this.canAfford(cost)) return false;
    this.value = Math.max(0, this.value - cost);
    return true;
  }
  get fraction(): number { return this.value / this.max; }
  /** Seconds until `cost` is affordable. */
  secondsUntil(cost: number): number { return Math.max(0, (cost - this.value) / this.regen); }
}
