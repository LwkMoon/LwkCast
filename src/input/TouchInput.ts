import { PointerInput, type PointerTarget } from './PointerInput';

/** Touch: drag a finger. The drawing surface must set `touch-action: none` so the browser never scrolls instead. */
export class TouchInput extends PointerInput {
  constructor(target: PointerTarget) { super('touch', target, (t) => t === 'touch' || t === 'pen'); }
}
