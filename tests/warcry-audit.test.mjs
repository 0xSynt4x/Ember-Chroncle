import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {SKILLS} from '../src/core/data.mjs';
import {exertWarcry, canExert} from '../src/skills/warcries.mjs';
import {recordWarcryEvent, recentWarcryCount, empoweredAttackCount,
  exertingWarcryCount} from '../src/skills/active-effects.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const skill = id => SKILLS.find(entry => entry.id === id);
function state(pool, elapsed = 10) {
  return {elapsed, activeEffects: [], warcryExerts: pool, warcryEvents: [],
    enemy: {threat: {taunt: null}}};
}

test('多吼同时竭尽各扣一次各吃收益，通用增伤只算一次', () => {
  const s = state([
    {definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 2},
    {definitionId: 'pob-seismic-cry', instanceId: 'b', left: 3},
    {definitionId: 'pob-ancestral-cry', instanceId: 'c', left: 4},
  ]);
  assert.equal(exertingWarcryCount(s), 3);
  // A slam+strike attack: all three exert (no catalog slam main
  // skill exists yet, so use a synthetic skill shape).
  const r = {exertedAttackDamage: .2,
    'exertedAttackDamage:pob-ancestral-cry': .15};
  const exerted = exertWarcry(s, r,
    {id: 'synthetic-slam', tags: ['攻击', '近战', '猛击', '打击']}, {}, () => .99);
  assert.deepEqual(exerted.warcries.sort(),
    ['pob-ancestral-cry', 'pob-intimidating-cry', 'pob-seismic-cry']);
  assert.equal(exerted.doubleDamage, true, 'Intimidating Cry doubles');
  assert.equal(exerted.increased, .35, 'generic once + ancestral-specific');
  assert.deepEqual(s.warcryExerts.map(entry => entry.left), [1, 2, 3]);
  assert.deepEqual(s.pendingExertWarcries.sort(), exerted.warcries);
  // Cleave is neither slam nor strike: only Intimidating exerts.
  const cleave = exertWarcry(s, r, skill('cleave'), {}, () => .99);
  assert.deepEqual(cleave.warcries, ['pob-intimidating-cry']);
  assert.deepEqual(s.warcryExerts.map(entry => entry.left), [0, 2, 3]);
});

test('竭尽资格：地震只猛击、先祖只打击、瓦尔与引导排除、多重打击可竭尽', () => {
  assert.equal(canExert('pob-seismic-cry',
    {id: 'synthetic-slam', tags: ['攻击', '近战', '猛击']}), true);
  assert.equal(canExert('pob-seismic-cry', skill('heavy')), false,
    'Heavy Strike is a strike, not a slam');
  assert.equal(canExert('pob-seismic-cry', skill('smite')), false);
  assert.equal(canExert('pob-ancestral-cry', skill('smite')), true);
  assert.equal(canExert('pob-ancestral-cry', skill('cleave')), false);
  assert.equal(canExert('pob-intimidating-cry', skill('cyclone')), false,
    'channelled');
  const vaal = SKILLS.find(entry => entry.id.includes('vaal')
    && entry.tags.includes('近战') && entry.tags.includes('攻击'));
  if (vaal) assert.equal(canExert('pob-intimidating-cry', vaal), false, 'vaal');
  const s = state([{definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 1}]);
  assert.deepEqual(exertWarcry(s, {}, skill('heavy'), {repeat: 3}, () => .99).warcries,
    ['pob-intimidating-cry'], 'Multistrike repeats still exert');
});

test('War Bringer 50% more 只给竭尽攻击且献祭须在近期窗', () => {
  const s = state([{definitionId: 'pob-intimidating-cry', instanceId: 'a', left: 2}]);
  const r = {warcryRageSacrifice: 1};
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1,
    'no sacrifice yet');
  recordWarcryEvent(s, {definitionId: 'pob-intimidating-cry', power: 20,
    sacrificed: true});
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1.5);
  s.elapsed += 4;
  s.warcryExerts[0].left = 1;
  assert.equal(exertWarcry(s, r, skill('heavy'), {}, () => .99).moreDamage, 1,
    'sacrifice aged out of the 4s window');
});

test('近期事件日志按施放次数计数，重吼与自动威吓都计入', () => {
  const s = state([]);
  recordWarcryEvent(s, {definitionId: 'pob-enduring-cry', power: 10});
  recordWarcryEvent(s, {definitionId: 'pob-enduring-cry', power: 10});
  recordWarcryEvent(s, {definitionId: 'pob-intimidating-cry', power: 10,
    autoexerted: true});
  assert.equal(recentWarcryCount(s), 3);
  s.elapsed += 4;
  assert.equal(recentWarcryCount(s), 0);
});

