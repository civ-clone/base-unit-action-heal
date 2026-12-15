import { HitPoints, Movement } from '@civ-clone/core-unit/Yields';
import HealUnit, { healing } from '../HealUnit';
import {
  defaultHealingRules,
  enemyBeside,
  healRules,
  isEnemy,
  healingRuleId,
  onFriendlyGround,
  registerHeal,
} from '../heal';
import City from '@civ-clone/core-city/City';
import {
  declareWar,
  makePeace,
} from '@civ-clone/base-diplomacy/lib/declareWar';
import Criterion from '@civ-clone/core-rule/Criterion';
import Fuel from '@civ-clone/base-unit-fuel/lib/Fuel';
import Promotion from '@civ-clone/core-unit-promotion/Promotion';
import { Refuel } from '@civ-clone/base-unit-fuel/lib/Rules';
import { promotionHeal } from '@civ-clone/core-unit-promotion/effects';
import CombatResolver from '@civ-clone/core-unit/Rules/CombatResolver';
import Description from '@civ-clone/core-rule/Description';
import Effect from '@civ-clone/core-rule/Effect';
import { Game } from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Healing from '../Rules/Healing';
import High from '@civ-clone/core-rule/Priorities/High';
import LandMass from '@civ-clone/core-world/LandMass';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Player from '@civ-clone/core-player/Player';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import { TileOwnerRegistry } from '@civ-clone/core-territory/TileOwner';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import World from '@civ-clone/core-world/World';
import { Yield as YieldRule } from '@civ-clone/core-unit/Rules/Yield';
import YieldValue from '@civ-clone/core-yield/Yield';
import { instance as busyRegistryInstance } from '@civ-clone/core-unit/BusyRegistry';
import { ITransport } from '@civ-clone/core-unit-transport/Transport';
import TransportManifest from '@civ-clone/core-unit-transport/TransportManifest';
import { defaultGame } from '@civ-clone/core-game/defaultGame';
import { gameForLoad } from '@civ-clone/core-save-game/gameForLoad';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { registerClasses } from '@civ-clone/core-save-game/registerClasses';
import { save } from '@civ-clone/core-save-game/save';
import { expect } from 'chai';

// A world 3 tiles high and 20 wide (it wraps east to west), one land mass west of `seaFrom` (all of it by default), sea
//  from there. Units have 10 hit points.
const setUp = ({ hitPoints = true, seaFrom = 20 } = {}) => {
  const game = new Game(),
    world = new World(new Generator(3, 20)),
    tiles: Tile[] = [];

  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 20; x++) {
      tiles.push(new Tile(x, y, new Terrain(), world));
    }
  }

  world.register(...tiles);
  game.landMasses.register(
    new LandMass(tiles.filter((tile: Tile): boolean => tile.x() < seaFrom))
  );

  const at = (x: number, y: number = 1): Tile => world.get(x, y),
    player = new Player(game.rules),
    enemy = new Player(game.rules),
    unit = (tile: Tile, damage = 0, owner: Player = player): Unit => {
      const created = new Unit(null, owner, tile, game.rules);

      game.units.register(created);
      created.setDamage(damage);

      return created;
    },
    city = (tile: Tile, owner: Player = player): City => {
      const created = new City(owner, tile, 'City', game.rules);

      game.cities.register(created);

      return created;
    },
    turnStart = (who: Player = player): void => {
      game.rules.process(TurnStart, who);
    },
    // A yield rule for `subject` alone, registered after the setUp's, so its value wins.
    yieldFor = (subject: Unit, Type: typeof YieldValue, value: number): void =>
      game.rules.register(
        new YieldRule(
          new Criterion((unit: Unit): boolean => unit === subject),
          new Effect((unit: Unit, unitYield: YieldValue): void => {
            if (unitYield instanceof Type) {
              unitYield.set(value);
            }
          })
        )
      );

  game.rules.register(
    new YieldRule(
      new Effect((unit: Unit, unitYield: YieldValue): void => {
        if (unitYield instanceof HitPoints) {
          unitYield.set(10);
        }

        if (unitYield instanceof Movement) {
          unitYield.set(1);
        }
      })
    )
  );

  if (hitPoints) {
    // A resolver that's only there to say units have hit points: it's never asked.
    game.rules.register(
      new CombatResolver(new Effect(() => undefined) as never)
    );
  }

  return { at, city, enemy, game, player, turnStart, unit, yieldFor };
};

