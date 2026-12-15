"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerHeal = exports.healRules = exports.enemyBeside = exports.isEnemy = exports.healingRuleId = exports.defaultHealingRules = exports.onFriendlyGround = exports.DEFAULT_STEPS_PER_MAXIMUM = exports.DEFAULT_IN_CITY_MULTIPLIER = exports.DEFAULT_FRIENDLY_STEPS = exports.DEFAULT_REST_STEPS = exports.DEFAULT_NEAR_CITY_DISTANCE = void 0;
const Action_1 = require("@civ-clone/core-unit/Rules/Action");
const capabilities_1 = require("@civ-clone/core-unit-promotion/capabilities");
const treatyLevel_1 = require("@civ-clone/base-diplomacy/lib/treatyLevel");
const fuelRules_1 = require("@civ-clone/base-unit-fuel/lib/fuelRules");
const healingRules_1 = require("@civ-clone/base-unit-healing/lib/healingRules");
const After_1 = require("@civ-clone/core-rule/Priorities/After");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const HealUnit_1 = require("./HealUnit");
const Healing_1 = require("./Rules/Healing");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
const TurnStart_1 = require("@civ-clone/core-player/Rules/TurnStart");
const TileOwner_1 = require("@civ-clone/core-territory/TileOwner");
/** How far from one of its player's cities a unit heals faster by default (as Civilization II's land units do). */
exports.DEFAULT_NEAR_CITY_DISTANCE = 3;
/** The steps a unit heals a turn by default: outside its player's territory and away from its cities. */
exports.DEFAULT_REST_STEPS = 1;
/** The steps it heals in its player's territory, or within `DEFAULT_NEAR_CITY_DISTANCE` of one of their cities. */
exports.DEFAULT_FRIENDLY_STEPS = 2;
/** What the steps are multiplied by in one of its player's cities: 4 there. */
exports.DEFAULT_IN_CITY_MULTIPLIER = 2;
/** A step heals a tenth of a unit's hit points. */
exports.DEFAULT_STEPS_PER_MAXIMUM = 10;
/**
 * Whether `unit` is on its player's own ground: in their territory, or within `distance` of one of their cities. On
 *  land that is a city on the same land mass; at sea (a tile with no land mass), any of their cities, so a ship beside
 *  its own city counts.
 */
const onFriendlyGround = (game, unit, distance = exports.DEFAULT_NEAR_CITY_DISTANCE) => {
    const tile = unit.tile();
    if ((0, TileOwner_1.holderOf)(tile) === unit.player()) {
        return true;
    }
    if (game.landMasses.getByTile(tile) === null) {
        return game.cities
            .getByPlayer(unit.player())
            .some((city) => tile.distanceFrom(city.tile()) <= distance);
    }
    const nearest = (0, healingRules_1.nearestOwnCity)(game.cities, game.landMasses, unit);
    return nearest !== null && nearest[1] <= distance;
};
exports.onFriendlyGround = onFriendlyGround;
/**
 * Healing for a game whose units have hit points and that heals none of its own, as base-unit-healing's
 *  `healingRules`: at the start of its player's turn, a unit that didn't move in its last one heals a step (a tenth of
 *  its hit points) outside its player's territory, 2 in it or within 3 of one of their cities, and 4 in one of their
 *  cities. Slow outside friendly cities. Its turn-start rule is `<prefix>:player/turn-start/heal-units`, and it says
 *  it heals units (`heals_units`).
 */
const defaultHealingRules = (game, { prefix = 'base-unit-action-heal' } = {}) => (0, healingRules_1.healingRules)({
    cityRegistry: game.cities,
    landMassRegistry: game.landMasses,
    // So a promotion's healing (core-unit-promotion's `PromotionHealing`) is read from the game's own rules.
    ruleRegistry: game.rules,
    unitImprovementRegistry: game.unitImprovements,
    unitRegistry: game.units,
}, {
    prefix,
    stepsPerMaximum: exports.DEFAULT_STEPS_PER_MAXIMUM,
    restSteps: (unit) => (0, exports.onFriendlyGround)(game, unit)
        ? exports.DEFAULT_FRIENDLY_STEPS
        : exports.DEFAULT_REST_STEPS,
    inCityMultiplier: exports.DEFAULT_IN_CITY_MULTIPLIER,
});
exports.defaultHealingRules = defaultHealingRules;
/** Whether `rule` says it heals units (a `Description` of type `heals_units`), as a game's healing rule does. */
const healsUnits = (rule) => {
    var _a, _b, _c;
    return ((_c = (_b = (_a = rule).descriptions) === null || _b === void 0 ? void 0 : _b.call(_a)) !== null && _c !== void 0 ? _c : []).some(({ type }) => type === capabilities_1.HEALS_UNITS);
};
/** The id of `game`'s turn-start rule that heals units, if it has one with an id. */
const healingRuleId = (game) => {
    var _a, _b;
    return (_b = (_a = game.rules
        .get(TurnStart_1.default)
        .find((rule) => rule.enabled() && rule.id() !== null && healsUnits(rule))) === null || _a === void 0 ? void 0 : _a.id()) !== null && _b !== void 0 ? _b : null;
};
exports.healingRuleId = healingRuleId;
/**
 * Whether `other` is `player`'s enemy: another player with no treaty in force with them (a ceasefire, peace or
 *  alliance, as base-diplomacy's `treatyLevel` reads them). In a game without diplomacy, any other player.
 */
