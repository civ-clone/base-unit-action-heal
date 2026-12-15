# base-unit-action-heal

The `HealUnit` order for civ-clone: a damaged unit is held in place until it has healed, in a game whose units have hit
points, with default healing for a game that has none of its own.

Importing this package registers no rule. It registers the `Healing` busy state's factory with core-unit's
`BusyRegistry`, so a unit saved while healing can be loaded; that changes no game.

## The order

`registerHeal(game, { prefix, after })` registers `healRules(game)`, worked out once from what the game has when it's
called (core-unit-promotion's `hasHitPoints` and `hasHealing`), so call it after the game's own rules:

- **no hit points** (Civilization I): nothing.
- **hit points:**
  - `HealUnit` is offered on the unit's own tile to a damaged unit that isn't already healing or aboard a
    transport, with or without moves left. It isn't offered to a unit with a range (base-unit-fuel's `Fuel` yield) away
    from where it refuels (`refuels`), which would run out of fuel while it waited, nor, under the default healing, to a
    unit with fewer than 10 hit points, which it would never heal. Doing it makes the unit inactive with no moves left and busy `Healing`, as Sleep does. It isn't a move, so
    the game's own healing applies to it as to any unit left where it is.
  - A `TurnStart` rule, placed `After` the game's own healing rule (the turn-start rule that says it heals units,
    `heals_units`, such as Civilization II's `civ2-unit:player/turn-start/heal-units`, or `after`), wakes each of the
    player's healing units once it has no damage left, or as soon as an enemy is beside it: a unit of another player
    with no ceasefire, peace or alliance in force with theirs (base-diplomacy's `treatyLevel`; `isEnemy`), which in a
    game without diplomacy is any other player. The player can wake one
    too, as any busy unit.
- **hit points and no healing of its own** (no rule says it heals units, and `after` names none): `defaultHealingRules`
  too, base-unit-healing's `healingRules` with a unit
  that didn't move healing a tenth of its hit points a turn outside its player's territory, 2 tenths in it or within 3
  tiles of one of their cities (on the same land mass, or any of them for a ship at sea), and 4 tenths in one of their
  cities. A promotion's healing (core-unit-promotion's `PromotionHealing`, a Medic's) is read from the game's own rules
  (`game.rules`).

`after` must name a registered `TurnStart` rule (it's refused otherwise). With no healing rule that has an id, the wake
comes late, after the rules at the usual priorities.

A game whose healing rule doesn't say it heals units passes that rule's id as `after`, or it is given default healing as
well as its own. Civilization II's (`civ2-unit:player/turn-start/heal-units`) is one: civ2-unit 0.1.23 re-describes it
without `heals_units`.

Default healing heals a tenth of a unit's hit points, rounded down, so a unit with fewer than 10 heals none, and isn't
offered Heal: a game with such units brings its own.

Heal takes over nothing of a game's own healing (its rates, Barracks, Fortress and the rest stay the game's): it only
holds the unit while that works.
