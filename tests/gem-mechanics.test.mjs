import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {gemLevelInfo} from '../src/core/systems.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';
import {SUPPORTS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {setGemInstanceProgress} from './support-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const reload = s => deserializeGame(serializeGame(s));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const tip = (s, id) => gemTileTip(s, SUPPORTS.find(gem => gem.id === id), 'support');

function act(s, type, id) {
  const result = perform(s, type, {id});
  assert.ok(result.ok, result.message);
}

function placeGem(s, slot, index, definitionId, instanceId) {
  const instance = instanceId ? s.gemInstances[instanceId] : createGemInstance(s, definitionId);
  const result = perform(s, 'gem-socket', {slot, index, id:instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function outfit(tags, gems = []) {
  const s = createGame('witch', 42);
  s.level = 90;
  equipGemAttributes(s);
  const item = generateItem(s, 90, 'normal', 'body');
  applyBase(item, ITEM_BASES.find(base => base.english === 'Plate Vest'));
  item.sockets = socketLayoutWithMainLink(Array(6).fill('白'));
  item.corrupted = true;
  item.corruptionMods = tags.map(tag => ({id:`V2Socketed${tag}GemCorrupted`, values:[2]}));
  s.inventory.push(item);
  act(s, 'equip', item.id);
  const active = equippedGemGroups(s).flatMap(group => group.active)[0];
  assert.ok(active?.instance, 'outfit needs an active gem instance');
  placeGem(s, 'body', 0, active.definition.id, active.instance.id);
  for (const [index, id] of gems.entries()) placeGem(s, 'body', index + 1, id);
  return reload(s);
}

test('镶嵌战吼宝石吃腐化 +2，20 级以上仍按源表支付、施放和计时', () => {
  const s = outfit(['Warcry']);
  // 自选战吼引擎已删：威吓战吼作为宝石镶进腐化胸甲首孔，吃 +2 战吼宝石等级。
  assert.ok(perform(s, 'gem-unsocket', {slot:'body', index:0}).ok);
  const cry = createGemInstance(s, 'pob-intimidating-cry', {level:20});
  placeGem(s, 'body', 0, 'pob-intimidating-cry', cry.id);
  const info = gemLevelInfo(s);
  assert.equal(info.base, 20);
  assert.equal(info.bonus, 2);
  assert.equal(info.level, 22);
  assert.equal(info.cap, 40);
  const r = getStats(s);
  assert.equal(r.gemLevel, 22);
  assert.equal(r.manaCost, 20);
  // 源表 22 级 warcry_speed 41%：施放间隔 .8/1.41。
  near(r.interval, .8 / 1.41);
  const mismatch = structuredClone(s);
  mismatch.equipment.body.sockets.colors[0] = '红';
  assert.equal(getStats(mismatch).gemLevel, 22);
  assert.equal(perform(mismatch, 'socket', {id:'weapon'}).ok, false);
  assert.equal(getStats(mismatch).gemLevel, 22);
  s.autoFlask = false;
  for (const slot of s.flasks) slot.mode = 'off';
  s.running = true;
  s.mana = r.manaCap / 2;
  const before = s.mana;
  advanceGame(s, 1);
  const effect = s.activeEffects.find(entry => entry.definitionId === 'pob-intimidating-cry');
  assert.ok(effect, '镶嵌的战吼宝石应自动释放');
  assert.equal(effect.level, 22);
  assert.equal(s.warcryExerts[0].left, 2);
  near(effect.until - effect.at, 3.5);
  near(s.mana, before + r.manaRegen - r.manaCost);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
  const restored = reload(s);
  advanceGame(restored, .5);
  const restoredEffect = restored.activeEffects
    .find(entry => entry.definitionId === 'pob-intimidating-cry');
  assert.ok(restoredEffect);
  near(restoredEffect.until - restored.elapsed, effect.until - s.elapsed - .5);
  assert.equal(gemRuntimeFor(restored, cry.id).castCount, 1);
});

// curse-support-* 自创诅咒辅助已删，目录里暂无原版诅咒宝石：诅咒宝石等级/面板用例 skip，
// 基础诅咒结算由 curse-combat / curse-gem-level-scaling 覆盖。
