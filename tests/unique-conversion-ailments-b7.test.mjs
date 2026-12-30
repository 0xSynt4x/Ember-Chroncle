import test from 'node:test';
import assert from 'node:assert/strict';
import {convertHit, ailmentDamageTypes, ailmentEligibleAmount,
  rollRandomElementParts, calculateAilmentRates} from '../src/combat/conversion.mjs';
import {uniqueLineStats, conditionalUniqueLineStats} from '../src/items/unique-effects.mjs';
import {inflictPlayerAilment, playerAilmentEffect, newPlayerAilments}
  from '../src/combat/player-ailments.mjs';
import {impaleStats, impaleHit, ageImpaleWither} from '../src/skills/marks.mjs';
import {incomingParts} from '../src/combat/defense.mjs';

// B7: conversion / extra-damage and ailment-specific unique lines.
// Differential: same input with and without the B7 key/line.

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('转化：元素转混沌、同向相加、gain 包完整路径喂后续 gain', () => {
  // Voltaxic Rift: 100% lightning converted to chaos.
  near(convertHit({lightningBase: 100, result: {convertLightningToChaos: 1}}).parts.chaos, 100);
  near(convertHit({lightningBase: 100, result: {}}).parts.lightning, 100);
  // Vulconus + Avatar of Fire: 50 + 50 same direction = 100% to fire, not 75%.
  const vulconus = convertHit({physicalBase: 100, result: {avatarOfFire: 1, physToFire: .5}});
  near(vulconus.parts.fire, 100);
  near(vulconus.parts.physical, 0);
  // Gain-as-extra copies carry their full path into later stages:
  // the gained fire packet feeds the fire-stage gain to chaos.
  const gain = convertHit({physicalBase: 100,
    result: {extraPhysicalAsFire: .5, extraFireAsChaos: .5}});
  near(gain.parts.fire, 50);
  near(gain.parts.chaos, 25);
  // Natural Hierarchy style chain: elemental gain base is what entered
  // the elemental stage, including converted physical.
  const chain = convertHit({physicalBase: 100,
    result: {physToFire: 1, extraFireAsChaos: .5}});
  near(chain.parts.fire, 100);
  near(chain.parts.chaos, 50);
});

test('随机元素：面板期望拆分、命中掷骰取全值、文本不产生 NaN', () => {
  // Story of the Vaal text mapping (regression: pct(m[0]) was NaN).
  assert.deepEqual(uniqueLineStats(
    '50% of Physical Damage from Hits with this Weapon is Converted to a random Element'),
    {convertPhysicalToRandomElement: .5});
  const panel = convertHit({physicalBase: 90, result: {convertPhysicalToRandomElement: .5}});
  near(panel.parts.physical, 45);
  near(panel.parts.fire, 15);
  near(panel.parts.cold, 15);
  near(panel.parts.lightning, 15);
  // Hit roll: one element at full value, others removed, total preserved.
  const result = {};
  const hit = convertHit({physicalBase: 90, result: Object.assign(result,
    {convertPhysicalToRandomElement: 1})});
  const rolled = rollRandomElementParts(
    {damageParts: hit.parts, randomElementParts: result.randomElementParts}, () => 0);
  near(rolled.parts.fire, 90);
  near(rolled.parts.cold, 0);
  near(rolled.parts.lightning, 0);
  near(rolled.factor, 1);
  // Moonbender's Wing: cold-or-lightning gain, panel halves, hit rolls one.
  assert.deepEqual(uniqueLineStats(
    "Hits with this Weapon gain 87.5% of Physical Damage as Extra Cold or Lightning Damage"),
    {extraPhysicalAsColdOrLightning: .875});
  const moonResult = {};
  const moon = convertHit({physicalBase: 100, result: Object.assign(moonResult,
    {extraPhysicalAsColdOrLightning: .875})});
  near(moon.parts.cold, 43.75);
  near(moon.parts.lightning, 43.75);
  const moonRolled = rollRandomElementParts(
    {damageParts: moon.parts, randomElementParts: moonResult.randomElementParts}, () => .99);
  near(moonRolled.parts.lightning, 87.5);
  near(moonRolled.parts.cold, 0);
});

test('武器物理额外基数只取武器本身（Doomfletch）', () => {
  const withWeapon = convertHit({physicalBase: 100,
    result: {weaponPhysAsExtraFire: .5, weaponHands: [{damage: 40}]}});
  near(withWeapon.parts.fire, 20);
  const noWeapon = convertHit({physicalBase: 100, result: {weaponPhysAsExtraFire: .5}});
  near(noWeapon.parts.fire, 0);
});

