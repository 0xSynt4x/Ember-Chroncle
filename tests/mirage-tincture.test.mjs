import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {mirageDamageMultiplier, mirageDuration, mirageLimit} from '../src/skills/mirage-archer.mjs';
import {generateTincture, tinctureWeaponStats, tinctureBurnRate, craftTincture} from '../src/items/tinctures.mjs';
import {classifyGemScope} from '../src/skills/gem-scope.mjs';

function setup(definitionIds, seed = 7, classId = 'ranger') {
  const state = createGame(classId, seed);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(
    Array(definitionIds.length).fill('白'),
    [definitionIds.map((_, index) => index)],
  );
  const instances = definitionIds.map((id, index) => {
    const instance = createGemInstance(state, id);
    instance.level = 20;
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10});
  state.mana = getStats(state).manaCap;
  return {state, instances};
}

test('mirage archer rules follow PoB rows', () => {
  assert.equal(mirageDamageMultiplier(1), .60);
  assert.equal(mirageDamageMultiplier(20), .69);
  assert.equal(mirageDuration({}), 4);
  assert.equal(mirageDuration({mirageDurationPct:.3}), 5.2);
  assert.equal(mirageLimit({}), 1);
  assert.equal(mirageLimit({mirageLimit:2}), 3);
});

test('bow attack summons a mirage archer that shoots the same skill', () => {
  const {state, instances} = setup(['split', 'pob-support-mirage-archer']);
  const before = state.enemy.hp;
  advanceGame(state, 10);
  const mirages = state.deployments.instances.filter(d => d.kind === 'mirage');
  assert.ok(mirages.length >= 1, 'mirage deployment should exist');
  assert.equal(mirages[0].sourceId, instances[0].id);
  assert.equal(mirages[0].duration, 4);
  const total = mirages.reduce((sum, d) => sum + d.count, 0);
  assert.ok(total <= 1, 'base limit is 1 mirage archer');
  assert.ok(state.enemy.hp < before, 'player + mirage should deal damage');
});

test('tincture generation, weapon stats and crafting', () => {
  let seed = 3;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const item = generateTincture(random, 50, 't1');
  assert.equal(item.kind, 'tincture');
  assert.ok(item.implicit.length >= 1);
  const stats = tinctureWeaponStats(item);
  assert.ok(Object.keys(stats).length >= 1);
  assert.ok(tinctureBurnRate(item, {}) > 0);
  assert.ok(tinctureBurnRate(item, {tinctureManaBurnLess:.3}) < tinctureBurnRate(item, {}));
  item.rarity = 'normal'; item.affixes = [];
  assert.equal(craftTincture(item, 'transmute', random), null);
  assert.equal(item.rarity, 'magic');
  assert.equal(craftTincture(item, 'bauble', random), null);
  assert.equal(item.quality, 1);
});

test('equipped tincture activates, burns mana, deactivates at threshold', () => {
  const {state} = setup(['cleave'], 11, 'duelist');
  const item = generateTincture(() => .1, 50, 'tincture-test');
  item.baseId = 'prismatic';
  item.implicit = [{stat:'elementalDamagePct', value:.85}];
  item.affixes = []; item.rarity = 'normal'; item.name = '棱彩酊剂';
  state.flaskBag.push(item);
  const slotIndex = state.flasks.findIndex(x => !x.flask);
  const result = perform(state, 'flask-equip', {id:item.id, slot:slotIndex});
  assert.ok(result.ok, result.message);
  const slot = state.flasks[slotIndex];
  slot.tinctureThreshold = 2;
  state.mana = getStats(state).manaCap;
  advanceGame(state, 1);
  assert.equal(slot.tinctureActive, true, 'tincture should auto-activate in combat');
  assert.ok(slot.manaBurn > 0, 'mana burn stacks accumulate');
  // Melee skill receives the implicit while active.
  assert.ok(getStats(state).elementalDamagePct >= .85);
  advanceGame(state, 10);
  assert.ok((slot.cooldownUntil || 0) > 0, 'deactivated into cooldown at threshold');
});

test('banners are in scope since the banner system landed', () => {
  for (const effectId of ['WarBanner', 'DreadBanner', 'DefianceBanner', 'SupportBloodsoakedBanner']) {
    const scope = classifyGemScope({effectId});
    assert.equal(scope.completionStatus, 'in-scope', effectId);
    assert.equal(scope.phaseStatus, 'in-scope', effectId);
  }
});
