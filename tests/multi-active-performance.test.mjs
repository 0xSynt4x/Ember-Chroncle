import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function fixture(groups) {
  const s = createGame('witch', 9301);
  s.level = 100;
  equipGemAttributes(s);
  s.gemInstances = {};
  s.gemRuntime = {};
  for (const [slot, entries] of Object.entries(groups)) {
    const item = slot === 'weapon' ? s.equipment.weapon
      : generateItem(s, 1, 'normal', slot);
    item.sockets = createSocketLayout(Array(entries.length).fill('白'),
      [entries.map((_, index) => index)]);
    s.equipment[slot] = item;
    entries.forEach(([id, level = 1, quality = 0], index) => {
      const gem = createGemInstance(s, id, {level, quality});
      const result = perform(s, 'gem-socket', {slot, index, id: gem.id});
      assert.ok(result.ok, result.message);
    });
  }
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  return s;
}

test('multi-active panels restore projections and keep duplicate gem levels independent', () => {
  const s = fixture({weapon: [['fireball', 1, 0]],
    body: [['fireball', 20, 20], ['pob-support-faster-casting', 20, 20]]});
  const gems = s.gems, qualities = s.gemQuality;
  const before = structuredClone({gems, qualities, skillId: s.skillId,
    supports: s.supports, socketSlot: s.socketSlot});
  const low = getStats(s);
  assert.equal(getStats(s), low);
  assert.equal(s.gems, gems);
  assert.equal(s.gemQuality, qualities);
  assert.deepEqual({gems, qualities, skillId: s.skillId,
    supports: s.supports, socketSlot: s.socketSlot}, before);

  // The same definition can occur at different levels in different links.
  // Moving its instances must select the new level and linked supports.
  [s.equipment.weapon.sockets.gemIds[0], s.equipment.body.sockets.gemIds[0]] =
    [s.equipment.body.sockets.gemIds[0], s.equipment.weapon.sockets.gemIds[0]];
  const high = getStats(s);
  assert.ok(high.averageHit > low.averageHit * 2);
  assert.deepEqual(s.gems, before.gems);
  assert.deepEqual(s.gemQuality, before.qualities);

  // A temporary context must not leave newly introduced projection keys.
  delete gems.fireball;
  delete qualities.fireball;
  getStats(s);
  assert.equal(Object.hasOwn(gems, 'fireball'), false);
  assert.equal(Object.hasOwn(qualities, 'fireball'), false);
});

test('bare active panel reuses its cache when unused support conditions change', () => {
  const s = fixture({weapon: [['fireball']]});
  s.enemy = {isBoss: false, rarity: 'normal', hp: 100, maxHp: 100,
    distance: 35, ailments: [], chillTime: 0};
  const first = getStats(s);
  s.enemy.hp = 20;
  s.enemy.distance = 5;
  s.enemy.chillTime = 2;
  s.enemy.ailments = [{kind: 'ignite', rate: 1, remaining: 2}];
  s.playerHp = first.maxHp - 1;
  assert.ok(getStats(s) === first, 'unused life/distance/ailment gates reuse the panel');
});

test('conditional linked supports still refresh their panel at the real condition', () => {
  const s = fixture({weapon: [['fireball', 20], ['pob-support-hypothermia', 20]]});
  s.enemy = {isBoss: false, rarity: 'normal', hp: 100, maxHp: 100,
    distance: 35, ailments: [], chillTime: 0};
  const warm = getStats(s);
  s.enemy.chillTime = 2;
  const chilled = getStats(s);
  assert.ok(chilled.dps > warm.dps);
  s.enemy.chillTime = 0;
  assert.equal(getStats(s).dps, warm.dps);
});

test('target-ailment equipment affixes still refresh a bare active panel', () => {
  const s = fixture({weapon: [['fireball']]});
  const belt = generateItem(s, 100, 'normal', 'belt');
  belt.rarity = 'rare';
  belt.influences = ['redeemer'];
  const affix = makePobMod(belt, 'DamageChilledEnemiesInfluence1', () => 1);
  assert.ok(affix);
  belt.prefixes = [affix];
  s.equipment.belt = belt;
  s.enemy = {isBoss: false, rarity: 'normal', hp: 100, maxHp: 100,
    distance: 35, ailments: [], chillTime: 0};
  const warm = getStats(s);
  s.enemy.chillTime = 2;
  const chilled = getStats(s);
  assert.ok(chilled.dps > warm.dps);
  s.enemy.chillTime = 0;
  assert.equal(getStats(s).dps, warm.dps);
});

test('multi-active combat is identical with panel caches enabled or disabled', () => {
  const a = fixture({
    weapon: [['fireball', 1, 0], ['pob-support-hypothermia', 1, 0]],
    body: [['fireball', 3, 10], ['pob-spark', 2, 0],
      ['pob-support-faster-casting', 1, 20]],
    helmet: [['pob-ice-spear', 1, 10]],
  });
  a.running = true;
  const b = structuredClone(a);
  advanceGame(a, 12);
  advanceGame(b, 12, {statsCache: false});
  assert.ok(a.kills > 0, 'fixture exercises kills, experience and new encounters');
  assert.deepEqual(a, b);
  assert.equal(getStats(a).dps, getStats(b).dps);
});
