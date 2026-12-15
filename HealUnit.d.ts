import Action from '@civ-clone/core-unit/Action';
import Healing from './Rules/Healing';
/**
 * The `Healing` rule a unit is busy with: it never ends by itself (`healRules` wakes the unit), and does nothing. Built
 *  the same way fresh or restored: it holds nothing of the unit's.
 */
export declare const healing: () => Healing;
/**
 * Holds a damaged unit where it is until it has healed, as Sleep holds a unit: it isn't asked for orders, and it
 *  doesn't move, so the game's own healing applies to it as to any unit left where it is. Doing it uses the rest of
 *  the unit's moves, and doesn't count as a move. The player can wake it as any busy unit.
 */
export declare class HealUnit extends Action {
  perform(): void;
}
export default HealUnit;
