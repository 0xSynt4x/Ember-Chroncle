import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {inflictPlayerAilment} from '../src/combat/player-ailments.mjs';
import {mapModValue} from '../src/game/map-risk.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {setDeploymentTarget} from '../src/combat/deployment-runtime.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const freezeShields = ['Springleaf', 'The Oak'];
const elementalDurationItems = ["Death's Door", 'The Hateful Accuser', 'The Queller of Minds', 'The Selfish Shepherd'];

function equipUnique(game, name, roll = 0, target) {
  const def = POB_UNIQUES.find(item => item.english === name);
  assert.ok(def, name);
  const slot = def.slot === 'ring' ? 'ring1' : def.slot;
  const item = generateItem(game, 100, 'unique', slot, def.weaponType, def.id);
  applyPobUnique(item, def.id, () => roll);
  game.inventory.push(item);
  const result = perform(game, 'equip', {id:item.id, ...(target && {slot:target})});
  assert.ok(result.ok, result.message);
  return item;
}

function equippedGame() {
  const game = createGame('witch', 881);
  game.level = 100;
  equipUnique(game, 'Astramentis', 1);
  const belt = generateItem(game, 100, 'normal', 'belt');
  applyBase(belt, ITEM_BASES.find(base => base.english === 'Heavy Belt'), () => .999999);
  game.inventory.push(belt);
  const result = perform(game, 'equip', {id:belt.id});
  assert.ok(result.ok, result.message);
  game.autoFlask = false;
  return game;
}

function enterEmpoweredMap(game, layout) {
  game.zoneId = game.highestZone = 11;
  game.bosses[game.bosses.length-1] = 1;
  const map = generateMap(game, 6, 'magic', layout);
  map.mods = [{id:'empowered', value:mapModValue({id:'empowered'}, 6, 0)}];
  game.maps.push(map);
  const result = perform(game, 'map-start', {id:map.id});
  assert.ok(result.ok, result.message);
}

function inflictGuaranteedAilment(game) {
  const stats = getStats(game);
  inflictPlayerAilment(game, {...stats, enemyAilmentChance:1}, 100, false, () => 0);
  return stats;
}

