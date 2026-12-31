import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {convertHit, calculateAilmentRates} from '../src/combat/conversion.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// Engine wiring for the 3.19 support audit: conversion extras, flat
// chance folds, event channels (Innervate/Ice Bite/Behead/charges),
// Archmage cost, Urgent Orders cooldown, panel conditions.
function setup(entries, classId = 'witch') {
  const s = createGame(classId, 7);
  s.level = 100;
  equipGemAttributes(s);
  const slot = entries.length > 3 ? 'body' : 'weapon';
  s.equipment[slot] = generateItem(s, 90, 'normal', slot);
  s.equipment[slot].sockets = createSocketLayout(
    Array(entries.length).fill('白'), [entries.map((_, index) => index)]);
  const instances = entries.map(([id, level = 20, quality = 0], index) => {
    const instance = createGemInstance(s, id);
    instance.level = level;
    instance.quality = quality;
    const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  s.activeGemInstanceId = instances[0].id;
  s.running = true;
  s.playerHp = getStats(s).fullLife;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10,
    monsterMods: []});
  s.mana = getStats(s).manaCap;
  return {s, instances};
}
const near = (actual, expected, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~= ${expected}`);

test('conversion extras settle on top of 50% conversion', () => {
  const phys = convertHit({physicalBase: 100,
    support: {physicalToLightning: .5, extraPhysLightning: .29}});
  near(phys.parts.physical, 50); near(phys.parts.lightning, 79);
  const cold = convertHit({coldBase: 100,
    support: {coldToFire: .5, extraColdFire: .29}});
  near(cold.parts.cold, 50); near(cold.parts.fire, 79);
});

test('ailment increased attack/area/brand channels settle', () => {
  const base = {packets: [{path: ['physical'], amount: 100}],
    skill: {tags: ['攻击', '范围', '烙印']}, result: {}};
  const plain = calculateAilmentRates({...base, support: {increased: {}}});
  const boosted = calculateAilmentRates({...base,
    support: {increased: {attack: .1, area: .2, brand: .3}}});
  near(boosted.bleed / plain.bleed, 1.6);
});

test('flat chance folds reach getStats (impale/maim/blind/wither/shock/block)', () => {
  const {s} = setup([
    ['pob-ground-slam', 20, 0],
    ['pob-support-impale', 20, 20],
    ['pob-support-block-chance-reduction', 20, 20],
  ], 'warrior');
  const stats = getStats(s);
  near(stats.impaleChance, .6);
  near(stats.enemyBlockReductionPct, .25);
  const bonuses = supportBonuses(s, stats);
  assert.ok(bonuses.increased.attack >= 0);
});

test('Archmage cost is 5% unreserved mana, added lightning 75% of cost', () => {
  const {s} = setup([
    ['fireball', 20, 0],
    ['pob-support-archmage', 20, 20],
  ]);
  const stats = getStats(s);
  // Quality 20 Archmage: 10% less mana cost.
  assert.equal(stats.manaCost, Math.ceil(stats.manaCap * .05 * .9));
  near(stats.archmageAddedLightning, stats.manaCost * .75);
  assert.ok(stats.damageParts.lightning > 0);
});

test('Urgent Orders warcry cooldown is 2s shorter', () => {
  const plain = setup([['pob-rallying-cry', 20, 0]], 'warrior');
  const urgent = setup([
    ['pob-rallying-cry', 20, 0],
    ['pob-support-urgent-orders', 20, 20],
  ], 'warrior');
  const a = getStats(plain.s).cooldown;
  const b = getStats(urgent.s).cooldown;
  assert.ok(a > 2, `base warcry cooldown ${a}`);
  near(a - b, 2, 1e-9);
});

test('Innervate shocked kill and Ice Bite frozen kill channels are folded', () => {
  const {s} = setup([
    ['fireball', 20, 0],
    ['pob-support-innervate', 20, 20],
    ['pob-support-ice-bite', 20, 20],
  ]);
  const stats = getStats(s);
  assert.equal(stats.innervateOnShockedKill, 1);
  assert.equal(stats.innervateDurationMs, 8000);
  near(stats.iceBiteFrenzyChance, .69);
  near(stats.shockChance, .2, .01);
});

test('panel full-life factor applies only at full life', () => {
  const {s} = setup([
    ['pob-molten-strike', 20, 0],
    ['pob-support-damage-on-full-life', 20, 20],
  ], 'warrior');
  s.playerHp = getStats(s).fullLife;
  const full = getStats(s);
  assert.ok(full.panelConditionFactor > 1,
    `full-life panel factor ${full.panelConditionFactor} hp=${s.playerHp} maxHp=${full.maxHp} fullLife=${full.fullLife} bonuses=${supportBonuses(s, full).fullLifeMore} layout=${full.gemLayout.mainActive}/${full.gemLayout.mainReason}`);
  s.playerHp = Math.floor(full.maxHp / 2);
  const hurt = getStats(s);
  near(hurt.panelConditionFactor, 1);
  assert.ok(full.dps > hurt.dps);
});

test('Ancestral Call spirit strikes add pack coverage, Behead folds', () => {
  const {s} = setup([
    ['pob-molten-strike', 20, 0],
    ['pob-support-ancestral-call', 20, 20],
    ['pob-support-behead', 20, 20],
  ], 'warrior');
  const stats = getStats(s);
  assert.ok((stats.packExtraMultiplier || 0) >= .5,
    `packExtra ${stats.packExtraMultiplier}`);
  assert.equal(stats.beheadStolenDurationMs, 20000);
  near(stats.beheadRefreshChance, .2);
});
