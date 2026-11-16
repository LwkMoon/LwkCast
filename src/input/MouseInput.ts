import { PointerInput, type PointerTarget } from './PointerInput';

/** Mouse (and pen): hold the primary button and drag. */
export class MouseInput extends PointerInput {
  constructor(target: PointerTarget) { super('mouse', target, (t) => t === 'mouse' || t === 'pen'); }
}
