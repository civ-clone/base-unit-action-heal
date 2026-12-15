import {
  Action as UnitActionRule,
  isCurrentTile,
} from '@civ-clone/core-unit/Rules/Action';
import {
  HEALS_UNITS,
  hasHealing,
  hasHitPoints,
} from '@civ-clone/core-unit-promotion/capabilities';
import {
  healingRules,
  nearestOwnCity,
} from '@civ-clone/base-unit-healing/lib/healingRules';
import After from '@civ-clone/core-rule/Priorities/After';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import HealUnit from './HealUnit';
import Healing from './Rules/Healing';
import Low from '@civ-clone/core-rule/Priorities/Low';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Tile from '@civ-clone/core-world/Tile';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import { holderOf } from '@civ-clone/core-territory/TileOwner';

/** What the Heal order reads of a game. */
export type HealGame = Pick<
  Game,
  | 'availableCityBuildItems'
  | 'cities'
  | 'landMasses'
  | 'rules'
  | 'transports'
  | 'unitImprovements'
  | 'units'
>;

/** How far from one of its player's cities a unit heals faster by default (as Civilization II's land units do). */
export const DEFAULT_NEAR_CITY_DISTANCE = 3;

/** The steps a unit heals a turn by default: outside its player's territory and away from its cities. */
export const DEFAULT_REST_STEPS = 1;

/** The steps it heals in its player's territory, or within `DEFAULT_NEAR_CITY_DISTANCE` of one of their cities. */
export const DEFAULT_FRIENDLY_STEPS = 2;

/** What the steps are multiplied by in one of its player's cities: 4 there. */
export const DEFAULT_IN_CITY_MULTIPLIER = 2;

/** A step heals a tenth of a unit's hit points. */
export const DEFAULT_STEPS_PER_MAXIMUM = 10;

/** Whether `unit` is on its player's own ground: in their territory, or within `distance` of one of their cities. */
export const onFriendlyGround = (
  game: HealGame,
  unit: Unit,
  distance: number = DEFAULT_NEAR_CITY_DISTANCE
): boolean => {
  if (holderOf(unit.tile()) === unit.player()) {
    return true;
  }

  const nearest = nearestOwnCity(game.cities, game.landMasses, unit);

  return nearest !== null && nearest[1] <= distance;
};

/**
 * Healing for a game whose units have hit points and that heals none of its own, as base-unit-healing's
 *  `healingRules`: at the start of its player's turn, a unit that didn't move in its last one heals a step (a tenth of
 *  its hit points) outside its player's territory, 2 in it or within 3 of one of their cities, and 4 in one of their
 *  cities. Slow outside friendly cities. Its turn-start rule is `<prefix>:player/turn-start/heal-units`, and it says
 *  it heals units (`heals_units`).
 */
export const defaultHealingRules = (
  game: HealGame,
  { prefix = 'base-unit-action-heal' }: { prefix?: string } = {}
): (Moved | TurnStart)[] =>
  healingRules(
    {
      cityRegistry: game.cities,
      landMassRegistry: game.landMasses,
      unitImprovementRegistry: game.unitImprovements,
      unitRegistry: game.units,
    },
    {
      prefix,
      stepsPerMaximum: DEFAULT_STEPS_PER_MAXIMUM,
      restSteps: (unit: Unit): number =>
        onFriendlyGround(game, unit)
          ? DEFAULT_FRIENDLY_STEPS
          : DEFAULT_REST_STEPS,
      inCityMultiplier: DEFAULT_IN_CITY_MULTIPLIER,
    }
  );

/** Whether `rule` says it heals units (a `Description` of type `heals_units`), as a game's healing rule does. */
const healsUnits = (rule: Rule): boolean =>
  (
    (rule as { descriptions?: () => { type: string }[] }).descriptions?.() ?? []
  ).some(({ type }): boolean => type === HEALS_UNITS);

/** The id of `game`'s turn-start rule that heals units, if it has one with an id. */
export const healingRuleId = (game: Pick<HealGame, 'rules'>): string | null =>
  game.rules
    .get(TurnStart)
    .find(
      (rule: Rule): boolean =>
        rule.enabled() && rule.id() !== null && healsUnits(rule)
    )
    ?.id() ?? null;

/** Whether an enemy unit (one of another player's) is on a tile next to `unit`. */
export const enemyBeside = (game: HealGame, unit: Unit): boolean =>
  unit
    .tile()
    .getNeighbours()
    .some((tile: Tile): boolean =>
      game.units
        .getByTile(tile)
        .some(
          (other: Unit): boolean =>
            !other.destroyed() && other.player() !== unit.player()
        )
    );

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
 *   or without moves left; and a `TurnStart` rule, placed `After` the game's own healing rule, that wakes each of the
 *   player's healing units that has no damage left, or has an enemy beside it, as Sleep is woken;
 * - and, in a game that heals none of its own (and names no healing rule as `after`), `defaultHealingRules` too.
 *
 * Heal takes over nothing of a game's own healing: it only holds the unit while that works. Register these after the
 *  game's own rules.
 */
export const healRules = (
  game: HealGame,
  { prefix = 'base-unit-action-heal', after }: HealRuleOptions = {}
): (Moved | TurnStart | UnitActionRule)[] => {
  if (!hasHitPoints(game)) {
    return [];
  }

  // A rule named that isn't there would take the defaults away and leave nothing healing.
  if (
    after !== undefined &&
    !(game.rules.getById(after) instanceof TurnStart)
  ) {
    throw new TypeError(
      `base-unit-action-heal: 'after' names '${after}', which is no registered TurnStart rule: register the game's own rules first.`
    );
  }

  const defaults =
      after !== undefined || hasHealing(game)
        ? []
        : defaultHealingRules(game, { prefix }),
    placedAfter =
      after ??
      healingRuleId(game) ??
      defaults
        .find(
          (rule): boolean => rule instanceof TurnStart && rule.id() !== null
        )
        ?.id() ??
      null;

  return [
    ...defaults,
    new UnitActionRule(
      `${prefix}:unit/action/heal`,
      isCurrentTile,
      new Criterion((unit: Unit): boolean => unit.damage() > 0),
      new Criterion((unit: Unit): boolean => !(unit.busy() instanceof Healing)),
      // Not cargo aboard a transport, asleep or awake: it moves with the transport, so it would never heal.
      new Criterion((unit: Unit): boolean => !game.transports.hasUnit(unit)),
      new Effect(
        (unit: Unit, to: Tile, from: Tile): HealUnit =>
          new HealUnit(from, to, unit, game.rules)
      )
    ),
    new TurnStart(
      `${prefix}:player/turn-start/wake-healed`,
      // Without a healing rule to follow, after the rules at the usual priorities.
      placedAfter === null ? new Low() : new After(placedAfter, new Low()),
      new Effect((player: Player): void =>
        game.units.getByPlayer(player).forEach((unit: Unit): void => {
          if (
            unit.destroyed() ||
            !(unit.busy() instanceof Healing) ||
            (unit.damage() > 0 && !enemyBeside(game, unit))
          ) {
            return;
          }

          unit.setBusy(null);
          unit.setActive(true);
          unit.setWaiting(false);
        })
      )
    ),
  ];
};

/** Registers `healRules` in `game`. Importing this package registers no rule. */
export const registerHeal = (
  game: HealGame,
  options: HealRuleOptions = {}
): void => game.rules.register(...healRules(game, options));