const idOf = (unit: Unit): string => (unit as unknown as { id(): string }).id();

const healActionOf = (unit: Unit): HealUnit | undefined =>
  unit
    .actions(unit.tile())
    .find((action): action is HealUnit => action instanceof HealUnit);

describe('healRules', (): void => {
  it('should be nothing in a game whose units have no hit points', (): void => {
    const { game } = setUp({ hitPoints: false });

    expect(healRules(game)).to.eql([]);
  });

  it('should bring default healing to a game with none, and wake after it', (): void => {
    const { game } = setUp();

    registerHeal(game);

    const ids = game.rules.get(TurnStart).map((rule) => rule.id());

    expect(ids).to.eql([
      'base-unit-action-heal:player/turn-start/heal-units',
      'base-unit-action-heal:player/turn-start/wake-healed',
    ]);
    expect(healingRuleId(game)).to.equal(
      'base-unit-action-heal:player/turn-start/heal-units'
    );
  });

  it('should leave a game`s own healing alone, and wake straight after it', (): void => {
    const { game } = setUp();

    game.rules.register(
      new TurnStart('own:first', new High(), new Effect(() => undefined)),
      new TurnStart(
        'own:heal-units',
        new High(),
        new Description({ type: 'heals_units' }),
        new Effect(() => undefined)
      ),
      new TurnStart('own:reset-units', new Effect(() => undefined))
    );

    registerHeal(game, { prefix: 'test' });

    expect(game.rules.get(TurnStart).map((rule) => rule.id())).to.eql([
      'own:first',
      'own:heal-units',
      'test:player/turn-start/wake-healed',
      'own:reset-units',
    ]);
    expect(game.rules.get(Moved)).to.eql([]);
  });

  it('should wake after the rule it`s told to', (): void => {
    const { game } = setUp();

    game.rules.register(
      new TurnStart('own:last', new High(), new Effect(() => undefined)),
      new TurnStart('own:heal', new High(), new Effect(() => undefined))
    );
    registerHeal(game, { after: 'own:last' });

    expect(game.rules.get(TurnStart).map((rule) => rule.id())).to.eql([
      'own:last',
      'base-unit-action-heal:player/turn-start/wake-healed',
      'own:heal',
    ]);
  });
});

describe('healRules, in a game whose healing rule doesn`t say it heals', (): void => {
  it('should add no healing of its own once told the game`s rule, and wake straight after it', (): void => {
    const { game } = setUp();

    // As civ2-unit re-describes base-unit-healing's rule (`describedRule`): no `heals_units`.
    game.rules.register(
      new TurnStart(
        'civ2:heal-units',
        new High(),
        new Description({ type: 'heals' }),
        new Effect(() => undefined)
      ),
      new TurnStart('civ2:reset-units', new Effect(() => undefined))
    );

    registerHeal(game, { after: 'civ2:heal-units' });

    expect(game.rules.get(TurnStart).map((rule) => rule.id())).to.eql([
      'civ2:heal-units',
      'base-unit-action-heal:player/turn-start/wake-healed',
      'civ2:reset-units',
    ]);
    expect(game.rules.get(Moved)).to.eql([]);
  });
});

