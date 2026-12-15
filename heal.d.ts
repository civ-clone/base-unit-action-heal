import { Action as UnitActionRule } from '@civ-clone/core-unit/Rules/Action';
import Game from '@civ-clone/core-game/Game';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Player from '@civ-clone/core-player/Player';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
/** What the Heal order reads of a game. */
export type HealGame = Pick<
  Game,
  | 'availableCityBuildItems'
  | 'cities'
  | 'interactions'
  | 'landMasses'
  | 'rules'
  | 'transports'
  | 'unitImprovements'
  | 'units'
>;
/** How far from one of its player's cities a unit heals faster by default (as Civilization II's land units do). */
export declare const DEFAULT_NEAR_CITY_DISTANCE = 3;
/** The steps a unit heals a turn by default: outside its player's territory and away from its cities. */
export declare const DEFAULT_REST_STEPS = 1;
/** The steps it heals in its player's territory, or within `DEFAULT_NEAR_CITY_DISTANCE` of one of their cities. */
export declare const DEFAULT_FRIENDLY_STEPS = 2;
/** What the steps are multiplied by in one of its player's cities: 4 there. */
export declare const DEFAULT_IN_CITY_MULTIPLIER = 2;
/** A step heals a tenth of a unit's hit points. */
export declare const DEFAULT_STEPS_PER_MAXIMUM = 10;
/**
 * Whether `unit` is on its player's own ground: in their territory, or within `distance` of one of their cities. On
 *  land that is a city on the same land mass; at sea (a tile with no land mass), any of their cities, so a ship beside
 *  its own city counts.
 */
export declare const onFriendlyGround: (
  game: HealGame,
  unit: Unit,
  distance?: number
) => boolean;
/**
 * Healing for a game whose units have hit points and that heals none of its own, as base-unit-healing's
 *  `healingRules`: at the start of its player's turn, a unit that didn't move in its last one heals a step (a tenth of
 *  its hit points) outside its player's territory, 2 in it or within 3 of one of their cities, and 4 in one of their
 *  cities. Slow outside friendly cities. Its turn-start rule is `<prefix>:player/turn-start/heal-units`, and it says
 *  it heals units (`heals_units`).
 */
export declare const defaultHealingRules: (
  game: HealGame,
  {
    prefix,
  }?: {
    prefix?: string | undefined;
  }
) => (Moved | TurnStart)[];
/** The id of `game`'s turn-start rule that heals units, if it has one with an id. */
export declare const healingRuleId: (
  game: Pick<HealGame, 'rules'>
) => string | null;
/**
 * Whether `other` is `player`'s enemy: another player with no treaty in force with them (a ceasefire, peace or
 *  alliance, as base-diplomacy's `treatyLevel` reads them). In a game without diplomacy, any other player.
 */
export declare const isEnemy: (
  game: Pick<HealGame, 'interactions'>,
  player: Player,
  other: Player
) => boolean;
/** Whether an enemy unit (see `isEnemy`) is on a tile next to `unit`. */
export declare const enemyBeside: (game: HealGame, unit: Unit) => boolean;
/** Options for `healRules`. */
export interface HealRuleOptions {
  /** The rules' ids are `<prefix>:<what>`: `base-unit-action-heal` by default. */
  prefix?: string;
  /**
   * The id of the game's own rule that heals units at turn start, for the wake rule to come after. Naming one says the
   *  game heals units, so no default healing is added. Without it: the turn-start rule that says it heals units
   *  (`heals_units`), or the default healing's when the game has none.
   *
   * A game whose healing rule doesn't say so (Civilization II's `civ2-unit:player/turn-start/heal-units`, which
   *  civ2-unit 0.1.23 re-describes without `heals_units`) passes its id here, or it would be given default healing as
   *  well as its own.
   */
  after?: string;
}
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
export declare const healRules: (
  game: HealGame,
  { prefix, after }?: HealRuleOptions
) => (Moved | TurnStart | UnitActionRule)[];
/** Registers `healRules` in `game`. Importing this package registers no rule. */
export declare const registerHeal: (
  game: HealGame,
  options?: HealRuleOptions
) => void;
