// Persistent-trigger batch (2026-12-31): Battlemage, enemy stun
// threshold channels (Earthquake has no inherent line in 3.19), and
// Tempest Shield's block-triggered lightning bolt. Values are the
// PoB v2.21.1 / gem-level-data rows; panel, live trigger and offline
// expectation share one caliber.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, enemyStunChance, enemyStunDuration,
  generateItem, getStats, makeBaseItem, offlineModelExpectedKills,
  perform, tempestShieldStats, tempestShieldTrigger,
} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {resolveActiveEffect} from '../src/skills/active-effects.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected, label) => assert.ok(
  Number.isFinite(actual)
    && Math.abs(actual - expected) < Math.max(1e-6, Math.abs(expected) * 1e-9),
  `${label}: expected ${expected}, got ${actual}`);

function character(cls = 'witch', seed = 731) {
  const s = createGame(cls, seed);
  s.level = 100;
  equipGemAttributes(s);
  perform(s, 'gem-unsocket', {slot: 'weapon', index: 0});
  const body = generateItem(s, 60, 'normal', 'body');
  s.inventory.push(body);
  assert.ok(perform(s, 'equip', {id: body.id, slot: 'body'}).ok);
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  return s;
}

function socket(s, slot, index, id, level = 20, quality = 0) {
  const instance = createGemInstance(s, id, {level, quality});
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, `${id}: ${result.message}`);
  return instance;
}

function equipShield(s) {
  const shield = makeBaseItem(s, 'Pinnacle Tower Shield', 100, 'normal');
  shield.sockets = createSocketLayout(Array(3).fill('白'), [[0, 1, 2]]);
  s.equipment.offhand = shield;
  return shield;
}

function battlemage(s) {
  s.ascendancy = 'inquisitor';
  s.ascAllocated = [19417]; // Instruments of Virtue: Battlemage
  return s;
}

test('Battlemage adds main-hand weapon damage to spells (panel typed damage)', () => {
  const s = character();
  socket(s, 'body', 0, 'fireball');
  const before = getStats(s);
  battlemage(s);
  const after = getStats(s);
  assert.equal(after.battlemage, 1);
  assert.equal(after.battlemageActive, 1);
  assert.ok(after.mainHandDamage.damage > 0);
  near(after.spellMin - (before.spellMin || 0),
    after.mainHandDamage.damage - after.mainHandDamage.physicalSpread,
    'spell physical min gains main-hand min');
  near(after.spellMax - (before.spellMax || 0),
    after.mainHandDamage.damage + after.mainHandDamage.physicalSpread,
    'spell physical max gains main-hand max');
  assert.ok(after.typedDamage > before.typedDamage);
  assert.ok(after.dps > before.dps);
});

test('Battlemage reads the main hand only: off-hand-only and dual wield', () => {
  const single = character();
  socket(single, 'body', 0, 'fireball');
  battlemage(single);
  const singleStats = getStats(single);

  const dual = character();
  socket(dual, 'body', 0, 'fireball');
  dual.equipment.offhand = makeBaseItem(dual, 'Rusted Hatchet', 100, 'normal');
  battlemage(dual);
  const dualStats = getStats(dual);
  near(dualStats.spellMin, singleStats.spellMin, 'dual wield spell min is main hand only');
  near(dualStats.spellMax, singleStats.spellMax, 'dual wield spell max is main hand only');

  const offHandOnly = character();
  socket(offHandOnly, 'body', 0, 'fireball');
  offHandOnly.equipment.offhand = offHandOnly.equipment.weapon;
  offHandOnly.equipment.weapon = null;
  const before = getStats(offHandOnly);
  battlemage(offHandOnly);
  const after = getStats(offHandOnly);
  assert.equal(after.mainHandDamage, undefined);
  assert.equal(after.battlemageActive, undefined);
  near(after.typedDamage, before.typedDamage, 'off-hand-only weapon grants no Battlemage damage');
});

