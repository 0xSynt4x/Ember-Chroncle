// 循环优化第3批回归：经验通道与底层计算真 bug。
import test from 'node:test';
import assert from 'node:assert/strict';
import {convertHit, resolveConversions} from '../src/combat/conversion.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

test('conversion resolves by stage, not source listing order', () => {
  // Unique convertPhysicalToCold is listed after the Cold to Fire
  // support in hitConversionModifiers; PoB conversion sequence
  // (physical -> lightning -> cold -> fire -> chaos) still feeds it.
  const viaUnique = convertHit({physicalBase: 100, skill: {tags: ['攻击']},
    support: {coldToFire: .5}, result: {convertPhysicalToCold: 1},
    globalIncrease: 1});
  assert.deepEqual(viaUnique.parts,
    {physical: 0, fire: 50, cold: 50, lightning: 0, chaos: 0});
  const viaTalent = convertHit({physicalBase: 100, skill: {tags: ['攻击']},
    support: {}, result: {physToCold: 1, coldToFire: .5},
    globalIncrease: 1});
  assert.deepEqual(viaTalent.parts, viaUnique.parts);
  const reversed = resolveConversions({parts: {physical: 100},
    conversions: [{from: 'cold', to: 'fire', amount: .5},
      {from: 'physical', to: 'cold', amount: 1}]});
  assert.equal(reversed.parts.fire, 50);
  assert.equal(reversed.parts.cold, 50);
});

test('gem experience lines do not grant character experience', () => {
  // Ashes of the Stars: gems only.
  assert.deepEqual(
    uniqueLineStats('20% increased Experience Gain of Gems'),
    {gemExperiencePct: .2});
  // Dialla's Malefaction blue sockets: settled per-socket via
  // blueXpPct, no character-experience channel.
  const dialla = uniqueLineStats(
    'Gems Socketed in Blue Sockets gain 100% increased Experience');
  assert.equal(dialla.experiencePct, undefined);
  // Supreme Truth style line stays character experience.
  assert.deepEqual(uniqueLineStats('3% increased Experience gain'),
    {experiencePct: .03});
});

test('Ashes of the Stars feeds gemExperiencePct, not experiencePct', () => {
  const s = createGame('witch', 7);
  s.level = 90;
  equipGemAttributes(s);
  const before = getStats(s);
  const def = POB_UNIQUES.find(d => d.english === 'Ashes of the Stars');
  assert.ok(def);
  s.equipment.amulet = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  const after = getStats(s);
  assert.ok(after.gemExperiencePct > 0,
    `gemExperiencePct=${after.gemExperiencePct}`);
  assert.equal(after.experiencePct, before.experiencePct);
});

test('enemyDamageTakenPct applies once in outgoing', () => {
  const s = {elapsed: 0, zoneId: 0};
  const e = {isBoss: false, hp: 1e9, maxHp: 1e9, ailments: [],
    chillTime: 0, shockTime: 0};
  const dealt = outgoing(s, e, 100, {physical: 100}, undefined,
    {enemyDamageTakenPct: .2});
  assert.equal(dealt, 120);
  const dot = outgoing(s, e, 100, null, 'ignite',
    {enemyDamageTakenPct: .2});
  assert.equal(dot, 120);
});
