import Criterion from '@civ-clone/core-rule/Criterion';
import Action from '@civ-clone/core-unit/Action';
import Effect from '@civ-clone/core-rule/Effect';
import Healing from './Rules/Healing';
import Unit from '@civ-clone/core-unit/Unit';
import { instance as busyRegistryInstance } from '@civ-clone/core-unit/BusyRegistry';

/**
 * The `Healing` rule a unit is busy with: it never ends by itself (`healRules` wakes the unit), and does nothing. Built
 *  the same way fresh or restored: it holds nothing of the unit's.
 */
export const healing = (): Healing =>
  new Healing(new Criterion((): boolean => false), new Effect((): void => {}));

/**
 * Holds a damaged unit where it is until it has healed, as Sleep holds a unit: it isn't asked for orders, and it
 *  doesn't move, so the game's own healing applies to it as to any unit left where it is. Doing it uses the rest of
 *  the unit's moves, and doesn't count as a move. The player can wake it as any busy unit.
 */
export class HealUnit extends Action {
  perform(): void {
    const unit: Unit = this.unit();

    unit.setActive(false);
    unit.moves().set(0);
    unit.setBusy(healing());
  }
}

// So that a unit saved while healing can be loaded: `BusyRegistry.rebuild` refuses a `Busy` it has no factory for.
//  Registering a factory changes no game.
busyRegistryInstance.register(Healing, (): Healing => healing());

export default HealUnit;
