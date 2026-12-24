import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,generateItem,getStats,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod,pobMod,pobModStats} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const mods = [
  ['ChanceToChillAttackersOnBlockInfluence1', '(25-40)% chance to Chill Attackers for 4 seconds on Block'],
  ['ChanceToChillAttackersOnBlockInfluence2', '(41-50)% chance to Chill Attackers for 4 seconds on Block'],
  ['ChanceToChillAttackersOnBlockUber1', '(25-40)% chance to Chill Attackers for 4 seconds on Block'],
  ['ChanceToChillAttackersOnBlockUber2', '(41-50)% chance to Chill Attackers for 4 seconds on Block'],
];

function addBlockChillAffix(state, mode, id) {
  const baseName = mode === 'attack' ? 'Splintered Tower Shield' : 'Gnarled Branch';
  const base = ITEM_BASES.find(entry => entry.english === baseName);
  assert.ok(base, baseName);
  const item = generateItem(state, 100, 'normal', base.slot, base.weaponType);
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.influences = ['crusader'];
  const affix = makePobMod(item, id, () => .5);
  assert.ok(affix, id);
  item.suffixes.push(affix);
  state.inventory.push(item);
  const equipped = perform(state, 'equip', {id:item.id,slot:item.slot});
  assert.ok(equipped.ok, equipped.message);
  return item;
}

function ensureActiveGem(state, instance) {
  if (equippedGemGroups(state).some(group => group.active.length)) return;
  assert.ok(instance, 'expected the starter active gem instance');
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const result = perform(state, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(result.ok, result.message);
}

function incomingState(mode, id) {
  const state = createGame(mode === 'attack' ? 'duelist' : 'witch', 516);
  state.level = 100;
  equipGemAttributes(state);
  const activeInstance = equippedGemGroups(state).flatMap(group => group.active)
    .find(member => member.instance)?.instance;
  addBlockChillAffix(state, mode, id);
  ensureActiveGem(state, activeInstance);
  state.running = true;
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  gemRuntimeFor(state,active.instance.id).actionTimer=0;
  state.enemyTimer = 100;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  gemRuntimeFor(state,active.instance.id).actionTimer=100;
  state.enemy.hp = state.enemy.maxHp = 1e9;
  state.enemy.damage = 10;
  state.enemy.interval = .25;
  state.enemy.actions = 0;
  state.enemy.ailments = [];
  state.enemy.chill = state.enemy.chillTime = 0;
  state.enemyTimer = .25;
  return state;
}

function tryIncoming(state, seed) {
  const attempt = structuredClone(state);
  attempt.seed = seed;
  advanceGame(attempt, .25);
  return attempt;
}

function findIncoming(state, predicate) {
  for (let seed = 1; seed <= 2000; seed++) {
    const attempt = tryIncoming(state, seed);
    if (predicate(attempt)) return attempt;
  }
  assert.fail('No matching block event found in deterministic seed range');
}

test('四条词缀映射准确概率，PoE 非伤害冰缓默认强度为 10%', () => {
  for (const [id, source] of mods) {
    const definition = pobMod(id);
    assert.ok(definition, id);
    assert.equal(definition.lines[0], source, id);
    assert.deepEqual(definition.statOrder, [5853], id);
    assert.equal(definition.mapped, true, id);
    assert.equal(definition.partial, false, id);
    assert.deepEqual(definition.effects[0].stats, ['chillAttackersOnBlockChance'], id);
  }
});

test('攻击格挡和法术格挡都可触发 10%、持续 4 秒的攻击者冰缓', () => {
  for (const mode of ['attack','spell']) {
    const id = mods[0][0];
    const state = incomingState(mode, id);
    const stats = getStats(state);
    assert.ok(stats.chillAttackersOnBlockChance >= .25);
    assert.ok(stats.chillAttackersOnBlockChance <= .4);
    const blockKey = mode === 'attack' ? 'physicalBlock' : 'spellBlock';
    const otherKey = mode === 'attack' ? 'spellBlock' : 'physicalBlock';
    const chilled = findIncoming(state, attempt => attempt.lastWound?.[blockKey] && attempt.enemy?.chillTime > 0);
    assert.equal(chilled.lastWound[otherKey], false);
    assert.equal(chilled.enemy.chill, .1);
    assert.equal(chilled.enemy.chillTime, 4);

    const failed = findIncoming(state, attempt => attempt.lastWound?.[blockKey] && attempt.enemy?.chillTime === 0);
    assert.equal(failed.lastWound[otherKey], false);
  }
});

test('格挡冰缓持续时间和随机状态经存档读取后在线与离线一致', () => {
  const original = findIncoming(incomingState('spell', mods[0][0]), attempt =>
    attempt.lastWound?.spellBlock && attempt.enemy?.chillTime > 0);
  const restored = deserializeGame(serializeGame(original));
  assert.equal(restored.enemy.chill, .1);
  assert.equal(restored.enemy.chillTime, 4);
  const online = structuredClone(restored);
  const offline = structuredClone(restored);
  advanceGame(online, 2);
  claimOffline(offline, 2);
  assert.equal(offline.elapsed, online.elapsed);
  assert.equal(offline.seed, online.seed);
  assert.deepEqual(offline.enemy, online.enemy);
});
