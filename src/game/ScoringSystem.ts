import { SCORING, qualityScoreBonus } from '@/config/balance';

export class ScoringSystem {
  score = 0;
  add(points: number): number { const p = Math.max(0, Math.round(points)); this.score += p; return p; }

  /** Points for defeating an enemy: base × combo × (1 + accuracy bonus), plus a flat bonus for a weakness finisher. */
  static defeatPoints(base: number, multiplier: number, quality: number, effectiveFinisher: boolean): number {
    return Math.round(base * multiplier * (1 + qualityScoreBonus(quality))) + (effectiveFinisher ? SCORING.effectiveHitBonus * multiplier : 0);
  }
}