const isEnemy = (game, player, other) => other !== player &&
    (0, treatyLevel_1.treatyLevel)({ interactionRegistry: game.interactions }, player, other) <
        treatyLevel_1.TreatyLevel.Ceasefire;
exports.isEnemy = isEnemy;
/** Whether an enemy unit (see `isEnemy`) is on a tile next to `unit`. */
const enemyBeside = (game, unit) => unit
    .tile()
    .getNeighbours()
    .some((tile) => game.units
    .getByTile(tile)
    .some((other) => !other.destroyed() && (0, exports.isEnemy)(game, unit.player(), other.player())));
exports.enemyBeside = enemyBeside;
/**
 * The Heal order, in `game`, decided from what the game has once its rules are registered (core-unit-promotion's
 *  `hasHitPoints` and `hasHealing`, asked here, once):
 *
 * - in a game whose units have no hit points, nothing;
 * - otherwise, an action rule offering `HealUnit` on the unit's own tile to a damaged unit not already healing, with
 *   or without moves left. Not to cargo, nor to a unit that needs fuel (base-unit-fuel's `Fuel`) away from where it
 *   refuels, which would run out while it waited, nor, under the default healing, to a unit too small to heal by it;
 * - and a `TurnStart` rule, placed `After` the game's own healing rule, that wakes each of the player's healing units
 *   that has no damage left, or has an enemy (`isEnemy`) beside it, as Sleep is woken;
 * - and, in a game that heals none of its own (and names no healing rule as `after`), `defaultHealingRules` too.
 *
 * Heal takes over nothing of a game's own healing: it only holds the unit while that works. Register these after the
 *  game's own rules.
 */
const healRules = (game, { prefix = 'base-unit-action-heal', after } = {}) => {
    var _a, _b, _c;
    if (!(0, capabilities_1.hasHitPoints)(game)) {
        return [];
    }
    // A rule named that isn't there would take the defaults away and leave nothing healing.
    if (after !== undefined &&
        !(game.rules.getById(after) instanceof TurnStart_1.default)) {
        throw new TypeError(`base-unit-action-heal: 'after' names '${after}', which is no registered TurnStart rule: register the game's own rules first.`);
    }
    const defaults = after !== undefined || (0, capabilities_1.hasHealing)(game)
        ? []
        : (0, exports.defaultHealingRules)(game, { prefix }), placedAfter = (_c = (_a = after !== null && after !== void 0 ? after : (0, exports.healingRuleId)(game)) !== null && _a !== void 0 ? _a : (_b = defaults
        .find((rule) => rule instanceof TurnStart_1.default && rule.id() !== null)) === null || _b === void 0 ? void 0 : _b.id()) !== null && _c !== void 0 ? _c : null;
    return [
        ...defaults,
        new Action_1.Action(`${prefix}:unit/action/heal`, Action_1.isCurrentTile, new Criterion_1.default((unit) => unit.damage() > 0), new Criterion_1.default((unit) => !(unit.busy() instanceof Healing_1.default)), 
        // Not cargo aboard a transport, asleep or awake: it moves with the transport, so it would never heal.
        new Criterion_1.default((unit) => !game.transports.hasUnit(unit)), 
        // Not a unit that would run out of fuel while it waited: one with a range, away from where it refuels.
        new Criterion_1.default((unit) => (0, fuelRules_1.fuelRange)(unit) <= 0 || (0, fuelRules_1.refuels)(game.rules, unit)), 
        // Not a unit the default healing can't heal: a step is a tenth of its hit points, truncated, so one with fewer
        //  than 10 would heal none and be held for ever.
        new Criterion_1.default((unit) => defaults.length === 0 ||
            Math.trunc(unit.hitPoints()[1] / exports.DEFAULT_STEPS_PER_MAXIMUM) > 0), new Effect_1.default((unit, to, from) => new HealUnit_1.default(from, to, unit, game.rules))),
        new TurnStart_1.default(`${prefix}:player/turn-start/wake-healed`, 
        // Without a healing rule to follow, after the rules at the usual priorities.
        placedAfter === null ? new Low_1.default() : new After_1.default(placedAfter, new Low_1.default()), new Effect_1.default((player) => game.units.getByPlayer(player).forEach((unit) => {
            if (unit.destroyed() ||
                !(unit.busy() instanceof Healing_1.default) ||
                (unit.damage() > 0 && !(0, exports.enemyBeside)(game, unit))) {
                return;
            }
            unit.setBusy(null);
            unit.setActive(true);
            unit.setWaiting(false);
        }))),
    ];
};
exports.healRules = healRules;
/** Registers `healRules` in `game`. Importing this package registers no rule. */
const registerHeal = (game, options = {}) => game.rules.register(...(0, exports.healRules)(game, options));
exports.registerHeal = registerHeal;
//# sourceMappingURL=heal.js.map