describe('healRules, placing the wake', (): void => {
  it('should refuse an `after` that names no registered TurnStart rule', (): void => {
    const { game } = setUp();

    game.rules.register(new Moved('own:moved', new Effect(() => undefined)));

    expect(() => healRules(game, { after: 'own:missing' })).to.throw(TypeError);
    expect(() => healRules(game, { after: 'own:moved' })).to.throw(TypeError);
  });

  it('should wake late when the game heals by a rule with no id', (): void => {
    const { game } = setUp();

    game.rules.register(
      new TurnStart(
        new High(),
        new Description({ type: 'heals_units' }),
        new Effect(() => undefined)
      ),
      new TurnStart('own:reset-units', new Effect(() => undefined))
    );

    registerHeal(game);

    expect(game.rules.get(TurnStart).map((rule) => rule.id())).to.eql([
      null,
      'own:reset-units',
      'base-unit-action-heal:player/turn-start/wake-healed',
    ]);
  });

  it('should keep a healing unit inactive through a turn start that resets units, until it has healed', (): void => {
    const { at, game, player, turnStart, unit } = setUp(),
      healer = unit(at(10), 2);

    // As base-player's `resetUnits` does a unit that's busy: only its busy rule, if that applies.
    game.rules.register(
      new TurnStart(
        'own:reset-units',
        new Effect((player: Player) =>
          game.units.getByPlayer(player).forEach((unit: Unit) => {
            unit.moves().set(1);

            const busy = unit.busy();

            if (busy === null) {
              unit.setActive(true);

              return;
            }

            if (busy.validate()) {
              busy.process();
            }
          })
        )
      )
    );
    registerHeal(game);
    healer.action(healActionOf(healer)!);

    turnStart(player);

    expect(healer.damage()).to.equal(1);
    expect(healer.active()).to.false;
    expect(healer.busy()).to.be.instanceOf(Healing);

    turnStart(player);

    expect(healer.damage()).to.equal(0);
    expect(healer.active()).to.true;
    expect(healer.busy()).to.null;
  });
});

describe('HealUnit', (): void => {
  it('should be offered on its own tile to a damaged unit not already healing, with or without moves', (): void => {
    const { at, game, unit } = setUp(),
      whole = unit(at(1)),
      damaged = unit(at(3), 4);

    registerHeal(game);

    expect(healActionOf(whole)).to.undefined;

    damaged.moves().set(0);

    const action = healActionOf(damaged)!;

    expect(action).to.be.instanceOf(HealUnit);
    expect(damaged.actions(at(4)).some((action) => action instanceof HealUnit))
      .to.false;

    action.perform();

    expect(damaged.busy()).to.be.instanceOf(Healing);
    expect(healActionOf(damaged)).to.undefined;
  });

  it('should not be offered to cargo aboard a transport', (): void => {
    const { at, game, unit } = setUp(),
      cargo = unit(at(3), 4);

    registerHeal(game);
    expect(healActionOf(cargo)).to.be.instanceOf(HealUnit);

    // Aboard, asleep (stowed) or awake.
    const ship = unit(at(3));

    game.transports.register(
      new TransportManifest(ship as unknown as ITransport, cargo, at(3))
    );

    expect(healActionOf(cargo)).to.undefined;
  });

  it('should not be offered to a unit that needs fuel away from where it refuels', (): void => {
    const { at, game, unit, yieldFor } = setUp(),
      plane = unit(at(3), 4);

    yieldFor(plane, Fuel, 1);
    registerHeal(game);

    expect(healActionOf(plane)).to.undefined;

    game.rules.register(
      new Refuel(
        new Criterion((unit: Unit, tile: Tile): boolean => tile === at(3)),
        new Effect((): boolean => true)
      )
    );

    expect(healActionOf(plane)).to.be.instanceOf(HealUnit);
  });

  it('should not be offered, under the default healing, to a unit too small to heal by it', (): void => {
    const { at, game, unit, yieldFor } = setUp(),
      small = unit(at(3), 4);

    yieldFor(small, HitPoints, 9);
    registerHeal(game);

    expect(healActionOf(small)).to.undefined;
  });

  it("should be offered to a unit with fewer than 10 hit points under the game's own healing", (): void => {
    const { at, game, unit, yieldFor } = setUp(),
      small = unit(at(3), 4);

    yieldFor(small, HitPoints, 9);
    game.rules.register(
      new TurnStart(
        'own:heal-units',
        new Description({ type: 'heals_units' }),
        new Effect(() => undefined)
      )
    );
    registerHeal(game);

    expect(healActionOf(small)).to.be.instanceOf(HealUnit);
  });

  it('should hold the unit: inactive, no moves, busy, and not counted as a move', (): void => {
    const { at, game, unit } = setUp(),
      damaged = unit(at(3), 4),
      moved: Unit[] = [];

    registerHeal(game);
    game.rules.register(
      new Moved(new Effect((unit: Unit) => moved.push(unit)))
    );
    damaged.moves().set(1);
    damaged.setActive(true);

    damaged.action(healActionOf(damaged)!);

    expect(damaged.active()).to.false;
    expect(damaged.moves().value()).to.equal(0);
    expect(damaged.busy()).to.be.instanceOf(Healing);
    expect(moved).to.eql([]);
    // It never ends by itself.
    expect(damaged.busy()!.validate()).to.false;
  });

  it('should be rebuilt on load', (): void => {
    const { at, unit } = setUp();

    expect(busyRegistryInstance.has('Healing')).to.true;
    expect(
      busyRegistryInstance.rebuild('Healing', unit(at(1)))
    ).to.be.instanceOf(Healing);
    expect(healing().validate()).to.false;
  });
});