function shockOnce(game) {
  for (const group of equippedGemGroups(game)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      const removed = perform(game, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
      assert.ok(removed.ok, removed.message);
    }
  }
  const body = generateItem(game, 1, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  game.equipment.body = body;
  const instance = createGemInstance(game, 'lightning');
  const placed = perform(game, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
  game.running = true;
  game.enemy = {name:'闪电异常持续时间测试目标', hp:1e8, maxHp:1e8, damage:0, interval:1e6, isBoss:false, actions:0,
    ailments:[], chill:0, chillTime:0, shock:0, shockTime:0, stun:0};
  game.enemy.startedAt = game.elapsed;
  setDeploymentTarget(game.deployments, game.enemy.startedAt);
  gemRuntimeFor(game, instance.id).actionTimer = getStats(game).interval;
  game.seed = 1;
  advanceGame(game, .25);
  assert.ok(game.enemy.directDamage > 0, 'spell must hit');
  assert.ok(game.enemy.shock > 0, 'spell must shock');
  return game.enemy;
}

test('current PoB unique duration lines use separate inflicted and received ailment stats', () => {
  for (const name of freezeShields) {
    const game = equippedGame();
    const item = equipUnique(game, name);
    assert.ok(pobUniqueLines(item).find(line => line.original === '80% reduced Freeze Duration on you')?.mapped, name);
    near(getStats(game).freezeDurationTakenPct, -.8);
  }
  for (const name of elementalDurationItems) {
    const game = equippedGame();
    const item = equipUnique(game, name);
    assert.ok(pobUniqueLines(item).find(line => line.original === '50% increased Elemental Ailment Duration on you')?.mapped, name);
    near(getStats(game).elementalAilmentDurationTakenPct, .5);
    assert.equal(getStats(game).elementalAilmentDurationPct, 0, name);
  }
});

test('Springleaf and The Oak shorten incoming freeze while retaining the full chill duration', () => {
  for (const name of freezeShields) {
    const game = equippedGame();
    equipUnique(game, name);
    enterEmpoweredMap(game, 1);
    inflictGuaranteedAilment(game);
    near(game.playerAilments.freeze, .2);
    near(game.playerAilments.chill, 2);
    const saved = deserializeGame(serializeGame(game));
    saved.running = true;
    advanceGame(saved, .25);
    assert.equal(saved.playerAilments.freeze, 0, name);
    near(saved.playerAilments.chill, 1.75);
  }
});

test('Death’s Door and Nameless Rings lengthen each incoming elemental ailment in empowered combat', () => {
  for (const name of elementalDurationItems) {
    for (const layout of [0, 1, 2]) {
      const game = equippedGame();
      equipUnique(game, name);
      enterEmpoweredMap(game, layout);
      inflictGuaranteedAilment(game);
      if (layout === 0) {
        near(game.playerAilments.ignite, 6);
        near(game.playerAilments.rate, 22.5);
      } else if (layout === 1) {
        near(game.playerAilments.freeze, 1.5);
        near(game.playerAilments.chill, 3);
      } else near(game.playerAilments.shock, 3);
      const saved = deserializeGame(serializeGame(game));
      assert.deepEqual(saved.playerAilments, game.playerAilments, name);
    }
  }
});

test('received elemental duration increases and freeze reductions add without changing other ailment durations', () => {
  const game = equippedGame();
  equipUnique(game, 'Springleaf');
  equipUnique(game, "Death's Door");
  enterEmpoweredMap(game, 1);
  const stats = inflictGuaranteedAilment(game);
  near(game.playerAilments.freeze, .7);
  near(game.playerAilments.chill, 3);
  assert.equal(stats.igniteDurationPct, 0);
  assert.equal(stats.coldAilmentDurationPct, 0);
  assert.equal(stats.lightningAilmentDurationPct, 0);
});

test('two Nameless Rings stack their received elemental duration increases', () => {
  const game = equippedGame();
  equipUnique(game, 'The Hateful Accuser');
  equipUnique(game, 'The Selfish Shepherd', 0, 'ring2');
  enterEmpoweredMap(game, 0);
  near(inflictGuaranteedAilment(game).elementalAilmentDurationTakenPct, 1);
  near(game.playerAilments.ignite, 8);
});

test('Agnerod East doubles the actual shock duration without changing cold or ignite durations', () => {
  const game = equippedGame();
  const staff = equipUnique(game, 'Agnerod East');
  assert.ok(pobUniqueLines(staff).find(line => line.original === '100% increased Duration of Lightning Ailments')?.mapped);
  const stats = getStats(game);
  assert.equal(stats.lightningAilmentDurationPct, 1);
  assert.equal(stats.coldAilmentDurationPct, 0);
  assert.equal(stats.igniteDurationPct, 0);
  near(shockOnce(game).shockTime, 4);
});

test('Stormcharger preserves its current PoB duration range in actual shock applications', () => {
  for (const [roll, increase] of [[0, .01], [1, 1]]) {
    const game = equippedGame();
    const boots = equipUnique(game, 'Stormcharger', roll);
    assert.ok(pobUniqueLines(boots).find(line => line.original === '(1-100)% increased Duration of Lightning Ailments')?.mapped);
    near(getStats(game).lightningAilmentDurationPct, increase);
    near(shockOnce(game).shockTime, 2 * (1 + increase));
  }
});

test('Agnerod East, Stormcharger and Polaric Devastation preserve shock beyond six seconds through saves', () => {
  const game = equippedGame();
  equipUnique(game, 'Agnerod East');
  equipUnique(game, 'Stormcharger', 1);
  equipUnique(game, 'Polaric Devastation', 1);
  near(shockOnce(game).shockTime, 6.4);
  game.enemy.interval = 10;
  const resumed = deserializeGame(serializeGame(game));
  near(resumed.enemy.shockTime, 6.4);
  resumed.stunTimer = 1;
  advanceGame(resumed, .25);
  near(resumed.enemy.shockTime, 6.15);
});
