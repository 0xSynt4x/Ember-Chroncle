import assert from 'node:assert/strict';
import test from 'node:test';
import {pobLinkedSupportBonuses} from '../src/skills/pob-support-runtime.mjs';
import {dotMultiplier} from '../src/combat/conversion.mjs';
import {woundAlly} from '../src/combat/allies.mjs';

const bonuses = (id, context = {}) =>
  pobLinkedSupportBonuses([{id, level: 20, quality: 20}], context);
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('areaDamageMore folds into support.damage, areaOfEffectMore into areaOfEffectPct', () => {
  const concentrated = bonuses('pob-support-concentrated-effect');
  near(concentrated.areaDamageMore, 1.39);
  near(concentrated.damage, 1.39);
  near(concentrated.areaOfEffectMore, 0.7);
  near(concentrated.areaOfEffectPct, -0.3);

  const pulverise = bonuses('pob-support-pulverise');
  near(pulverise.damage, 1.49);
  near(pulverise.areaOfEffectPct, 0.34);

  const intensify = bonuses('pob-support-intensify', {intensity: 3});
  near(intensify.damage, 1.42);
  near(intensify.areaOfEffectPct, 1.49 * 0.55 - 1);
});

test('area increased/more fold is socket-order independent', () => {
  const link = id => ({id, level: 20, quality: 0});
  const a = pobLinkedSupportBonuses(
    [link('pob-support-increased-area-of-effect'), link('pob-support-concentrated-effect')], {});
  const b = pobLinkedSupportBonuses(
    [link('pob-support-concentrated-effect'), link('pob-support-increased-area-of-effect')], {});
  near(a.areaOfEffectPct, 1.49 * 0.7 - 1);
  near(b.areaOfEffectPct, a.areaOfEffectPct);
});

test('spell cascade extra areas fold into the area pack channel', () => {
  const cascade = bonuses('pob-support-spell-cascade');
  assert.equal(cascade.cascadePerSide, 1);
  near(cascade.cascadePackAreaPct, 0.8);
  // (1 + 0.1 quality increased + 0.8 cascade) * 0.84 more - 1
  near(cascade.areaOfEffectPct, 1.9 * 0.84 - 1);
  near(cascade.damage, 0.69);
});

test('critical ailment dot multiplier folds into ailmentDotMultiplierFromCrit', () => {
  const affliction = bonuses('pob-support-critical-strike-affliction');
  near(affliction.criticalAilmentDotMultiplier, 1.08);
  near(affliction.ailmentDotMultiplierFromCrit, 1.08);
  const stats = {ailmentDotMultiplierFromCrit: affliction.ailmentDotMultiplierFromCrit};
  near(dotMultiplier(stats, 'fire', 'ignite', true), 2.08);
  near(dotMultiplier(stats, 'fire', 'ignite', false), 1);
});

test('block reduction fields fold into flat enemy-block channels', () => {
  const block = bonuses('pob-support-block-chance-reduction');
  near(block.enemyBlockReductionPct, 0.25);
  near(block.enemySpellBlockReductionPct, 0.2);
  near(block.enemyBlockOverpoweredReductionPct, 0.05);
  assert.equal(block.overpoweredDurationMs, 4000);
  near(block.block.attackReduction, 0.25);
});

test('chance fields fold into flat stats-named bonuses channels', () => {
  const impale = bonuses('pob-support-impale');
  near(impale.impaleChance, 0.6);
  near(impale.impaleEffect, 0.38);

  const maim = bonuses('pob-support-maim');
  near(maim.maimChance, 0.3);
  near(maim.maimPhysicalTakenPct, 0.1);

  const blind = bonuses('pob-support-blind');
  near(blind.blindChance, 0.1);
  near(blind.blindDurationPct, 0.58);

  const wither = bonuses('pob-support-withering-touch');
  near(wither.witherChance, 0.25);
  assert.equal(wither.witherDurationMs, 2000);
  near(wither.witherDurationPct, 0);

  const overcharge = bonuses('pob-support-overcharge');
  near(overcharge.shockChance, 0.5);
  near(overcharge.shockEffectMore, 7.9);
  near(overcharge.shockDurationPct, 0.3);

  const bonechill = bonuses('pob-support-bonechill');
  assert.equal(bonechill.bitterFrost, 1);
  near(bonechill.chillEffectPct, 0.44);

  const cruelty = bonuses('pob-support-cruelty');
  assert.equal(cruelty.crueltyOnHit, 1);
  near(cruelty.crueltyEffectPct, 0.24);
  assert.equal(cruelty.crueltyDurationMs, 4000);
  near(cruelty.hitMore, 1.24);

  const behead = bonuses('pob-support-behead');
  near(behead.beheadRefreshChance, 0.2);
  assert.equal(behead.beheadStolenDurationMs, 20000);
});

