import test from 'node:test';
import assert from 'node:assert/strict';
import {conversionPlan, convertHit, resolveConversions, calculateAilmentRates}
  from '../src/combat/conversion.mjs';
import {packMultiplier} from '../src/core/loot-tuning.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {mergeStatValue} from '../src/core/util.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('转化超100%：技能优先，全局等比例，不顺序吃剩余', () => {
  // 技能 60% 转混沌 + 全局 50% 转闪电 + 全局 50% 转冰霜：
  // 技能先占 60，剩余 40 由两个全局各分 20。
  const conversions = conversionPlan({skill: {chaos: .6}, supports: [
    {from: 'physical', to: 'lightning', amount: .5},
    {from: 'physical', to: 'cold', amount: .5},
  ]});
  const r = resolveConversions({parts: {physical: 100}, conversions});
  near(r.parts.chaos, 60); near(r.parts.lightning, 20);
  near(r.parts.cold, 20); near(r.parts.physical, 0);
  // 无技能时全局 60+60 等比例各 50。
  const g = resolveConversions({parts: {physical: 100}, conversions: [
    {from: 'physical', to: 'fire', amount: .6},
    {from: 'physical', to: 'cold', amount: .6},
  ]});
  near(g.parts.fire, 50); near(g.parts.cold, 50); near(g.parts.physical, 0);
  // 技能自身超 100% 等比例，全球无容量。
  const s = resolveConversions({parts: {physical: 100},
    conversions: conversionPlan({skill: {fire: .8, cold: .8},
      supports: [{from: 'physical', to: 'chaos', amount: .5}]})});
  near(s.parts.fire, 50); near(s.parts.cold, 50); near(s.parts.chaos, 0);
  // 后续阶段同样等比例：闪电转冰 60% + 闪电转混沌 100% -> 37.5/62.5。
  const l = resolveConversions({parts: {lightning: 100}, conversions: [
    {from: 'lightning', to: 'cold', amount: .6},
    {from: 'lightning', to: 'chaos', amount: 1},
  ]});
  near(l.parts.cold, 37.5); near(l.parts.chaos, 62.5);
});

test('extra包完整路径并继续后续转化与gain，非混沌每阶段结算', () => {
  // 物理 100 全转火焰，gain 物理额外闪电 50%：复制包 path
  // physical/lightning，再被闪电转冰霜 100% 转走。
  const r = resolveConversions({parts: {physical: 100},
    conversions: [
      {from: 'physical', to: 'fire', amount: 1},
      {from: 'lightning', to: 'cold', amount: 1},
    ],
    gained: [{from: 'physical', to: 'lightning', amount: .5}]});
  near(r.parts.fire, 100); near(r.parts.cold, 50); near(r.parts.lightning, 0);
  assert.ok(r.packets.some(p => p.path.join('/') === 'physical/lightning/cold'
    && p.gain));
  // 非混沌额外混沌 10%：物理阶段 10 + 火焰阶段 10，转化链双吃。
  const n = resolveConversions({parts: {physical: 100},
    conversions: [{from: 'physical', to: 'fire', amount: 1}],
    extraNonChaosChaos: .1});
  near(n.parts.fire, 100); near(n.parts.chaos, 20);
  // gain 包进入后续阶段再 gain：物理额外火焰 50%，火焰额外混沌 50%
  // 以火焰阶段总量（原生 0 + gain 50）为基数。
  const chain = resolveConversions({parts: {physical: 100},
    gained: [
      {from: 'physical', to: 'fire', amount: .5},
      {from: 'fire', to: 'chaos', amount: .5},
    ]});
  near(chain.parts.physical, 100); near(chain.parts.fire, 50);
  near(chain.parts.chaos, 25);
  assert.ok(chain.packets.some(p => p.path.join('/') === 'physical/fire/chaos'));
});

