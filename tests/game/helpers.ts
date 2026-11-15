import { GameEngine, STEP } from '@/game/GameEngine';
import type { Enemy, GameEvent } from '@/game/types';
import type { EnemyKind } from '@/config/balance';
import type { DamageElement } from '@/config/spells';

export function makeEngine(opts: { seed?: number; aspect?: number } = {}): { g: GameEngine; events: GameEvent[] } {
  const g = new GameEngine({ seed: opts.seed ?? 1, aspect: opts.aspect ?? 1 });
  const events: GameEvent[] = [];
  g.on((e) => events.push(e));
  g.start();
  return { g, events };
}

/** Run the simulation for `seconds` in fixed steps. */
export function run(g: GameEngine, seconds: number): void {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) g.step(STEP);
}

/** Put an enemy on the field at a known place, bypassing the wave schedule. */
export function put(g: GameEngine, kind: EnemyKind, weakness: DamageElement, x = 0.5, y = 0.4): Enemy {
  const e = g.spawn(kind, x, { weakness });
  e.y = y;
  return e;
}

/** Skip the opening intermission so only manually placed enemies exist. */
export function quiet(g: GameEngine): void {
  g.waves.timer = 1e9;
}

export const of = <T extends GameEvent['type']>(events: GameEvent[], type: T): Array<Extract<GameEvent, { type: T }>> =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

/** Step until `pred` is true (checked each step). Returns elapsed seconds; throws if it never happens. */
export function runUntil(g: GameEngine, pred: () => boolean, maxSeconds = 60): number {
  const start = g.time;
  const n = Math.round(maxSeconds / STEP);
  for (let i = 0; i < n; i++) {
    if (pred()) return g.time - start;
    g.step(STEP);
  }
  if (pred()) return g.time - start;
  throw new Error(`condition not reached within ${maxSeconds}s (sim time ${g.time.toFixed(2)})`);
}

/** Wait out casting recovery and refill mana so a test can cast again. */
export function ready(g: GameEngine): void {
  g.mana.value = g.mana.max;
  run(g, 0.5);
  g.mana.value = g.mana.max;
}
