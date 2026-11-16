import type { GameEvent } from '@/game/types';
import { SPELLS } from '@/config/spells';
import type { SoundId } from './soundRecipes';

const IMPACT: Record<string, SoundId> = { fire: 'impact-fire', water: 'impact-water', wind: 'impact-wind', earth: 'impact-earth', lightning: 'impact-lightning' };

export interface SoundCue { id: SoundId; pitch?: number }

/** Map a simulation event to the sounds it should trigger (pure; the audio engine plays them). */
export function soundsForEvent(e: GameEvent): SoundCue[] {
  switch (e.type) {
    case 'cast': return [{ id: `cast-${e.spell}` as SoundId, pitch: 0.92 + (e.quality / 100) * 0.2 }];
    case 'cast-rejected': return [{ id: 'reject' }];
    case 'hit': {
      const cues: SoundCue[] = [];
      const impact = IMPACT[SPELLS[e.spell].element];
      if (impact && !e.shielded) cues.push({ id: impact });
      if (e.effectiveness === 'effective') cues.push({ id: 'hit-effective' });
      else if (e.effectiveness === 'resisted') cues.push({ id: 'hit-resisted' });
      return cues;
    }
    case 'shield-break': return [{ id: 'shield-break' }];
    case 'interrupt': return [{ id: 'interrupt' }];
    case 'projectiles-cancelled': return [{ id: 'cancel' }];
    case 'telegraph': return [{ id: 'telegraph' }];
    case 'hostile-launch': return [{ id: 'hostile-launch' }];
    case 'ward-hit': return [{ id: 'ward-hit' }];
    case 'enemy-defeated': return [{ id: 'defeat' }];
    case 'combo': return e.multiplier >= 2 ? [{ id: 'combo', pitch: 1 + (e.multiplier - 2) * 0.12 }] : [];
    case 'wave-start': return [{ id: 'wave-start' }];
    case 'boss-intro': return [{ id: 'boss-intro' }];
    case 'seal-up': return [{ id: 'seal-up' }];
    case 'seal-break': return [{ id: 'seal-break' }];
    case 'boss-defeated': return [{ id: 'boss-defeated' }];
    case 'game-over': return [{ id: 'game-over' }];
    default: return [];
  }
}
