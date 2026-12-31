// 地面常驻本体 + 极地装甲冰缓地面 + 血肉与岩石沙姿态（2026-12-31 拍板）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, generateItem, advanceGame,
  offlineModelExpectedKills} from '../src/core/engine.mjs';
import {applyGroundStats, createGround, groundChillMagnitude}
  from '../src/game/ground-buffs.mjs';
import {incoming} from '../src/combat/defense.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (a, b, msg) =>
  assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} != ${b}`);
function game(cls = 'witch') {
  const s = createGame(cls, 7);
  s.level = 100;
  for (const k of Object.keys(s.equipment)) s.equipment[k] = null;
  return s;
}
const bare = () => ({elapsed: 0, groundBuffs: {}});

test('奉献本体常驻：热情光环/命中创造/药剂来源不等创造，无来源不给', () => {
  assert.equal(applyGroundStats(bare(), {}).lifeRegenPct || 0, 0);
  const zealotry = applyGroundStats(bare(), {persistentSkillStatus: {
    x: {id: 'pob-zealotry', active: true}}});
  near(zealotry.lifeRegenPct, .06);
  near(zealotry.reducedCurseEffectOnPlayerPct, .5);
  assert.equal(zealotry.onConsecratedGround, 1);
  // 慷慨辅助时光环不作用于玩家，不给本体。
  const generous = applyGroundStats(bare(), {persistentSkillStatus: {
    x: {id: 'pob-zealotry', active: true, generosity: {}}}});
  assert.equal(generous.lifeRegenPct || 0, 0);
  near(applyGroundStats(bare(), {consecratedFlaskGround: 1})
    .lifeRegenPct, .06);
  near(applyGroundStats(bare(), {consecratedOnMeleeKillChance: .1})
    .lifeRegenPct, .06);
});

test('污秽本体 3.19：全抗-10%+暴击率+100%，Broken Faith 转化奉献来源', () => {
  const converted = applyGroundStats(bare(),
    {profaneInstead: 1, consecratedOnHitChance: .1});
  near(converted.enemyElementalResistance, -.1);
  near(converted.enemyChaosResistance, -.1);
  near(converted.critChancePct, 1);
  assert.equal(converted.lifeRegenPct || 0, 0);
  assert.equal(converted.onProfaneGround, 1);
  // 无奉献来源时 Broken Faith 本身不产生污秽地面。
  const none = applyGroundStats(bare(), {profaneInstead: 1});
  assert.equal(none.onProfaneGround || 0, 0);
});

test('真菌本体 3.19：非混沌额外混沌10%+敌人少造成10%伤害', () => {
  const st = applyGroundStats(bare(), {fungalGroundStationary: 1});
  near(st.extraNonChaosChaos, .1);
  near(st.enemyDamageDealtLessPct, .1);
  const s = game(); s.enemy = {hp: 100, maxHp: 100, ailments: []};
  const plain = incoming(s, {fireResistance: 0, coldResistance: 0,
    lightningResistance: 0, chaosResistance: 0, armor: 0}, 100, false, false);
  const fungal = incoming(s, {fireResistance: 0, coldResistance: 0,
    lightningResistance: 0, chaosResistance: 0, armor: 0,
    enemyDamageDealtLessPct: .1}, 100, false, false);
  near(fungal, plain * .9);
});

test('极地装甲冰缓地面常驻：10%冰缓吃冰缓效果、封顶30%', () => {
  const st = applyGroundStats(bare(), {arcticGroundDuration: 4.4});
  assert.equal(st.enemyChilledGround, 1);
  near(st.groundChillMagnitude, .1);
  near(groundChillMagnitude({...st, chillEffectPct: 1}), .2);
  near(groundChillMagnitude({...st, chillEffectPct: 9}), .3);
  assert.equal(groundChillMagnitude({}), 0);
  // 其它冰缓地面来源同口径。
  assert.equal(applyGroundStats(bare(),
    {chilledGroundOnFreezeChance: .5}).enemyChilledGround, 1);
  assert.equal(applyGroundStats(bare(),
    {chilledFlaskGround: 1}).enemyChilledGround, 1);
});

test('感电地面本体：承伤+15%入提高池；焦油只标记不折行动速度', () => {
  const shocked = applyGroundStats(bare(), {enemyShockedGround: 1});
  near(shocked.enemyDamageTakenPct, .15);
  const tar = applyGroundStats(bare(), {tarOnBlock: 1});
  assert.equal(tar.enemyTarredGround, 1);
  assert.equal(tar.enemyActionSpeedPct || 0, 0);
});

test('亵渎地面本体：250混沌/秒入面板持续与离线击杀模型', () => {
  const s = game(); equipGemAttributes(s);
  s.equipment.body = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/body/Lightbane Raiment');
  const st = getStats(s);
  assert.equal(st.desecratedOnBlock, 1);
  assert.ok(st.desecratedGroundDotPerSecond >= 250,
    `rate ${st.desecratedGroundDotPerSecond}`);
  assert.ok(st.dotDpsParts.ground > 0, '面板持续含地面分项');
  assert.ok(st.groundDotDps > 0);
  assert.ok(st.combinedDps >= st.dps + st.dotDps - 1);
  s.running = true;
  const withGround = offlineModelExpectedKills(s, 3600);
  const s2 = game(); equipGemAttributes(s2); s2.running = true;
  assert.ok(withGround >= offlineModelExpectedKills(s2, 3600));
});

test('真菌装备集成：Sporeguard 本体进 getStats', () => {
  const s = game(); equipGemAttributes(s);
  const base = getStats(s);
  s.equipment.body = generateItem(s, 100, 'unique', undefined, undefined,
    'pob/unique/body/Sporeguard');
  const st = getStats(s);
  near((st.extraNonChaosChaos || 0) - (base.extraNonChaosChaos || 0), .1);
  near(st.enemyDamageDealtLessPct, .1);
});

test('沙姿态承伤：攻击部分总减、法术部分不吃', () => {
  const s = game(); s.enemy = {hp: 100, maxHp: 100, ailments: []};
  const base = {fireResistance: 0, coldResistance: 0,
    lightningResistance: 0, chaosResistance: 0, armor: 0};
  const plainAtk = incoming(s, base, 100, false, true);
  const sandAtk = incoming(s, {...base, sandAttackHitTaken: -.15},
    100, false, true);
  near(sandAtk, plainAtk * .85);
  const plainSpell = incoming(s, base, 100, true, false);
  const sandSpell = incoming(s, {...base, sandAttackHitTaken: -.15},
    100, true, false);
  near(sandSpell, plainSpell);
});

test('冰缓地面战斗：来源装备下新怪群出生即冰缓', () => {
  // Brine Crown 受击冰缓地面来源 -> 本体常驻。
  const s = game('ranger'); equipGemAttributes(s);
  s.equipment.helmet = generateItem(s, 100, 'unique', undefined,
    undefined, 'pob/unique/helmet/The Brine Crown');
  const st = getStats(s);
  assert.ok(st.chilledGroundOnHitTakenChance > 0,
    `source ${st.chilledGroundOnHitTakenChance}`);
  assert.equal(st.enemyChilledGround, 1);
  near(st.groundChillMagnitude, .1 * (1 + (st.chillEffectPct || 0)
    + (st.nonDamagingAilmentEffect || 0)
    + (st.chilledGroundEffectPct || 0)));
  s.equipment.weapon = generateItem(s, 100, 'rare', 'weapon');
  s.running = true;
  advanceGame(s, .25);
  assert.ok(s.enemy?.hp > 0);
  assert.ok(s.enemy.chill >= .1 - 1e-9, `chill ${s.enemy.chill}`);
  assert.ok(s.enemy.chillTime > 0);
});

test('定时地面仍可创造且过期，来源常驻不受过期影响', () => {
  const s = bare();
  createGround(s, 'consecrated', 4, {});
  near(applyGroundStats(s, {}).lifeRegenPct, .06);
  s.elapsed = 5;
  assert.equal(applyGroundStats(s, {}).lifeRegenPct || 0, 0);
  near(applyGroundStats(s, {stationaryConsecrated: 1}).lifeRegenPct, .06);
});