describe('a healing unit, saved', (): void => {
  it('should load still healing', (): void => {
    const { at, city, game, player, unit } = setUp(),
      healer = unit(at(2), 4);

    game.engine.registerPlugins({ '@civ-clone/base-unit-action-heal': 'test' });
    registerClasses(game);
    game.classes.register(Terrain, Unit, City);
    city(at(2));
    registerHeal(game);
    healer.action(healActionOf(healer)!);

    const file = save(game, { name: 'test', createdAt: 0 }),
      loaded = gameForLoad(game);

    hydrate(file, loaded);

    const [restored] = loaded.units
      .entries()
      // `id` is core-data-object's, which a fresh install can resolve apart from the copy core-unit's types see.
      .filter((candidate: Unit): boolean => idOf(candidate) === idOf(healer));

    expect(restored.busy()).to.be.instanceOf(Healing);
    expect(restored.active()).to.false;
    expect(restored.damage()).to.equal(4);
  });
});

describe('waking', (): void => {
  it('should wake a unit at full health, after the game`s healing, and hold one still damaged', (): void => {
    const { at, city, game, player, turnStart, unit } = setUp(),
      inCity = unit(at(2), 4),
      outside = unit(at(10), 4);

    city(at(2));
    registerHeal(game);

    [inCity, outside].forEach((unit: Unit) => unit.action(healActionOf(unit)!));

    turnStart(player);

    expect(inCity.damage()).to.equal(0);
    expect(inCity.busy()).to.null;
    expect(inCity.active()).to.true;

    expect(outside.damage()).to.equal(3);
    expect(outside.busy()).to.be.instanceOf(Healing);
    expect(outside.active()).to.false;
  });

  it('should wake a unit with an enemy beside it, and only the player`s own units', (): void => {
    const { at, enemy, game, player, turnStart, unit } = setUp(),
      healer = unit(at(10), 9),
      theirs = unit(at(5), 9, enemy);

    registerHeal(game);
    healer.action(healActionOf(healer)!);
    theirs.action(healActionOf(theirs)!);
    unit(at(11), 0, enemy);

    expect(enemyBeside(game, healer)).to.true;

    turnStart(player);

    expect(healer.busy()).to.null;
    expect(healer.active()).to.true;
    expect(theirs.busy()).to.be.instanceOf(Healing);
  });

  it('should not count a player with a treaty in force', (): void => {
    const { at, enemy, game, player, turnStart, unit } = setUp(),
      healer = unit(at(10), 9),
      // All the declarations read and write.
      diplomacy = {
        interactionRegistry: game.interactions,
        ruleRegistry: game.rules,
      } as never;

    unit(at(11), 0, enemy);
    makePeace(diplomacy, player, enemy);
    registerHeal(game);
    healer.action(healActionOf(healer)!);

    expect(isEnemy(game, player, enemy)).to.false;
    expect(isEnemy(game, player, player)).to.false;
    expect(enemyBeside(game, healer)).to.false;

    turnStart(player);

    expect(healer.busy()).to.be.instanceOf(Healing);

    declareWar(diplomacy, enemy, player);

    expect(isEnemy(game, player, enemy)).to.true;
    expect(enemyBeside(game, healer)).to.true;

    turnStart(player);

    expect(healer.busy()).to.null;
    expect(healer.active()).to.true;
  });

  it('should not count a destroyed enemy', (): void => {
    const { at, enemy, game, unit } = setUp(),
      healer = unit(at(10), 9);

    unit(at(11), 0, enemy).setDestroyed();
    registerHeal(game);

    expect(enemyBeside(game, healer)).to.false;
  });
});

