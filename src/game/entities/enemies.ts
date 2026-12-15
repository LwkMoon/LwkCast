import { BULWARK, ENEMY_BALANCE, SPAWN_Y, WARDEN, hpScale, type EnemyKind } from '@/config/balance';
import { profileFor } from '@/config/elements';
import type { DamageElement } from '@/config/spells';
import type { BossState, Enemy } from '../types';

export function createBossState(tier: number): BossState {
  return {
    tier, pattern: 'idle', timer: WARDEN.idleBetweenPatterns, telegraphTotal: 0, cycle: 0,
    sealElement: null, sealHp: 0, sealTimer: 0, openingTimer: 0, addTimer: WARDEN.addInterval, barrageLeft: 0, barrageGap: 0, introTimer: 2.5,
  };
}

export interface CreateEnemyOpts {
  id: number;
  kind: EnemyKind;
  x: number;
  weakness: DamageElement;
  wave: number;
  time: number;
  tier?: number;
  /** Difficulty health multiplier. */
  hpMultiplier?: number;
}

export function createEnemy(o: CreateEnemyOpts): Enemy {
  const b = ENEMY_BALANCE[o.kind];
  const tier = o.tier ?? 1;
  const boss = o.kind === 'warden';
  const mul = o.hpMultiplier ?? 1;
  const hp = Math.round((boss ? b.hp * (1 + WARDEN.hpPerTier * (tier - 1)) : b.hp * hpScale(o.wave)) * mul);
  const profile = profileFor(o.weakness, true);
  const e: Enemy = {
    id: o.id, kind: o.kind, x: o.x, y: boss ? 0.02 : SPAWN_Y, hp, maxHp: hp,
    weakness: profile.weakness, resistance: profile.resistance,
    mode: 'advance', modeTimer: 0, slowUntil: 0, slowFactor: 1,
    shield: o.kind === 'bulwark' ? BULWARK.shield : 0, maxShield: o.kind === 'bulwark' ? BULWARK.shield : 0,
    born: o.time, dead: false,
  };
  if (boss) e.boss = createBossState(tier);
  return e;
}
