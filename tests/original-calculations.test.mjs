import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeStatValue, mergeStatValues} from '../src/core/util.mjs';
import {mitigateDamage} from '../src/combat/mitigation.mjs';
const mitigateParts=(damageParts,defenses)=>mitigateDamage({damageParts,defenses:{...defenses,resistance:{fire:defenses.fireResistance}},penetration:{fire:defenses.firePenetration||0}});
import {experienceMultiplier, effectiveMonsterLevel, gemXpForLevel} from '../src/core/systems.mjs';
import {jewelIcon} from '../src/ui/poe-icon.mjs';

test('more multiplies per source, increased sums (original rules)', () => {
  const stats = {};
  mergeStatValue(stats, 'moreDamagePct', .3);
  mergeStatValue(stats, 'moreDamagePct', .3);
  assert.ok(Math.abs((1 + stats.moreDamagePct) - 1.69) < 1e-12);
  const less = {};
  mergeStatValue(less, 'moreDamagePct', -.3);
  mergeStatValue(less, 'moreDamagePct', -.3);
  assert.ok(Math.abs((1 + less.moreDamagePct) - .49) < 1e-12);
  const inc = {};
  mergeStatValues(inc, {damagePct: .3});
  mergeStatValues(inc, {damagePct: .3});
  assert.equal(inc.damagePct, .6);
  // Per-stack line passes its linear total as one source.
  const stacks = {};
  mergeStatValue(stacks, 'moreDamagePct', .03 * 5);
  assert.ok(Math.abs(stacks.moreDamagePct - .15) < 1e-12);
});

test('player armour uses Armour/(Armour+5*hit) plus additional reduction', () => {
  const small = mitigateParts({physical: 100}, {armor: 1000, physicalReduction: .1});
  assert.ok(Math.abs(small.parts.physical - 100 * (1 - (1000 / 1500 + .1))) < 1e-9);
  const large = mitigateParts({physical: 10000}, {armor: 1000, physicalReduction: .1});
  assert.ok(Math.abs(large.parts.physical - 10000 * (1 - (1000 / 51000 + .1))) < 1e-6);
});

test('resistance has no floor and penetration stacks below -50%', () => {
  const result = mitigateParts({fire: 100}, {fireResistance: .1, firePenetration: .8});
  assert.ok(Math.abs(result.parts.fire - 170) < 1e-9);
});

test('original XP penalty: effective monster level and 95+ divisor', () => {
  assert.ok(Math.abs(effectiveMonsterLevel(83) - 77.54) < 1e-9);
  assert.ok(Math.abs(experienceMultiplier(24, 19) - .9504) < .001);
  assert.ok(experienceMultiplier(95, 83) < experienceMultiplier(94, 83));
  assert.equal(experienceMultiplier(100, 68), .01);
});

test('every gem shares one XP curve', () => {
  assert.equal(gemXpForLevel(1), 250);
  assert.equal(gemXpForLevel(2), 500);
  assert.equal(gemXpForLevel(19), 250 * 2 ** 18);
});

test('jewel variants without own icon share the base icon', () => {
  for (const id of ['grand-spectrum-crit-chance', 'witchbane', 'immutable-force',
    'stormshroud', 'replica-pacifism', 'combat-focus-viridian'])
    assert.ok(jewelIcon(id).includes("<img"), id);
});