test('Deal no 限定与法术无伤害真过滤伤害包', () => {
  const starforge = convertHit({physicalBase: 100, fireBase: 50,
    result: {dealNoElemental: 1}});
  near(starforge.parts.physical, 100);
  near(starforge.parts.fire, 0);
  const alberon = convertHit({physicalBase: 100, chaosBase: 50,
    result: {dealNoNonChaos: 1}});
  near(alberon.parts.physical, 0);
  near(alberon.parts.chaos, 50);
  const gruthkul = convertHit({physicalBase: 100, skill: {tags: ['法术']},
    result: {spellDealNoDamage: 1}});
  near(Object.values(gruthkul.parts).reduce((a, v) => a + v, 0), 0);
  const attack = convertHit({physicalBase: 100, skill: {tags: ['攻击']},
    result: {spellDealNoDamage: 1}});
  near(attack.parts.physical, 100);
});

test('异常资格拓宽/收窄（Three Dragons、Zerphi、Hrimburn）', () => {
  const dragons = {coldDamageCanIgnite: 1, fireDamageCannotIgnite: 1,
    lightningDamageCanFreeze: 1, physicalDamageCanChill: 1,
    coldDamageCannotChill: 1, fireDamageCanShock: 1,
    lightningDamageCannotShock: 1};
  assert.deepEqual(ailmentDamageTypes(dragons, 'ignite'), ['cold']);
  assert.deepEqual(ailmentDamageTypes(dragons, 'chill'), ['physical']);
  assert.deepEqual(ailmentDamageTypes(dragons, 'shock'), ['fire']);
  assert.deepEqual(ailmentDamageTypes({}, 'ignite'), ['fire']);
  // Zerphi's Heart: chaos can ignite/chill/shock.
  const zerphi = {chaosDamageCanIgnite: 1, chaosDamageCanChill: 1,
    chaosDamageCanShock: 1};
  near(ailmentEligibleAmount(zerphi, 'ignite', {fire: 10, chaos: 30, physical: 5}), 40);
  near(ailmentEligibleAmount({}, 'ignite', {fire: 10, chaos: 30}), 10);
  // Cannot inflict removes the ailment entirely.
  assert.deepEqual(ailmentDamageTypes({cannotIgnite: 1}, 'ignite'), []);
  // Hrimburn: cold packet feeds the ignite rate only with the widen key.
  const rates = calculateAilmentRates({packets: [{amount: 100, path: ['cold']}],
    result: {coldDamageCanIgnite: 1, igniteChance: 1}});
  assert.ok(rates.ignite > 0);
  const noRates = calculateAilmentRates({packets: [{amount: 100, path: ['cold']}],
    result: {igniteChance: 1}});
  near(noRates.ignite, 0);
});

test('文本通道：B7 键真映射、折叠行 cut、无估数值泄漏', () => {
  assert.deepEqual(uniqueLineStats('Your Physical Damage can Chill'),
    {physicalDamageCanChill: 1});
  assert.deepEqual(uniqueLineStats('Deal no Elemental Damage'),
    {dealNoElemental: 1});
  assert.deepEqual(uniqueLineStats('100% of Lightning Damage Converted to Chaos Damage'),
    {convertLightningToChaos: 1});
  assert.deepEqual(uniqueLineStats('42.5% increased Chill Duration on Enemies'),
    {chillDurationPct: .425});
  assert.deepEqual(uniqueLineStats('Withered does not expire on Enemies Ignited by you'),
    {witherNoExpireOnIgnited: 1});
  assert.deepEqual(uniqueLineStats('100% increased Damage with Ignite inflicted on Chilled Enemies'),
    {igniteDamageVsChilledPct: 1});
  assert.deepEqual(uniqueLineStats(
    'Enemies Ignited by you have 12.5% of Physical Damage they deal converted to Fire'),
    {enemyPhysicalConvertedToFireIfIgnited: .125});
  assert.deepEqual(uniqueLineStats('Take 100 Fire Damage when you Ignite an Enemy'),
    {selfFireDamageOnIgnite: 100});
  // Folded lines are cut in the text channel (no double count).
  assert.deepEqual(uniqueLineStats(
    'Gain 30% of Cold Damage as Extra Fire Damage against Frozen Enemies'), {cut: true});
  assert.deepEqual(uniqueLineStats('You are Chilled while you are Bleeding'), {cut: true});
  // Removed estimates stay cut, never a generic substitute.
  assert.deepEqual(uniqueLineStats(
    'Melee Strike Skills deal Splash Damage to surrounding targets'), {cut: true});
  assert.deepEqual(uniqueLineStats('Hits with Prismatic Skills always Sap'), {cut: true});
  // Chalice conditional: only inside the recent-flask window.
  const line = "Gain 30% of Physical Damage as Extra Cold Damage if you've used a Sapphire Flask Recently";
  const ctx = recent => ({phase: 'live', enemy: {}, player: {ailments: {}},
    recent: () => recent, recentCount: () => 0, skillTags: [], final: null});
  assert.deepEqual(conditionalUniqueLineStats(line, ctx(true)), {extraPhysCold: .3});
  assert.deepEqual(conditionalUniqueLineStats(line, ctx(false)), {});
});

