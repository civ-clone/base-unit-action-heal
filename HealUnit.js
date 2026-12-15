"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealUnit = exports.healing = void 0;
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Action_1 = require("@civ-clone/core-unit/Action");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Healing_1 = require("./Rules/Healing");
const BusyRegistry_1 = require("@civ-clone/core-unit/BusyRegistry");
/**
 * The `Healing` rule a unit is busy with: it never ends by itself (`healRules` wakes the unit), and does nothing. Built
 *  the same way fresh or restored: it holds nothing of the unit's.
 */
const healing = () => new Healing_1.default(new Criterion_1.default(() => false), new Effect_1.default(() => { }));
exports.healing = healing;
/**
 * Holds a damaged unit where it is until it has healed, as Sleep holds a unit: it isn't asked for orders, and it
 *  doesn't move, so the game's own healing applies to it as to any unit left where it is. Doing it uses the rest of
 *  the unit's moves, and doesn't count as a move. The player can wake it as any busy unit.
 */
class HealUnit extends Action_1.default {
    perform() {
        const unit = this.unit();
        unit.setActive(false);
        unit.moves().set(0);
        unit.setBusy((0, exports.healing)());
    }
}
exports.HealUnit = HealUnit;
// So that a unit saved while healing can be loaded: `BusyRegistry.rebuild` refuses a `Busy` it has no factory for.
//  Registering a factory changes no game.
BusyRegistry_1.instance.register(Healing_1.default, () => (0, exports.healing)());
exports.default = HealUnit;
//# sourceMappingURL=HealUnit.js.map