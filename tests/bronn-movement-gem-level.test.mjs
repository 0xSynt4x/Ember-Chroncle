// Bronn's Lithe 位移宝石 +5（2026-12-31 边界：空间位移不做，
// 已抽象位移与不涉空间的位移限定要做）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem} from '../src/core/engine.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {conditionalUniqueLineStats, uniqueLineStats}
  from '../src/items/unique-effects.mjs';
import {POB_UNIQUES, uniqueInDropPool, uniqueExclusionReason}
  from '../src/items/pob-uniques.mjs';
import {UNIQUE_LINE_NOTES, EXCLUDED_UNIQUE_IDS}
  from '../src/data/unique-line-registry.mjs';
import {uniqueTier} from '../src/items/unique-tiers.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function game() {
  const s = createGame('witch', 7);
  s.level = 100;
  for (const k of Object.keys(s.equipment)) s.equipment[k] = null;
  equipGemAttributes(s);
  return s;
}
const find = english => POB_UNIQUES.find(def => def.english === english);
const memberOf = (s, gem) => equippedGemGroups(s)
  .flatMap(g => g.members).find(m => m.instance?.id === gem.id);

test("Bronn's Lithe：+5 只给该件内位移宝石，非位移/辅助/他件不吃", () => {
  const s = game();
  const body = generateItem(s, 100, 'unique', undefined, undefined,
    "pob/unique/body/Bronn's Lithe");
  body.sockets = createSocketLayout(['白', '白', '白'], [[0, 1, 2]]);
  s.equipment.body = body;
  const cyclone = createGemInstance(s, 'cyclone');
  const fireball = createGemInstance(s, 'fireball');
  const minionSpeed = createGemInstance(s, 'minion-speed');
  body.sockets.gemIds = [cyclone.id, fireball.id, minionSpeed.id];
  assert.equal(memberOf(s, cyclone).levelBonus, 5);
  assert.equal(memberOf(s, fireball).levelBonus, 0);
  // Minion Speed 带 movement 英文标签但是辅助，不是位移技能宝石。
  assert.equal(memberOf(s, minionSpeed).levelBonus, 0);

  const helmet = generateItem(s, 100, 'rare', 'helmet');
  helmet.sockets = createSocketLayout(['白'], [[0]]);
  s.equipment.helmet = helmet;
  const otherCyclone = createGemInstance(s, 'cyclone');
  helmet.sockets.gemIds = [otherCyclone.id];
  assert.equal(memberOf(s, otherCyclone).levelBonus, 0);
});

test('位移技能增伤/攻速：位移标签真生效，非位移真零，不折全局', () => {
  assert.deepEqual(conditionalUniqueLineStats(
    '80% increased Damage with Movement Skills',
    {skillTags: ['攻击', '位移'], isAttack: true}), {damagePct: .8});
  assert.deepEqual(conditionalUniqueLineStats(
    '80% increased Damage with Movement Skills',
    {skillTags: ['攻击'], isAttack: true}), {});
  assert.deepEqual(conditionalUniqueLineStats(
    '15% increased Attack Speed with Movement Skills',
    {skillTags: ['攻击', '位移'], isAttack: true}), {attackSpeed: .15});
  assert.deepEqual(conditionalUniqueLineStats(
    '15% increased Attack Speed with Movement Skills',
    {skillTags: ['法术', '位移'], isAttack: false}), {});
  // 状态无关通道防泄漏：无标签上下文不给全局数值。
  assert.deepEqual(uniqueLineStats(
    '80% increased Damage with Movement Skills'), {cut: true});
  assert.deepEqual(uniqueLineStats(
    '15% increased Attack Speed with Movement Skills'), {cut: true});
});

test("Bronn's Lithe / Wildslash 词条全生效，恢复进掉落池", () => {
  for (const [english, tier] of [["Bronn's Lithe", 4], ['Wildslash', 5]]) {
    const def = find(english);
    assert.ok(uniqueInDropPool(def), english);
    assert.equal(uniqueExclusionReason(def), null, english);
    assert.ok(!EXCLUDED_UNIQUE_IDS.includes(def.id), english);
    assert.equal(uniqueTier(def), tier, english);
    assert.ok([...UNIQUE_LINE_NOTES[def.id]].every(code => code === '.'),
      `${english}: ${UNIQUE_LINE_NOTES[def.id]}`);
  }
  assert.equal(POB_UNIQUES.filter(uniqueInDropPool).length, 917);
});
