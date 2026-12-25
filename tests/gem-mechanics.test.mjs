import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {gemLevelInfo} from '../src/core/systems.mjs';
import {warcryInfo} from '../src/skills/warcries.mjs';
import {warcryView} from '../src/ui/warcry-view.mjs';
import {cursePower, curseGemInfo} from '../src/skills/curses.mjs';
import {curseView} from '../src/ui/curse-view.mjs';
import {runeGemInfo, runeClock} from '../src/skills/runes.mjs';
import {runeView} from '../src/ui/rune-view.mjs';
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
test('诅咒按源表增量叠加天赋与装备，首领减效和专属印记效果各自结算',
  {skip:'curse-support-* 已删，无原版诅咒宝石来源'}, () => {
  const s = outfit(['Curse'], ['curse-support-frailty','curse-support-abyss','curse-support-chains']);
  const baseline = structuredClone(s.gemInstances);
  assert.equal(curseGemInfo(s, 'frailty', getStats(s)).level, 3);
  near(curseGemInfo(s, 'frailty', getStats(s)).power, .17);
  near(curseGemInfo(s, 'chains', getStats(s)).power, .2);
  near(curseGemInfo(s, 'abyss', getStats(s)).power, .15);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10});
  const activeGem = equippedGemGroups(s).flatMap(group => group.active)[0];
  assert.ok(activeGem?.instance);
  gemRuntimeFor(s, activeGem.instance.id).actionTimer = getStats(s).interval;
  advanceGame(s, .25);
  assert.ok(s.enemy.curseUntil > s.elapsed);
  const e = {...s.enemy, isBoss:true};
  const stats = {...getStats(s), frailtyCurseEffectPct:.15, markEffectPct:.2};
  near(cursePower(s, e, 'frailty', stats), .17 * .5 * 1.15);
  near(cursePower(s, e, 'abyss', stats), .15 * 1.2);
  const result = perform(s, 'allocate-path', {nodeId:'pob-34591'});
  assert.ok(result.ok, result.message);
  assert.equal(curseGemInfo(s, 'frailty', getStats(s)).level, 5);
  assert.deepEqual(curseGemInfo(s, 'frailty'), curseGemInfo(s, 'frailty', getStats(s)));
  assert.match(tip(s, 'curse-support-frailty'), /宝石 5 级 · 火焰、冰霜、闪电抗性各降低 18 个百分点/);
  assert.deepEqual(s.gemInstances, baseline);
  act(s, 'socket', 'weapon');
  const selectedStats = getStats(s);
  assert.equal(curseGemInfo(s, 'frailty', selectedStats).level, 5);
  assert.ok(curseGemInfo(s, 'abyss', selectedStats));
});

test('专属蚀骨和猎痕保留固定效果并在面板说明等级未结算',
  {skip:'curse-support-* 已删，无原版诅咒宝石来源'}, () => {
  const s = outfit(['Curse'], ['curse-support-rot', 'curse-support-hunt']);
  const stats = getStats(s);
  assert.equal((curseView(s, stats.mechanicAccess.curses, stats).match(/宝石等级未结算/g) || []).length, 2);
  for (const id of ['rot','hunt']) {
    assert.equal(gemLevelInfo(s, `curse-support-${id}`).bonus, 0);
    assert.match(tip(s, `curse-support-${id}`), /宝石等级未结算/);
  }
});

for (const [mode, base, factor, firstPulse] of [['trap',20,95/80,.45],['mine',18,45/40,.4]]) {
  test(`${mode} 的复合标签只命中已连符阵，伤害脉冲与 PoB 实际等级一致`, {skip:'mechanic-rune-* 已删，符阵系统无来源（2026-12-25 defer）'}, () => {
    const id = `mechanic-rune-${mode}`;
    const s = outfit(['TrapOrMine'], [id]);
    setGemInstanceProgress(s, id, {level:base, xp:0});
    const stats = getStats(s);
    const info = runeGemInfo(s, mode, stats);
    assert.equal(info.level, base + 2);
    assert.equal(info.multiplier, factor);
    assert.equal(runeGemInfo(s, mode, {}).multiplier, mode === 'trap' ? 94/80 : 44/40);
    assert.equal(gemLevelInfo(s, 'fireball').bonus, 0);
    assert.equal(gemLevelInfo(s, id, {socketedTrapGemLevel:2}).bonus, mode === 'trap' ? 2 : 0);
    assert.equal(gemLevelInfo(s, id, {socketedMineGemLevel:2}).bonus, mode === 'mine' ? 2 : 0);
    assert.match(runeView(s, stats.mechanicAccess.runes, stats), new RegExp(`宝石 ${base + 2} 级`));
    if (mode === 'trap') {
      near(runeClock(mode, stats, s).throwSpeed, 1.21);
      assert.match(tip(s, id), /118.75% · 投掷速度 \+21%/);
    } else {
      const plateau = structuredClone(s);
      setGemInstanceProgress(plateau, id, {level:20, xp:0});
      assert.equal(runeGemInfo(plateau, mode, getStats(plateau)).multiplier, 45/40);
      assert.equal(runeGemInfo(plateau, mode, {}).multiplier, 45/40);
    }
    s.running = true;
    advanceGame(s, .25);
    Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10});
    const expected = outgoing(s, s.enemy, stats.triggerBase * firstPulse * factor, stats.damageParts, undefined, stats);
    advanceGame(s, mode === 'trap' ? .25 : 1.5);
    assert.equal(s.runes.hits, 1);
    near(s.runes.damage, expected);
    const offline = reload(s);
    claimOffline(offline, 5);
    for (let i = 0; i < 20; i++) advanceGame(s, .25);
    assert.deepEqual(offline.runes, s.runes);
    assert.deepEqual(offline.enemy.rune, s.enemy.rune);
    const runeInstance = Object.values(s.gemInstances).find(instance => instance.definitionId === id);
    assert.ok(runeInstance);
    assert.equal(runeInstance.level, base);
    const runeMember = equippedGemGroups(s).flatMap(group => group.members)
      .find(member => member.instance?.id === runeInstance.id);
    assert.ok(runeMember);
    const removed = perform(s, 'gem-unsocket', {slot:runeMember.equipmentSlot, index:runeMember.socketIndex});
    assert.ok(removed.ok, removed.message);
    assert.equal(gemLevelInfo(s, id, getStats(s)).bonus, 0);
  });
}