test('Battlemage includes per-10-attribute main-hand weapon damage', () => {
  const s = character();
  socket(s, 'body', 0, 'fireball');
  const weapon = makeBaseItem(s, 'Rusted Hatchet', 100, 'normal');
  weapon.rarity = 'rare';
  weapon.influences = ['hunter'];
  const modifier = makePobMod(
    weapon, 'AddedFireDamagePerStrengthInfluence1', () => .999999);
  assert.ok(modifier);
  weapon.prefixes.push(modifier);
  s.equipment.weapon = weapon;
  battlemage(s);

  const baseline = structuredClone(s);
  baseline.equipment.weapon.prefixes = [];
  const before = getStats(baseline);
  const after = getStats(s);
  const steps = Math.floor(after.strength / 10);
  assert.ok(steps > 0);
  near(after.spellFireMin - (before.spellFireMin || 0),
    steps * modifier.values[0], 'Battlemage fire min per 10 Strength');
  near(after.spellFireMax - (before.spellFireMax || 0),
    steps * modifier.values[1], 'Battlemage fire max per 10 Strength');
  assert.ok(after.typedDamage > before.typedDamage);
});

test('Battlemage does not add spell damage to attack skills', () => {
  const s = character('warrior');
  socket(s, 'body', 0, 'heavy');
  battlemage(s);
  const stats = getStats(s);
  assert.equal(stats.battlemage, 1);
  assert.equal(stats.battlemageActive, undefined);
  assert.equal(stats.mainHandDamage, undefined);
});

test('inherent stun threshold lines come from 3.19 gem data; Earthquake has none', () => {
  const cases = [
    ['pob-earthquake', 0, 0],
    ['pob-ground-slam', .25, 0],
    ['heavy', .25, 0],
    ['pob-vaal-ground-slam', .25, 2],
  ];
  for (const [id, threshold, duration] of cases) {
    const s = character('warrior');
    socket(s, 'body', 0, id);
    const stats = getStats(s);
    near(stats.skillStunThresholdReduction, threshold, `${id} threshold reduction`);
    near(stats.skillStunDurationPct, duration, `${id} stun duration`);
  }

  const quality = character('warrior');
  socket(quality, 'body', 0, 'pob-ground-slam', 20, 20);
  near(getStats(quality).skillStunDurationPct, .2,
    'Ground Slam quality stun duration 1%/point');
});

test('Stun support and Seismic Cry feed the same threshold pool Earthquake rolls', () => {
  const s = character('warrior');
  socket(s, 'body', 0, 'pob-earthquake');
  socket(s, 'body', 1, 'pob-support-stun', 20, 20);
  const stats = getStats(s);
  const support = supportBonuses(s, stats);
  near(support.stun.thresholdReduction, .49, 'Stun Support lv20 threshold reduction');
  near(support.stun.durationPct, .3, 'Stun Support quality stun duration');

  near(resolveActiveEffect('pob-seismic-cry', 20, 0, {power: 10})
    .stats.stunThresholdReduction, .1, 'Seismic Cry power 10');
  near(resolveActiveEffect('pob-seismic-cry', 20, 0, {power: 20})
    .stats.stunThresholdReduction, .2, 'Seismic Cry power 20');

  near(enemyStunChance(1000, 10000, 0), .2, 'stun chance base');
  near(enemyStunChance(1000, 10000, .25), .2 / .75, 'stun chance Ground Slam pool');
  near(enemyStunChance(1000, 10000, .49), .2 / .51, 'stun chance Stun Support pool');
  near(enemyStunDuration(
    {stunDuration: .5, skillStunDurationPct: .2},
    {stun: {durationPct: .3}}, false),
  .35 * 2, 'stun duration pool');
});

function tempestState({withTempest = true, shield = true} = {}) {
  const s = character('witch', 733);
  if (shield) equipShield(s);
  socket(s, 'body', 0, 'fireball');
  if (withTempest) socket(s, 'offhand', 0, 'pob-tempest-shield', 20, 20);
  return s;
}