describe('defaultHealingRules', (): void => {
  it('should heal 1 a turn outside, 2 in the player`s territory or within 3 of their city, and 4 in it', (): void => {
    const { at, city, game, player, turnStart, unit } = setUp(),
      home = city(at(0)),
      owners = new TileOwnerRegistry(),
      inCity = unit(at(0), 9),
      near = unit(at(3), 9),
      held = unit(at(7), 9),
      away = unit(at(9), 9),
      inBoth = unit(at(2), 9);

    owners.claim(at(7), home);
    owners.claim(at(2), home);
    game.rules.register(...defaultHealingRules(game, { prefix: 'test' }));

    expect(onFriendlyGround(game, held)).to.true;
    expect(onFriendlyGround(game, away)).to.false;

    turnStart(player);

    expect(
      [inCity, near, held, away, inBoth].map((unit) => unit.damage())
    ).to.eql([5, 7, 7, 8, 7]);
    expect(game.rules.getById('test:player/turn-start/heal-units')).to.not.be
      .undefined;
  });

  it('should count a ship at sea within 3 of its own city as on friendly ground', (): void => {
    const { at, city, game, player, turnStart, unit } = setUp({
        seaFrom: 13,
      }),
      near = unit(at(15), 9),
      far = unit(at(16), 9);

    city(at(12));
    game.rules.register(...defaultHealingRules(game));

    expect(onFriendlyGround(game, near)).to.true;
    expect(onFriendlyGround(game, far)).to.false;

    turnStart(player);

    expect([near, far].map((unit) => unit.damage())).to.eql([7, 8]);
  });

  it("should add a promotion's healing, read from the game's own rules", (): void => {
    class Medic extends Promotion {}

    const { at, game, player, turnStart, unit } = setUp(),
      medic = unit(at(9), 9);

    game.unitImprovements.register(new Medic(medic));
    game.rules.register(
      promotionHeal(
        { Promotion: Medic, steps: 1 },
        {
          unitImprovementRegistry: game.unitImprovements,
          unitRegistry: game.units,
        }
      ),
      ...defaultHealingRules(game)
    );

    turnStart(player);

    // A step for resting outside, and one from the promotion.
    expect(medic.damage()).to.equal(7);
  });

  it('should not heal a unit that moved', (): void => {
    const { at, game, player, turnStart, unit } = setUp(),
      mover = unit(at(9), 9);

    game.rules.register(...defaultHealingRules(game));
    game.rules.process(
      Moved,
      mover,
      new (class extends HealUnit {})(at(8), at(9), mover, game.rules)
    );

    turnStart(player);

    expect(mover.damage()).to.equal(9);
  });
});

describe('importing', (): void => {
  it('should register no rule in the shared game', (): void => {
    expect(defaultGame.rules.get(TurnStart)).to.eql([]);
    expect(
      defaultGame.rules
        .entries()
        .some((rule) => rule.id()?.startsWith('base-unit-action-heal'))
    ).to.false;
  });
});
