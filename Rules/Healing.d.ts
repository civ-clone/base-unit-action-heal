import Busy from '@civ-clone/core-unit/Rules/Busy';
/**
 * A unit held in place by the Heal order until it has healed. It never ends by itself: `healRules`' wake rule ends it
 *  at the start of its player's turn, once the game's own healing has run.
 */
export declare class Healing extends Busy {}
export default Healing;