test('升华传奇类型限定more/increased/gain接真通道不折全局', () => {
  assert.deepEqual(ascLineStats('15% more Fire Damage'), {fireMorePct: .15});
  assert.deepEqual(ascLineStats('15% more Elemental Damage'),
    {elementalMorePct: .15});
  assert.deepEqual(ascLineStats('15% more Physical Damage over Time'),
    {physicalDotMorePct: .15});
  assert.deepEqual(ascLineStats('15% more Chaos Damage with Attack Skills'),
    {chaosAttackMorePct: .15});
  assert.deepEqual(ascLineStats('40% increased Brand Damage'), {brandPct: .4});
  assert.deepEqual(uniqueLineStats('40% increased Fire Damage'), {firePct: .4});
  assert.deepEqual(uniqueLineStats('40% increased Totem Damage'),
    {totemPct: .4});
  assert.deepEqual(uniqueLineStats(
    'Gain 20% of Elemental Damage as Extra Chaos Damage'),
    {extraElementChaos: .2});
  assert.deepEqual(uniqueLineStats(
    'Attacks gain 20% of Physical Damage as Extra Fire Damage'),
    {attackExtraPhysicalAsFire: .2});
  // 无通道的限定行标注未生效，不折全局。
  assert.deepEqual(uniqueLineStats('40% increased Fire Damage with Attack Skills'),
    {cut: true});
  // 连锁 gain 已实装（第三组）：专用键，引擎按 Chain≥1 门槛折入
  // extraNonChaosChaos 每阶段结算，不折全局。
  assert.deepEqual(uniqueLineStats(
    'Projectiles that have Chained gain 20% of Non-Chaos Damage as extra Chaos Damage'),
    {chainedExtraNonChaosChaos: .2});
  // typed more 只乘 path 命中的包：火焰包吃 fireMore+elementalMore，
  // 物理包不吃；同键多来源乘算合并。
  const hit = convertHit({physicalBase: 100, fireBase: 100,
    result: {fireMorePct: .15, elementalMorePct: .1}});
  near(hit.parts.physical, 100);
  near(hit.parts.fire, 100 * 1.15 * 1.1);
  const merged = {};
  mergeStatValue(merged, 'fireMorePct', .15);
  mergeStatValue(merged, 'fireMorePct', .15);
  near(merged.fireMorePct, 1.15 * 1.15 - 1);
  // 攻击限定 gain 只对攻击技能生效。
  const atk = convertHit({physicalBase: 100, skill: {tags: ['攻击']},
    result: {attackExtraPhysicalAsFire: .2}});
  near(atk.parts.fire, 20);
  const spell = convertHit({physicalBase: 100, skill: {tags: ['法术']},
    result: {attackExtraPhysicalAsFire: .2}});
  near(spell.parts.fire, 0);
});

test('Unholy Might/最低抗已有真通道不双计，无视抗改真通道', () => {
  assert.deepEqual(uniqueLineStats('Unholy Might'), {cut: true});
  assert.deepEqual(uniqueLineStats(
    'Elemental Damage you Deal with Hits is Resisted by lowest Elemental Resistance instead'),
    {cut: true});
  assert.deepEqual(uniqueLineStats(
    'Hits ignore Enemy Monster Fire Resistance'), {ignoreFireResistance: 1});
  assert.deepEqual(uniqueLineStats(
    'Hits ignore Enemy Monster Chaos Resistance'), {ignoreChaosResistance: 1});
});

test('力量近战只物理：原生元素包不吃，转化包保留', () => {
  const hit = convertHit({physicalBase: 100, fireBase: 100,
    skill: {tags: ['攻击', '近战'], effects: {convert: {cold: .5}}},
    result: {strengthPhysicalPct: .4}});
  near(hit.parts.physical, 50 * 1.4);
  near(hit.parts.cold, 50 * 1.4);
  near(hit.parts.fire, 100);
  // 非近战攻击无 Iron Grip 不吃；有 Iron Grip 投射物吃物理包。
  const bow = convertHit({physicalBase: 100,
    skill: {tags: ['攻击', '投射物']}, result: {strengthPhysicalPct: .4}});
  near(bow.parts.physical, 100);
  const grip = convertHit({physicalBase: 100,
    skill: {tags: ['攻击', '投射物']},
    result: {strengthPhysicalPct: .4, ironGrip: 1}});
  near(grip.parts.physical, 140);
});