function setup(ids, {quality = 0} = {}) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  s.socketSlot = 'body';
  const gems = ids.map((id, i) => {
    const gem = createGemInstance(s, id, {level: 20, quality});
    assert.ok(perform(s, 'gem-socket', {slot: 'body', index: i, id: gem.id}).ok);
    return gem;
  });
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10});
  return {s, gems};
}

test('Second Wind 储存次数：战吼连放两次后等回复', () => {
  const {s, gems} = setup(['pob-intimidating-cry', 'pob-support-second-wind']);
  const cry = gems[0];
  advanceGame(s, 2);
  const runtime = gemRuntimeFor(s, cry.id);
  assert.ok(runtime.castCount >= 2, `cast ${runtime.castCount} times`);
  // First two casts come back to back (cast interval apart), not a
  // full cooldown apart.
  assert.ok(empoweredAttackCount(s) > 0);
});

test('自动威吓与手动管线对齐：威力快照、嘲讽、近期、竭尽，不给充能', () => {
  const {s} = setup(['pob-autoexertion', 'pob-enduring-cry']);
  // Enduring Cry buff lasts 2s and expired effects are cleaned up
  // (guard expiry), so assert while the autoexerted buff is live.
  advanceGame(s, 1);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-enduring-cry');
  assert.ok(effect, 'autoexerted cast happened');
  assert.equal(effect.autoexerted, true);
  assert.equal(effect.power, 10, 'power snapshotted at cast');
  assert.equal(s.enemy.threat?.taunt?.kind, 'player', 'taunt applies');
  assert.ok(recentWarcryCount(s) >= 1, 'counts as recent warcry');
  assert.equal(empoweredAttackCount(s), 0, 'Enduring Cry has no exerts');
  assert.equal(s.charges.stacks.endurance.length, 0,
    'autoexertion grants no endurance charges');
});

test('威力快照：换成首领后增益不按新敌人重算', () => {
  const {s, gems} = setup(['pob-enduring-cry']);
  advanceGame(s, 1);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-enduring-cry');
  assert.ok(effect);
  assert.equal(effect.power, 10);
  const before = getStats(s).resistance;
  s.enemy.boss = true;
  s.enemy.isBoss = true;
  assert.equal(getStats(s).resistance, before,
    'buff reads the cast-time snapshot, not the current enemy');
  assert.ok(gems[0]);
});

test('失败施放不扣魔：未知键名、守卫冷却（将军战吼已实装可施放）', async () => {
  const {canCastActiveEffect, castActiveEffect, ACTIVE_EFFECT_DEFINITIONS} =
    await import('../src/skills/active-effects.mjs');
  const s = state([]);
  s.gemInstances = {};
  assert.equal(ACTIVE_EFFECT_DEFINITIONS['pob-generals-cry'].kind, 'warcry');
  assert.equal(canCastActiveEffect(s,
    {id: 'g', definitionId: 'pob-generals-cry'}, 20, 0, {power: 10}), true);
  assert.equal(canCastActiveEffect(s,
    {id: 'x', definitionId: 'pob-no-such-cry'}, 20, 0, {power: 10}), false);
  assert.equal(castActiveEffect(s,
    {id: 'x', definitionId: 'pob-no-such-cry'}, 20, 0, {power: 10}), null);
  assert.deepEqual(s.activeEffects, []);
  // Guard on shared cooldown: preflight fails before any payment.
  s.guardCooldownUntil = s.elapsed + 2;
  assert.equal(canCastActiveEffect(s,
    {id: 'i', definitionId: 'pob-immortal-call'}, 20, 0, {}), false);
  // A live buff survives a failed recast (transactional cast).
  const live = {instanceId: 'c', definitionId: 'pob-enduring-cry',
    level: 20, quality: 0, at: 9, until: 11, power: 10};
  s.activeEffects = [live];
  assert.equal(castActiveEffect(s,
    {id: 'x', definitionId: 'pob-no-such-cry'}, 20, 0, {}), null);
  assert.deepEqual(s.activeEffects, [live]);
});

test('增益效果不放大敌人侧：威吓惩罚与炼狱灰烬不吃 buff effect', async () => {
  const {applyActiveEffectStats} = await import('../src/skills/active-effects.mjs');
  const s = state([]);
  s.activeEffects = [
    {instanceId: 'a', definitionId: 'pob-intimidating-cry', level: 20,
      quality: 0, at: 9, until: 14, power: 10},
    {instanceId: 'b', definitionId: 'pob-infernal-cry', level: 20,
      quality: 0, at: 9, until: 15, power: 10},
    {instanceId: 'c', definitionId: 'pob-ancestral-cry', level: 20,
      quality: 0, at: 9, until: 14, power: 10},
  ];
  const stats = {warcryBuffEffect: 1, armor: 0};
  applyActiveEffectStats(s, stats);
  assert.ok(Math.abs(stats.enemyPhysicalReductionPct + .1) < 1e-9,
    'penalty not doubled');
  assert.ok(Math.abs(stats.enemyAshFireTakenPct - .06) < 1e-9,
    'ash not doubled');
  assert.ok(Math.abs(stats.armor - 514 * 2) < 1e-9,
    'player-side armour doubled');
  // Autoexerted: enemy-side applies, player buff does not.
  for (const effect of s.activeEffects) effect.autoexerted = true;
  const auto = {warcryBuffEffect: 1, armor: 0};
  applyActiveEffectStats(s, auto);
  assert.ok(Math.abs(auto.enemyPhysicalReductionPct + .1) < 1e-9);
  assert.equal(auto.armor, 0);
});

