import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {shopEntry} from '../src/items/shop.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(entries, classId = 'witch') {
  const s = createGame(classId, 11);
  s.level = 100;
  equipGemAttributes(s);
  const slot = entries.length > 3 ? 'body' : 'weapon';
  s.equipment[slot] = generateItem(s, 90, 'normal', slot);
  s.equipment[slot].sockets = createSocketLayout(
    Array(entries.length).fill('白'), [entries.map((_, index) => index)]);
  const instances = entries.map(([id, level = 20, quality = 20], index) => {
    const instance = createGemInstance(s, id);
    instance.level = level;
    instance.quality = quality;
    const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  s.activeGemInstanceId = instances[0].id;
  s.running = true;
  s.playerHp = getStats(s).fullLife;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10,
    monsterMods: [], distance: 5});
  s.mana = getStats(s).manaCap;
  return {s, instances};
}
const near = (actual, expected, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~= ${expected}`);

test('item quantity support is not sealed and folds into IIQ/IIR pools', () => {
  assert.ok(shopEntry('pob-support-item-quantity'), '商店仍上架物品数量辅助');
  const {s} = setup([
    ['fireball', 20, 0],
    ['pob-support-item-quantity', 20, 20],
    ['pob-support-item-rarity', 20, 20],
  ]);
  const stats = getStats(s);
  near(stats.itemQuantity, .43);
  near(stats.itemRarity, .69);
});

test('proliferation radius and greater ancestral range grant pack coverage', () => {
  const elemental = setup([
    ['fireball', 20, 0],
    ['pob-support-elemental-proliferation', 20, 20],
  ]);
  const elementalStats = getStats(elemental.s);
  assert.equal(elementalStats.elementalProliferationRadius, 15);
  assert.ok(elementalStats.packExtraMultiplier >= .25);

  const ignite = setup([
    ['fireball', 20, 0],
    ['pob-support-ignite-proliferation', 20, 20],
  ]);
  const igniteStats = getStats(ignite.s);
  assert.equal(igniteStats.igniteProliferationRadius, 20);
  assert.ok(igniteStats.packExtraMultiplier >= .25);

  const greater = setup([
    ['pob-molten-strike', 20, 0],
    ['pob-support-greater-ancestral-call', 3, 20],
  ], 'warrior');
  assert.ok(getStats(greater.s).packExtraMultiplier >= .75,
    '3 spirit strikes scaled by increased range');
});

test('knockback support pushes enemy distance on hit', () => {
  const {s} = setup([
    ['pob-molten-strike', 20, 0],
    ['pob-support-knockback', 20, 20],
  ], 'warrior');
  const stats = getStats(s);
  near(stats.knockbackChance, .54);
  near(stats.knockbackDistancePct, .5);
  s.enemy.distance = 5;
  let pushed = false;
  for (let i = 0; i < 40 && !pushed; i++) {
    const before = s.enemy.distance;
    advanceGame(s, .25);
    if (s.enemy && s.enemy.distance > before + 1) pushed = true;
    if (s.enemy) s.enemy.distance = Math.min(s.enemy.distance, 20);
  }
  assert.ok(pushed, 'knockback should increase enemy distance');
});

test('shockwave, cruelty and ruthless panel expectations are folded', () => {
  const shockwave = setup([
    ['pob-molten-strike', 20, 0],
    ['pob-support-shockwave', 20, 20],
  ], 'warrior');
  const shockStats = getStats(shockwave.s);
  assert.ok(shockStats.shockwavePanelFactor > 1);
  assert.ok(shockStats.dps > 0);

  const cruelty = setup([
    ['fireball', 20, 0],
    ['pob-support-cruelty', 20, 20],
    ['pob-support-ignite-proliferation', 20, 20],
  ]);
  const crueltyStats = getStats(cruelty.s);
  assert.ok(crueltyStats.panelCrueltyMore > 1);
  assert.ok(crueltyStats.dotDps > 0);

  const ruthless = setup([
    ['pob-molten-strike', 20, 0],
    ['force', 20, 20],
  ], 'warrior');
  const ruthlessStats = getStats(ruthless.s);
  near(ruthlessStats.ruthlessDotFactor, 1 + .98 / 3, 1e-9);
  near(ruthlessStats.ruthlessBleedFactor, 1 + (1.98 * 1.98 - 1) / 3, 1e-9);
});

test('intensify stacks statefully and caps at three', () => {
  const {s} = setup([
    ['fireball', 20, 0],
    ['pob-support-intensify', 20, 20],
  ]);
  s.intensityStacks = 0;
  for (let i = 0; i < 30 && (s.intensityStacks || 0) < 3; i++) {
    s.mana = getStats(s).manaCap;
    advanceGame(s, .25);
  }
  assert.equal(s.intensityStacks, 3);
  const stats = getStats(s);
  assert.ok(stats.dps > 0);
});

test('infused channelling gates infusion more on threshold state', () => {
  const {s} = setup([['divine', 20, 20], ['pob-support-infused-channelling', 20, 20]]);
  s.channelSeconds = 0; s.infusionUntil = 0;
  const before = getStats(s);
  assert.equal(before.infusionActive, 0);
  near(before.infusionDamageFactor, 1 / 1.1, 1e-9);
  s.channelSeconds = 2;
  const after = getStats(s);
  assert.equal(after.infusionActive, 1);
  assert.ok(after.dps > before.dps);
});