test('怪群倍率看标签，范围伤害不双吃', () => {
  // 非范围技能：范围效果不计覆盖；范围伤害提高不进权重。
  near(packMultiplier({skillTags: ['近战'], areaOfEffectPct: 1, areaPct: 1}), 1);
  near(packMultiplier({skillTags: ['范围'], areaOfEffectPct: 1, areaPct: 1}), 1.5);
  // 非投射物技能额外投射物/连锁不计。
  near(packMultiplier({skillTags: ['近战'], additionalProjectiles: 2},
    {projectiles: {chains: 2}}), 1);
  near(packMultiplier({skillTags: ['投射物'], additionalProjectiles: 2},
    {projectiles: {chains: 2}}), 1 + .5 + .4);
});

test('转换异常来源增伤按path结算', () => {
  // 冷转火点燃吃冰霜+火焰+元素增伤；物理转混沌中毒吃物理+混沌。
  const rates = calculateAilmentRates({
    packets: [
      {path: ['cold', 'fire'], amount: 100},
      {path: ['physical', 'chaos'], amount: 100},
    ],
    skill: {tags: ['攻击']},
    result: {coldPct: .5, firePct: .2, elementalDamagePct: .1,
      physicalPct: .3, chaosPct: .4},
  });
  near(rates.ignite, .9 * 100 * (1 + .5 + .2 + .1));
  near(rates.poison, .3 * 100 * (1 + .3 + .4));
  // typed more 进异常：火焰 more 只乘点燃，物理持续 more 只乘流血。
  const more = calculateAilmentRates({
    packets: [{path: ['physical'], amount: 100},
      {path: ['fire'], amount: 100}],
    skill: {tags: ['攻击']},
    result: {fireMorePct: .15, physicalDotMorePct: .2},
  });
  near(more.ignite, .9 * 100 * 1.15);
  near(more.bleed, .7 * 100 * 1.2);
});

test('图腾less进异常结算不只进击中', async () => {
  const {advanceGame, createGame, getStats, perform} =
    await import('../src/core/engine.mjs');
  const {createGemInstance} = await import('../src/skills/gem-instances.mjs');
  const {createSocketLayout} = await import('../src/items/socket-layout.mjs');
  const {equipGemAttributes} = await import('./gem-attribute-fixtures.mjs');
  const s = createGame('shadow', 7);
  s.level = 100;
  equipGemAttributes(s);
  s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  for (const [index, id] of ['fireball', 'pob-support-spell-totem'].entries()) {
    const instance = createGemInstance(s, id);
    instance.level = 20;
    assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index, id: instance.id}).ok);
  }
  s.running = true;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10,
    monsterMods: []});
  s.mana = getStats(s).manaCap;
  const panelIgnite = getStats(s).ailmentRates.ignite;
  assert.ok(panelIgnite > 0);
  let ignite = null;
  for (let i = 0; i < 60 && !ignite; i++) {
    advanceGame(s, .5);
    ignite = s.enemy.ailments?.find(a => a.kind === 'ignite' && a.rate > 0);
  }
  assert.ok(ignite, 'totem fireball should ignite');
  // Spell Totem less is -40% at level 20: even a crit (x1.5) with a high
  // damage roll (x1.1) stays under the panel rate (1.5*1.1*0.6 = 0.99).
  assert.ok(ignite.rate < panelIgnite,
    `ignite ${ignite.rate} should carry totem less vs panel ${panelIgnite}`);
  assert.ok(ignite.rate > panelIgnite * .4);
});