function woundHp(minionSupport, extraStats = {}) {
  const unit = {id: 1, hp: 10000, maxHp: 10000, kind: 'zombie',
    family: 'summon-zombie', armor: 0, energyShield: 0,
    resistances: {fire: 0, cold: 0, lightning: 0, chaos: 0}};
  const state = {allies: {mode: 'minion', units: [unit]},
    enemy: {hp: 1e9, maxHp: 1e9, startedAt: 0}, zoneId: 0, level: 50,
    elapsed: 10, seed: 12345, playerHp: 1000,
    charges: {enabled: false, stacks: {endurance: []}}};
  const stats = {minionSupport, minionPhysicalReduction: 0,
    minionResistance: 0, allyAura: null, ...extraStats};
  woundAlly(state, stats, 1000, unit);
  return unit.hp;
}

test('meat shield quality physical reduction and infernal fire taken settle in woundAlly', () => {
  const base = woundHp({});
  const meat = woundHp({meatShield: {physicalReductionPct: 0.5, damageTakenMore: 1}});
  const fireBase = woundHp({}, {enemyExtraAs: {fire: 1}});
  const infernal = woundHp({infernalLegion: {fireDamageTakenPct: -0.5}},
    {enemyExtraAs: {fire: 1}});
  assert.ok(base < 10000);
  assert.ok(meat > base, `meat shield should reduce physical damage: ${meat} vs ${base}`);
  assert.ok(infernal > fireBase, `infernal quality should reduce fire damage: ${infernal} vs ${fireBase}`);

  const meatBonuses = bonuses('pob-support-meat-shield');
  near(meatBonuses.minionSupport.meatShield.physicalReductionPct, 0.05);
  const infernalBonuses = bonuses('pob-support-infernal-legion');
  near(infernalBonuses.minionSupport.infernalLegion.fireDamageTakenPct, -0.2);
});

test('conversion supports gain extra on top of the 50% conversion', async () => {
  const {convertHit} = await import('../src/combat/conversion.mjs');
  // Physical to Lightning level 20: 29% of physical as extra lightning,
  // 50% converted. 100 physical -> 50 physical, 50 + 29 lightning.
  const phys = convertHit({physicalBase: 100,
    support: {physicalToLightning: .5, extraPhysLightning: .29}});
  near(phys.parts.physical, 50);
  near(phys.parts.lightning, 79);
  // Cold to Fire level 20: 29% of cold as extra fire, 50% converted.
  const cold = convertHit({coldBase: 100,
    support: {coldToFire: .5, extraColdFire: .29}});
  near(cold.parts.cold, 50);
  near(cold.parts.fire, 79);
});

test('maim taken and block reduction settle in defense', async () => {
  const {outgoing, strike} = await import('../src/combat/defense.mjs');
  const state = {elapsed: 10, seed: 7, zoneId: 0, level: 50,
    allies: {units: []}, enemy: null};
  const enemy = {hp: 1e9, maxHp: 1e9, startedAt: 0, maimUntil: 20,
    monsterMods: [], curseGems: {}};
  state.enemy = enemy;
  const plain = outgoing(state, enemy, 100, {physical: 100}, undefined, {});
  const maimed = outgoing(state, enemy, 100, {physical: 100}, undefined,
    {maimPhysicalTakenPct: .1});
  near(maimed / plain, 1.1);
  enemy.maimUntil = 0;
  const unmaimed = outgoing(state, enemy, 100, {physical: 100}, undefined,
    {maimPhysicalTakenPct: .1});
  near(unmaimed / plain, 1);
  // Overpowered is applied on hit and reduces later block chance.
  const blocked = {hp: 1e9, maxHp: 1e9, startedAt: 0, monsterMods: ['block'],
    curseGems: {}};
  state.enemy = blocked;
  strike(state, blocked, 100, {physical: 100}, undefined,
    {enemyBlockReductionPct: .25, overpoweredDurationMs: 4000});
  assert.equal(blocked.overpoweredUntil, 14);
});
