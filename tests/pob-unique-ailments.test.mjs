import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

function installActiveSkill(game, skillId) {
  for (const group of equippedGemGroups(game)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      const removed = perform(game, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
      assert.ok(removed.ok, removed.message);
    }
  }
  const body = generateItem(game, 100, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  game.equipment.body = body;
  const instance = createGemInstance(game, skillId);
  const placed = perform(game, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
  return instance;
}

function rashkaldorAttack(elements = []) {
  const game = createGame('warrior', 871);
  game.level = 100;
  equipGemAttributes(game);
  const active = installActiveSkill(game, 'cleave');

  const def = POB_UNIQUES.find(item => item.english === "Rashkaldor's Patience");
  const amulet = generateItem(game, 100, 'unique', 'amulet', undefined, def.id);
  game.equipment.amulet = amulet;
  game.equipment.amulet = applyPobUnique(amulet, def.id, () => 0);
  if (elements.length) {
    const ring = generateItem(game, 100, 'normal', 'ring2');
    applyBase(ring, ITEM_BASES.find(base => base.english === 'Iron Ring'));
    ring.rarity = 'rare';
    ring.prefixes = elements.map(element => {
      const mod = makePobMod(ring, `Added${element}Damage1`, () => 1);
      assert.ok(mod, element);
      return mod;
    });
    game.equipment.ring2 = ring;
  }
  game.autoFlask = false;
  game.running = true;
  game.enemy = {name:'传奇异常状态测试目标', hp:1e8, maxHp:1e8, damage:0, interval:1e6, isBoss:false, actions:0,
    ailments:[], chill:0, chillTime:0, shock:0, shockTime:0, stun:0};
  gemRuntimeFor(game, active.id).actionTimer = getStats(game).interval;
  game.seed = 1;
  return game;
}

function hitOnce(game) {
  for (let seed = 1; seed <= 32; seed++) {
    const attempt = structuredClone(game);
    attempt.seed = seed;
    const active = equippedGemGroups(attempt).flatMap(group => group.active).find(member => member.instance);
    assert.ok(active, 'expected an equipped active gem instance');
    gemRuntimeFor(attempt, active.instance.id).actionTimer = getStats(attempt).interval;
    advanceGame(attempt, .25);
    if (attempt.enemy.directDamage > 0) return attempt.enemy;
  }
  assert.fail('normal attack must hit');
}

test('Rashkaldor current unique lines map to ailment chances and elemental duration', () => {
  const game = rashkaldorAttack();
  const stats = getStats(game);
  assert.equal(stats.freezeChance, 1);
  assert.equal(stats.shockChance, 1);
  assert.equal(stats.igniteChance, 1);
  assert.equal(stats.elementalAilmentDurationPct, -.2);
  assert.equal(stats.bleedDurationPct, 0);
  assert.equal(stats.poisonDurationPct, 0);
  const lines = pobUniqueLines(game.equipment.amulet);
  for (const original of ['Always Freeze, Shock and Ignite', '20% reduced Duration of Elemental Ailments on Enemies']) {
    assert.ok(lines.find(line => line.original === original)?.mapped, original);
  }
});

test('Rashkaldor physical attacks create no elemental ailments without matching damage', () => {
  const game = rashkaldorAttack();
  const stats = getStats(game);
  assert.equal(stats.damageParts.fire, 0);
  assert.equal(stats.damageParts.cold, 0);
  assert.equal(stats.damageParts.lightning, 0);
  const enemy = hitOnce(game);
  assert.deepEqual(enemy.ailments, []);
  assert.equal(enemy.shockTime, 0);
  assert.ok(!enemy.frozen);
});

test('Rashkaldor guarantees only damage-eligible elemental ailments and reduces their durations', () => {
  for (const element of ['Fire','Cold','Lightning']) {
    const game = rashkaldorAttack([element]);
    assert.ok(getStats(game).damageParts[element.toLowerCase()] > 0, element);
    const enemy = hitOnce(game);
    const ignite = enemy.ailments.find(effect => effect.kind === 'ignite');
    if (element === 'Fire') {
      assert.ok(ignite?.rate > 0);
      near(ignite.remaining, 3.2);
    } else assert.equal(ignite, undefined, element);
    if (element === 'Cold') near(enemy.frozen, .8);
    else assert.ok(!enemy.frozen, element);
    if (element === 'Lightning') {
      assert.ok(enemy.shock > 0);
      near(enemy.shockTime, 1.6);
    } else assert.equal(enemy.shockTime, 0, element);
  }
});

test('Rashkaldor can freeze, shock and ignite together when an attack deals all three elements', () => {
  const enemy = hitOnce(rashkaldorAttack(['Fire','Cold','Lightning']));
  assert.ok(enemy.ailments.some(effect => effect.kind === 'ignite' && effect.rate > 0));
  near(enemy.frozen, .8);
  near(enemy.shockTime, 1.6);
});
