"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Healing = void 0;
const Busy_1 = require("@civ-clone/core-unit/Rules/Busy");
/**
 * A unit held in place by the Heal order until it has healed. It never ends by itself: `healRules`' wake rule ends it
 *  at the start of its player's turn, once the game's own healing has run.
 */
class Healing extends Busy_1.default {
}
exports.Healing = Healing;
exports.default = Healing;
//# sourceMappingURL=Healing.js.map