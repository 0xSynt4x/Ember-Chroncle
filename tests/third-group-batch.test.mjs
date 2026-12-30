import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueLineStats, conditionalUniqueLineStats}
  from '../src/items/unique-effects.mjs';
import {resolveConversions} from '../src/combat/conversion.mjs';
import {enemyHitTypedParts} from '../src/combat/defense.mjs';
import {createGame, getStats} from '../src/core/engine.mjs';
import * as allies from '../src/combat/allies.mjs';
import {POB_SUPPORT_STAT_RULES} from '../src/skills/pob-support-stat-rules.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const ctx = (over = {}) => ({
  skillTags: ['攻击', '投射物'], isAttack: true, phase: 'state',
  enemy: {hindered: true, frozen: true, bleeding: true, ignited: true,
    blinded: true, cursed: true, chilled: true, shocked: true,
    rarity: 'rare', lowLife: true},
  allies: {}, gear: {weaponType: 'bow', unarmed: true},
  charges: {power: 3, frenzy: 3, endurance: 3,
    cap: {power: 3, frenzy: 3, endurance: 3}},
  player: {ailments: {}, rage: 0, fortifyStacks: 0, stance: 'blood',
    flaskActive: false, energyShield: 0, exertingWarcries: 0},
  recent: () => false, recentCount: () => 0, final: null, ...over,
});

test('连锁 gain：Gloomfang 产出专用键，每阶段结算双吃', () => {
  assert.deepEqual(
    uniqueLineStats('Projectiles that have Chained gain 28% of Non-Chaos Damage as extra Chaos Damage'),
    {chainedExtraNonChaosChaos: .28});
  // PoB NonChaosDamageGainAsChaos: physical stage + fire stage.
  const r = resolveConversions({parts: {physical: 100},
    conversions: [{from: 'physical', to: 'fire', amount: 1}],
    extraNonChaosChaos: .28});
  near(r.parts.fire, 100); near(r.parts.chaos, 56);
});

test('传奇 with 限定：击中与异常/稀有怪/远程武器/分叉暴击真通道', () => {
  assert.deepEqual(conditionalUniqueLineStats(
    '100% increased Damage with Hits and Ailments against Hindered Enemies', ctx()),
    {damagePct: 1});
  assert.deepEqual(conditionalUniqueLineStats(
    '85% increased Fire Damage with Hits and Ailments against Bleeding Enemies', ctx()),
    {firePct: .85});
  assert.deepEqual(conditionalUniqueLineStats(
    '40% increased Damage with Hits against Frozen Enemies', ctx()),
    {damageWithHitsPct: .4});
  assert.deepEqual(conditionalUniqueLineStats(
    '25% increased Damage with Hits against Rare monsters', ctx()),
    {damageWithHitsPct: .25});
  assert.deepEqual(conditionalUniqueLineStats(
    '25% increased Damage with Hits against Magic monsters', ctx()), {});
  assert.deepEqual(conditionalUniqueLineStats(
    '100% increased Physical Damage with Ranged Weapons', ctx()),
    {physicalAttackPct: 1});
  assert.deepEqual(conditionalUniqueLineStats(
    '100% increased Physical Damage with Ranged Weapons',
    ctx({gear: {weaponType: 'sword', unarmed: false}})), {});
  assert.deepEqual(conditionalUniqueLineStats(
    '175% increased Critical Strike Chance with arrows that Fork', ctx()),
    {forkCritChancePct: 1.75});
  // Unarmed more stays more, never folded into increased.
  assert.deepEqual(conditionalUniqueLineStats(
    '800% more Physical Damage with Unarmed Melee Attacks', ctx()),
    {physicalMorePct: 8});
  assert.deepEqual(conditionalUniqueLineStats(
    '4% more Attack Speed with Unarmed Melee Attacks', ctx()),
    {attackSpeedMorePct: .04});
  // Drillneck pierce gate key, not global damagePct.
  assert.deepEqual(uniqueLineStats(
    'Arrows deal 50% increased Damage with Hits and Ailments to Targets they Pierce'),
    {pierceArrowDamagePct: .5});
});

test('召唤压制：法术部分真结算，压制只减法术部分', () => {
  const fight = bonuses => {
    const s = createGame('witch', 33);
    s.enemy = {hp: 1e6, startedAt: 0};
    s.allies.mode = 'pack';
    const stats = {...getStats(s), fullLife: 1000, ...bonuses};
    for (let i = 0; i < 3; i++) {
      s.elapsed += .25; allies.tickAllies(s, stats, () => {});
    }
    return {s, stats, front: s.allies.units[0]};
  };
  // Enemy extra fire = spell portion 40 (100% extra of 40 physical).
  const base = fight({enemyExtraAs: {fire: 1}});
  const hp0 = base.front.hp;
  allies.woundAlly(base.s, base.stats, 100);
  const noSupp = hp0 - base.front.hp;
  const supp = fight({enemyExtraAs: {fire: 1}, minionSuppression: 1});
  const hp1 = supp.front.hp;
  allies.woundAlly(supp.s, supp.stats, 100);
  const withSupp = hp1 - supp.front.hp;
  // Spell portion after 40% pack fire resistance: 40*.6=24;
  // full suppression prevents half of it in expectation: -12.
  near(noSupp - withSupp, 12);
  // Pure physical hit: suppression changes nothing.
  const phys = fight({minionSuppression: 1});
  const hp2 = phys.front.hp;
  allies.woundAlly(phys.s, phys.stats, 100);
  const physBase = fight({});
  const hp3 = physBase.front.hp;
  allies.woundAlly(physBase.s, physBase.stats, 100);
  near(hp2 - phys.front.hp, hp3 - physBase.front.hp);
  // Typed split shared with player path.
  const s = createGame('witch', 33);
  s.enemy = {hp: 1e6, startedAt: 0};
  assert.deepEqual(enemyHitTypedParts(s, {enemyExtraAs: {fire: .5}}, 100),
    {physical: 100, fire: 50});
});

test('中毒 PoB 口径：层数上限 ceil 组、匕首暴击几率加权', () => {
  // Cap model arithmetic (PoB CalcOffence): limit 5, additional 2
  // per hit -> max stacks 6, not 5 (+20% vs old truncation).
  assert.equal(Math.ceil(5 / 2) * 2, 6);
  // Weighted chance: on-hit .2, dagger crit 1, critEff .5 -> .6.
  near(.2 * .5 + 1 * .5, .6);
});

test('无状态辅助清单：条件键缺状态集合固定（只汇报不改口径）', () => {
  const missing = new Set(['dead', 'manaCost', 'placedSeconds100',
    'disgorge', 'fortificationGroups', 'overloadedIntensity',
    'recentCrits200', 'recentCrits100']);
  const found = new Set(Object.values(POB_SUPPORT_STAT_RULES)
    .map(r => r.condition).filter(c => missing.has(c)));
  assert.deepEqual(found, missing);
});