test('Tempest Shield: spell block, shock immunity, quality shock, panel trigger DPS', () => {
  const s = tempestState();
  const stats = getStats(s);
  near(stats.spellBlock, .25, 'Tempest Shield lv20 spell block');
  assert.equal(stats.shockImmune, 1);
  near(stats.tempestShockChance, .2, 'Tempest Shield quality shock chance');
  assert.ok(stats.triggerDps > 0);
  assert.ok(stats.tempestShieldHit > 0);
  assert.ok(stats.tempestShieldBlocksPerSecond > 0);
  near(stats.combinedDps, stats.dps + stats.dotDps + stats.triggerDps,
    'combined DPS includes trigger expectation');

  const tempest = tempestShieldStats(s);
  assert.ok(tempest);
  near(tempest.stats.critChance, .06, 'Tempest Shield base crit');
  near(tempest.stats.sourceSkillStats.spell_minimum_base_lightning_damage,
    896, 'Tempest Shield lv20 lightning min');
  near(tempest.stats.sourceSkillStats.spell_maximum_base_lightning_damage,
    2688, 'Tempest Shield lv20 lightning max');
  assert.ok(tempest.stats.averageHit > 0);
  near(stats.tempestShieldHit, tempest.stats.averageHit,
    'panel bolt hit is the bolt context average hit');
});

test('Tempest Shield requires a shield and does not trigger without one', () => {
  const s = character('witch', 734);
  equipShield(s);
  socket(s, 'body', 0, 'fireball');
  socket(s, 'body', 1, 'pob-tempest-shield', 20, 20);
  assert.ok(getStats(s).triggerDps > 0);

  s.equipment.offhand = null;
  const paused = getStats(s);
  assert.equal(paused.triggerDps, 0);
  near(paused.spellBlock, 0, 'no shield, no spell block');
  assert.equal(paused.shockImmune, undefined);
  assert.equal(tempestShieldStats(s), null);

  s.running = true;
  advanceGame(s, 1);
  s.enemy.hp = s.enemy.maxHp = 1e12;
  const hp = s.enemy.hp;
  assert.equal(tempestShieldTrigger(s, () => ({})), 0);
  assert.equal(s.enemy.hp, hp);
});

test('Tempest Shield bolt hits the attacker and chains once into a pack only', () => {
  const s = tempestState();
  s.running = true;
  advanceGame(s, 1);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, shock: 0, shockTime: 0, stun: 0});
  s.enemy.pack = {alive: 1, total: 1};
  s.seed = 123456789;
  const singleEvents = [];
  const single = tempestShieldTrigger(s, (enemy, kind, amount) => {
    singleEvents.push({kind, amount});
    return {};
  });
  assert.ok(single > 0);
  assert.equal(singleEvents.length, 1);
  near(1e9 - s.enemy.hp, single, 'single-target bolt damage');

  Object.assign(s.enemy, {hp: 1e9, shock: 0, shockTime: 0, stun: 0});
  s.enemy.pack = {alive: 3, total: 3};
  s.seed = 123456789;
  const packEvents = [];
  const pack = tempestShieldTrigger(s, (enemy, kind, amount) => {
    packEvents.push({kind, amount});
    return {};
  });
  assert.equal(packEvents.length, 2, 'primary hit plus one chain');
  near(pack, single * 2, 'chain hit repeats the primary bolt into the pack');
  near(1e9 - s.enemy.hp, pack, 'pack bolt damage');
});

test('Tempest Shield linked supports raise the bolt context', () => {
  const plain = tempestState();
  const plainHit = tempestShieldStats(plain).stats.averageHit;

  const supported = tempestState();
  socket(supported, 'offhand', 1, 'pob-support-added-lightning-damage');
  const supportedHit = tempestShieldStats(supported).stats.averageHit;
  assert.ok(supportedHit > plainHit,
    `Added Lightning support raises bolt hit (${plainHit} -> ${supportedHit})`);
  assert.ok(getStats(supported).triggerDps > getStats(plain).triggerDps);
});

test('offline expectation includes Tempest Shield trigger DPS', () => {
  const without = tempestState({withTempest: false});
  without.running = true;
  const withTempest = tempestState();
  withTempest.running = true;
  assert.equal(getStats(without).triggerDps, 0);
  assert.ok(getStats(withTempest).triggerDps > 0);
  assert.ok(
    offlineModelExpectedKills(withTempest, 3600)
      > offlineModelExpectedKills(without, 3600),
    'offline model prices the block-trigger bolt beside main DPS');
});