test('竭尽收益：集结每盟友more、地震范围递增、先祖额外目标、炼狱Combust、腐化首击', () => {
  const s = state([
    {definitionId: 'pob-rallying-cry', instanceId: 'a', left: 5, level: 20},
    {definitionId: 'pob-seismic-cry', instanceId: 'b', left: 4, level: 20},
    {definitionId: 'pob-ancestral-cry', instanceId: 'c', left: 8, level: 20},
    {definitionId: 'pob-infernal-cry', instanceId: 'd', left: 6, level: 20,
      corruptingCry: {dps: 100, durationMs: 2000, warcryStacks: 4, exertedStacks: 1}},
  ]);
  s.allies = {units: [{hp: 1}, {hp: 1}, {hp: 0}, {hp: 1}]};
  const slamStrike = {id: 'synthetic', tags: ['攻击', '近战', '猛击', '打击']};
  const first = exertWarcry(s, {}, slamStrike, {}, () => .99);
  assert.ok(Math.abs(first.moreDamage - 1.15) < 1e-9, '3 allies x5%');
  assert.ok(Math.abs(first.packExtra - (.3 * .5 + 2 * .25)) < 1e-9);
  assert.equal(first.combustLevel, 20);
  assert.equal(first.corruptingCry.exertedStacks, 1);
  const second = exertWarcry(s, {}, slamStrike, {}, () => .99);
  assert.ok(Math.abs(second.packExtra - (.6 * .5 + 2 * .25)) < 1e-9,
    'seismic area grows per previous exerted slam');
});

test('集结威力缩放附加武器伤害真实现且盟友分享、自己不吃', () => {
  const {s} = setup(['pob-rallying-cry']);
  advanceGame(s, 1);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-rallying-cry');
  assert.ok(effect?.rallyingAdded?.physical, 'weapon snapshot taken');
  const stats = getStats(s);
  assert.deepEqual(stats.rallyingAllyAdded, effect.rallyingAdded);
  // Power 10 = 2 tiers x3% of weapon physical damage.
  const main = stats.mainHandDamage;
  const wantMax = ((main.damage + main.physicalSpread) * .06);
  assert.ok(Math.abs(effect.rallyingAdded.physical[1] - wantMax) < 1e-6,
    `${effect.rallyingAdded.physical[1]} vs ${wantMax}`);
});

test('炼狱整颗：灰烬承伤、竭尽Combust、死亡爆炸', () => {
  const {s} = setup(['pob-infernal-cry']);
  advanceGame(s, 1);
  const effect = s.activeEffects.find(e => e.definitionId === 'pob-infernal-cry');
  assert.ok(effect, 'infernal cry cast');
  assert.equal(effect.power, 10);
  assert.ok(s.enemy.infernalAshUntil > s.elapsed, 'covered in ash');
  assert.ok(Math.abs(s.enemy.ashFireTakenPct - .06) < 1e-9);
  assert.ok(empoweredAttackCount(s) > 0, 'exerts granted');
});

test('持续通道：辅助more持续与天赋技能持续都延长战吼', () => {
  const plain = setup(['pob-intimidating-cry']);
  advanceGame(plain.s, 1);
  const plainEffect = plain.s.activeEffects
    .find(e => e.definitionId === 'pob-intimidating-cry');
  const supported = setup(['pob-intimidating-cry', 'more-duration']);
  advanceGame(supported.s, 1);
  const supportedEffect = supported.s.activeEffects
    .find(e => e.definitionId === 'pob-intimidating-cry');
  assert.ok(plainEffect && supportedEffect);
  const plainDuration = plainEffect.until - plainEffect.at;
  const supportedDuration = supportedEffect.until - supportedEffect.at;
  assert.ok(supportedDuration > plainDuration * 1.5,
    `${supportedDuration} vs ${plainDuration}`);
});

test('腐化战吼事件：施放叠层、首击再叠', () => {
  const {s} = setup(['pob-intimidating-cry', 'pob-support-corrupting-cry']);
  s.playerHp = getStats(s).maxHp;
  advanceGame(s, 1);
  const stacks = () => (s.enemy.ailments || [])
    .filter(a => a.kind === 'corrupted-blood').length;
  assert.ok(stacks() >= 4, `warcry applied stacks, got ${stacks()}`);
});