test('玩家异常：chance-to-be、免疫、Shackles 重施锁、冰缓反转', () => {
  const baseStats = {enemyAilmentChance: 0, elementalAilmentAvoidance: 0,
    igniteAvoidance: 0, freezeAvoidance: 0, chillAvoidance: 0, shockAvoidance: 0};
  const state = () => ({zoneId: 2, elapsed: 10, recent: {},
    playerAilments: newPlayerAilments()}); // lightning region -> shock
  // Outside empowered maps, chance-to-be still inflicts.
  const s1 = state();
  inflictPlayerAilment(s1, {...baseStats, chanceToBeShocked: 1}, 100, false, () => 0);
  assert.ok(s1.playerAilments.shock > 0);
  const s2 = state();
  inflictPlayerAilment(s2, baseStats, 100, false, () => 0);
  near(s2.playerAilments.shock, 0);
  // Immunity blocks it.
  const s3 = state();
  inflictPlayerAilment(s3, {...baseStats, chanceToBeShocked: 1, shockImmune: 1},
    100, false, () => 0);
  near(s3.playerAilments.shock, 0);
  // Shackles: no re-shock within the lock window, allowed after.
  const s4 = state();
  s4.recent.playershock = 9;
  inflictPlayerAilment(s4, {...baseStats, chanceToBeShocked: 1,
    cannotReapplyShockedSeconds: 3}, 100, false, () => 0);
  near(s4.playerAilments.shock, 0);
  s4.elapsed = 13;
  inflictPlayerAilment(s4, {...baseStats, chanceToBeShocked: 1,
    cannotReapplyShockedSeconds: 3}, 100, false, () => 0);
  assert.ok(s4.playerAilments.shock > 0);
  // Shock duration on you (Maligaro's Restraint style key).
  const s5 = state();
  inflictPlayerAilment(s5, {...baseStats, chanceToBeShocked: 1,
    shockDurationTakenPct: .5}, 100, false, () => 0);
  near(s5.playerAilments.shock, 3);
  // Winterweave reverses chill effect; Bloodboil reduces it.
  assert.ok(playerAilmentEffect({chillReversed: 1}, 'chill') < 0);
  near(playerAilmentEffect({}, 'chill'), .2);
  assert.ok(playerAilmentEffect({chillEffectTakenPct: -.5}, 'chill') < .2);
});

test('穿刺/枯萎：法术穿刺效果、Woespike 额外命中、Blackflame 不过期', () => {
  const s = {enemy: {impales: []}};
  const spell = impaleStats(s, {impaleEffectSpellPct: .5, skillTags: ['法术']});
  const attack = impaleStats(s, {impaleEffectSpellPct: .5, skillTags: ['攻击']});
  assert.ok(spell.strength > attack.strength);
  const less = impaleStats(s, {impaleDurationLessPct: .3});
  assert.ok(less.duration < attack.duration);
  // Woespike: melee hit keeps the strongest impale for one extra hit.
  const enemy = {impales: [{damage: 10, hits: 1, remaining: 8},
    {damage: 5, hits: 1, remaining: 8}]};
  impaleHit({enemy}, 100, {damageParts: {physical: 100},
    impaleStrongestExtraHitChance: 1}, () => 0, {melee: true});
  assert.equal(enemy.impales.length, 1);
  assert.equal(enemy.impales[0].damage, 10);
  const enemy2 = {impales: [{damage: 10, hits: 1, remaining: 8}]};
  impaleHit({enemy: enemy2}, 100, {damageParts: {physical: 100},
    impaleStrongestExtraHitChance: 1}, () => 0, {melee: false});
  assert.equal(enemy2.impales.length, 0);
  // Blackflame: withered held while the enemy is ignited.
  const held = {ailments: [{kind: 'ignite', remaining: 2, rate: 10}],
    playerWither: {stacks: 5, remaining: 1}};
  ageImpaleWither(held, .5, {witherNoExpireOnIgnited: 1});
  near(held.playerWither.remaining, 1);
  const aged = {ailments: [{kind: 'ignite', remaining: 2, rate: 10}],
    playerWither: {stacks: 5, remaining: 1}};
  ageImpaleWither(aged, .5, {});
  near(aged.playerWither.remaining, .5);
});

test('敌人物理转化承伤（Kaom/Pyroshock）：抗性吃转化后类型', () => {
  const r = {reduction: 0, fireResistance: .75, coldResistance: 0,
    lightningResistance: 0, chaosResistance: 0};
  const s = {zoneId: 0, enemy: {ailments: [{kind: 'ignite', remaining: 2, rate: 1}],
    shockTime: 0}};
  const plain = incomingParts(s, r, 100, false, false).attack;
  const converted = incomingParts(s,
    {...r, enemyPhysicalConvertedToFireIfIgnited: 1}, 100, false, false).attack;
  assert.ok(converted < plain, `${converted} !< ${plain}`);
  // Not ignited: the conditional conversion does nothing.
  const s2 = {zoneId: 0, enemy: {ailments: [], shockTime: 0}};
  near(incomingParts(s2, {...r, enemyPhysicalConvertedToFireIfIgnited: 1},
    100, false, false).attack, plain);
});
