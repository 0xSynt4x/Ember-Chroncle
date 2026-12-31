import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAuras} from '../src/skills/auras.mjs';
import {auraView} from '../src/ui/aura-view.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual,expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
function selected(id,pool='mana',level=20){
  const source=resolvePobPersistentAuraGem(id,level,0);
  return {id,instanceId:id+'-'+pool,pool,level,stats:source.stats,reservation:source.reservation};
}

function calculate(auras, bonuses = {}) {
  const stats = {
    intelligence:0, maxMana:1000, manaCap:1000, manaCost:5, maxHp:1000, fullLife:1000,
    elementalDamagePct:0, armor:0, armorPct:0, regen:0, resistance:0, accuracy:0, critChance:0,
    critChancePct:0, spellDamagePct:0, spellCritChancePct:0, attackSpeed:0, castSpeed:0, movementSpeed:0,
    manaRegen:0, manaRecoveryMod:1, manaRegenPct:0,
    ...bonuses,
  };
  applyAuras({level:10}, stats, null, auras);
  return stats;
}

test('至高自我只允许一个光环，按其实际魔力保留量计算效果', () => {
  const core = POB_NODES.find(node => node.pobId === 49639);
  const stats = calculate([selected('pob-zealotry'), selected('pob-precision'), selected('pob-vitality','life')], {[core.effect]:1, auraEffectPct:.1});
  assert.equal(stats.manaCap, 1000 - 500);
  assert.equal(stats.lifeReservedPct, 0);
  near(stats.spellMorePct, .20); // trunc(15% * 1.1 * 1.25)
  assert.equal(stats.accuracy, 0);
  assert.equal(stats.regen, 0);
  assert.equal(stats.suspendedPersistentSkills.length, 2);
  assert.equal(stats.allyAuraCoverage, 0);
  assert.deepEqual(stats.allyAura, {});
});

test('魔力保留效率先调整实际费用，暂停的光环不提供增益', () => {
  const gems=[selected('pob-zealotry'),selected('pob-determination'),selected('pob-precision')];
  const stats=calculate(gems, {supremeEgo:1, maxMana:740, manaCap:740, manaReservationEfficiency:.25});
  assert.equal(stats.manaCap, 740 - 296); // Supreme Ego: only Zealotry
  assert.equal(stats.suspendedPersistentSkills.length, 2);
  near(stats.spellMorePct, .18); // trunc(15% * 1.2)
  assert.equal(stats.accuracy,0);
  assert.equal(stats.armorMorePct||0,0);
  const resumed = calculate(gems, {supremeEgo:1, maxMana:740, manaCap:740, manaReservationEfficiency:.4});
  assert.ok(resumed.auraReservations['pob-zealotry-mana'].cost<stats.auraReservations['pob-zealotry-mana'].cost);
});

test('异灵之体使生命保留光环暂停，取消后恢复，魔力保留光环照常生效', () => {
  const gems = [selected('pob-determination','life'), selected('pob-zealotry')];
  const suspended = calculate(gems, {chaosInoculation:1});
  assert.equal(suspended.suspendedPersistentSkills.length, 1);
  assert.equal(suspended.lifeReservedPct, 0);
  assert.equal(suspended.armor, 0);
  assert.equal(suspended.armorMorePct||0, 0);
  assert.equal(suspended.auraReservations[gems[0].id], undefined);
  assert.ok(suspended.manaCap < 1000);
  near(suspended.spellMorePct, .15);
  const restored = calculate(gems);
  assert.deepEqual(restored.suspendedPersistentSkills, []);
  assert.ok(restored.lifeReservedPct>0);
  assert.ok(restored.armorMorePct>0);
  assert.equal(restored.armor, 2051);
});

test('领导力提高随从和图腾的光环覆盖率，玩家获得完整效果', () => {
  const auras = [selected('pob-purity-of-elements'), selected('pob-determination'), selected('pob-vitality','life')];
  const leadership = POB_NODES.find(node => node.pobId === 65097);
  const stats = calculate(auras, leadership.stats);
  near(stats.allyAuraCoverage, .65);
  near(stats.regen, 204); // trunc(193.2 * 1.06)
  near(stats.allyAura.regen, stats.regen * .65);
  near(stats.allyAura.resistance, .36 * .65); // trunc(34% * 1.06)
  near(stats.allyAura.armorMorePct, .51 * .65); // trunc(49% * 1.06)
  near(stats.allyAura.armor, 2174 * .65); // trunc(2051 * 1.06)
  assert.equal(calculate(auras).allyAuraCoverage, .5);
  assert.equal(calculate(auras, {auraAreaPct:1.2}).allyAuraCoverage, 1);
  const paused = calculate([selected('pob-determination'), selected('pob-precision')], {manaCap:500});
  assert.equal(paused.suspendedPersistentSkills.length,1);
  assert.ok(paused.manaCap>=0);
});

test('持续技能面板展示装备宝石的生效状态、保留与来源效果', () => {
  const state=createGame('witch',94);
  state.level=100;equipGemAttributes(state);
  const instance=createGemInstance(state,'pob-zealotry',{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:1,id:instance.id}).ok);
  const solo=auraView(state,getStats(state));
  assert.match(solo, /持续技能 · 1\/1/);
  assert.match(solo, /保留 50% 最大资源.*法术伤害总增 \+15%/);
});

test('从主树点亮至高自我后，来源自动启用光环，读档、保留池和返还天赋都重新计算', () => {
  const state = createGame('ranger', 95);
  state.level = 70;
  state.currency.regret = 1;
  state.level=100;equipGemAttributes(state);
  const source=createGemInstance(state,'pob-zealotry',{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:1,id:source.id}).ok);
  const nodeId = grantMechanicTalent(state, 'supremeEgo');
  const before = getStats(state);
  assert.ok(before.auraReservations[source.id], '有效来源应自动预留魔力');
  const withoutSource = structuredClone(state);
  assert.ok(perform(withoutSource, 'gem-unsocket', {slot:'weapon',index:1}).ok);
  const loaded = deserializeGame(serializeGame(state));
  const solo = getStats(loaded);
  assert.deepEqual(solo.auraReservations, getStats(state).auraReservations);
  const {cost, more} = solo.auraReservations[source.id];
  assert.equal(solo.manaCap, getStats(withoutSource).manaCap - cost);
  assert.equal(more, Math.floor(cost * 50 / before.maxMana) / 100);
  near(solo.spellMorePct - (getStats(withoutSource).spellMorePct||0),
    Math.trunc(.15 * (1 + solo.auraEffectPct) * (1 + more) * 100) / 100);
  assert.equal(solo.allyAuraCoverage, 0);
  assert.ok(perform(loaded, 'gem-reservation', {instanceId:source.id,pool:'life'}).ok);
  const lifeReserved = getStats(loaded);
  assert.equal(loaded.gemRuntime[source.id].reservationPool, 'life');
  assert.equal(lifeReserved.auraReservations[source.id].pool, 'life');
  assert.ok(lifeReserved.lifeReservedPct>0);
  assert.ok(perform(loaded, 'gem-reservation', {instanceId:source.id,pool:'mana'}).ok);
  assert.ok(perform(loaded, 'refund-node', {nodeId}).ok);
  const shared = getStats(loaded);
  assert.equal(shared.manaCap, solo.manaCap);
  assert.equal(shared.auraReservations[source.id].more, 0);
  assert.ok(shared.allyAuraCoverage > 0);
});
