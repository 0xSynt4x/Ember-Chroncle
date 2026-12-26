import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {gemLevelInfo} from '../src/core/systems.mjs';
import {warcryInfo} from '../src/skills/warcries.mjs';
import {warcryView} from '../src/ui/warcry-view.mjs';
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
  act(s, 'socket', 'body');
  const active = equippedGemGroups(s).flatMap(group => group.active)[0];
  assert.ok(active?.instance, 'outfit needs an active gem instance');
  placeGem(s, 'body', 0, active.definition.id, active.instance.id);
  for (const [index, id] of gems.entries()) placeGem(s, 'body', index + 1, id);
  return reload(s);
}

test('战吼只共享有效首孔，20 级以上仍按源表支付、施放和计时', () => {
  const s = outfit(['Warcry']);
  act(s, 'warcry', 'intimidating');
  const r = getStats(s);
  const info = warcryInfo(s, r);
  assert.equal(info.base, 20);
  assert.equal(info.level, 22);
  assert.equal(info.cost, 20);
  near(info.castTime, .8 / 1.41);
  near(info.duration, 3.5);
  assert.match(warcryView(s, r), /基础 20 级 · 加成 \+2 · 上限 40/);
  assert.match(warcryView(s, r), /战吼共享主技能的连接部位/);
  assert.equal(gemLevelInfo(s).level, 1);
  const mismatch = structuredClone(s);
  mismatch.equipment.body.sockets.colors[0] = '红';
  assert.equal(warcryInfo(mismatch, getStats(mismatch)).level, 22);
  act(mismatch, 'socket', 'weapon');
  assert.equal(warcryInfo(mismatch, getStats(mismatch)).level, 22);
  s.running = true;
  s.mana = r.manaCap;
  advanceGame(s, .25);
  near(s.mana, r.manaCap - info.cost);
  near(s.warcries.castRemaining, info.castTime - .25);
  const restored = reload(s);
  advanceGame(restored, .5);
  near(restored.warcries.buffRemaining, info.duration);
});

// curse-support-* 自创诅咒辅助已删，目录里暂无原版诅咒宝石：诅咒宝石等级/面板用例 skip，
// 基础诅咒结算由 curse-combat / curse-gem-level-scaling 覆盖。
