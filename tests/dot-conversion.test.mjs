import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAilmentRates, convertHit, dotMultiplier, perfectAgonyDotBonus } from '../src/combat/conversion.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const packet = (type, amount) => ({ path: [type], amount });
const attack = { tags: ['攻击'] };
const meleeAttack = { tags: ['攻击', '近战'] };
const mixedPackets = [packet('physical', 100), packet('chaos', 20), packet('fire', 50)];

test('ailment rates use eligible final damage types and bleed requires an attack', () => {
  assert.deepEqual(calculateAilmentRates(), { poison: 0, bleed: 0, ignite: 0 });
  const packets = [...mixedPackets, packet('cold', 1000), packet('lightning', 2000)];
  assert.deepEqual(calculateAilmentRates({ packets, skill: attack }), { poison: 36, bleed: 70, ignite: 45 });
  for (const tags of [[], ['法术'], ['法术', '投射物'], ['近战']]) {
    assert.deepEqual(calculateAilmentRates({ packets, skill: { tags } }), { poison: 36, bleed: 0, ignite: 45 });
  }
});

test('convertHit exposes raw post-conversion and gained packets without changing hit calculations', () => {
  const hit = convertHit({
    physicalBase: 100,
    fireBase: 20,
    skill: attack,
    support: {
      physicalToFire: .4,
      addedChaos: { min: 10, max: 10 },
      increased: { physical: .2, fire: .1, chaos: .3 },
      more: { physical: 1.5, fire: 2, chaos: 1.2, elemental: 1.1 },
    },
    result: { extraElementChaos: .5 },
    globalIncrease: 1.4,
  });
  assert.deepEqual(hit.basePackets, [
    packet('physical', 100), packet('fire', 20),
    { path: ['physical', 'fire'], amount: 40, gain: true },
    packet('chaos', 10),
    { path: ['fire', 'chaos'], amount: 10, gain: true },
    { path: ['physical', 'fire', 'chaos'], amount: 20, gain: true },
  ]);
  near(hit.parts.physical, 100 * 1.6 * 1.5);
  near(hit.parts.fire, 20 * 1.5 * 2 * 1.1 + 40 * 1.7 * 1.5 * 2 * 1.1);
  near(hit.parts.chaos, 10 * 1.7 * 1.2 + 10 * 1.8 * 2 * 1.1 * 1.2 + 20 * 2 * 1.5 * 2 * 1.1 * 1.2);
  assert.deepEqual(calculateAilmentRates({ packets: hit.basePackets, skill: attack }), { poison: 42, bleed: 70, ignite: 54 });
  assert.notStrictEqual(hit.basePackets[0], hit.packets[0]);
  assert.notStrictEqual(hit.basePackets[0].path, hit.packets[0].path);
});

test('raw ailment bases survive zero hit increases and damage suppression', () => {
  const options = { physicalBase: 100, fireBase: 50, skill: attack, support: { addedChaos: { min: 20, max: 20 } } };
  const raw = convertHit(options).basePackets;
  const zeroHit = convertHit({ ...options, globalIncrease: 0 });
  assert.deepEqual(zeroHit.packets, []);
  assert.deepEqual(zeroHit.basePackets, raw);
  assert.deepEqual(calculateAilmentRates({ packets: zeroHit.basePackets, skill: attack }), { poison: 36, bleed: 70, ignite: 45 });
  const suppressed = convertHit({ ...options, support: { ...options.support, brutality: 1 } });
  assert.deepEqual(suppressed.basePackets, raw);
  assert.deepEqual(suppressed.packets, [packet('physical', 100)]);
});

test('all applicable increases add once instead of multiplying category subtotals', () => {
  const rates = calculateAilmentRates({
    packets: mixedPackets,
    skill: attack,
    genericIncrease: .1,
    support: { increased: { all: .2, dot: .4, physical: .5, chaos: .6, fire: .7, elemental: .8, poison: .9, bleed: 1 } },
    result: { dotPct: .3, poisonPct: 1.1, bleedPct: 1.2, firePct: 1.3, elementalDamagePct: 1.4, ignitePct: 1.5 },
  });
  // Poison packets settle per path: physical packet eats physical
  // increased, chaos packet eats chaos increased, both eat poison.
  near(rates.poison, .3 * (100 * (1 + .1 + .2 + .3 + .4 + .5 + .9 + 1.1)
    + 20 * (1 + .1 + .2 + .3 + .4 + .6 + .9 + 1.1)));
  near(rates.bleed, 70 * (1 + .1 + .2 + .3 + .4 + .5 + 1 + 1.2));
  near(rates.ignite, 45 * (1 + .1 + .2 + .3 + .4 + .7 + .8 + 1.3 + 1.4 + 1.5));
});

test('hit categories, hit-only less, crit and conditional or external scaling do not enter ailment rates', () => {
  const skill = { tags: ['攻击', '近战', '法术', '投射物'], power: 20, level: 40 };
  const support = {
    increased: { attack: 10, melee: 20, spell: 30, projectile: 40 },
    more: { attack: 2, melee: 3, spell: 4, projectile: 5 },
    moreTyped: { physical: 10, chaos: 20, fire: 30 },
    projectileMore: 6, hitMore: .2, damage: 8, multi: 9, critMore: 10,
    ruthless: 1, fullLifeMore: 2, chilledMore: 3, poisonHitMorePerStack: .05,
    poisonHitStackLimit: 8, repeat: 3, repeatMultipliers: [1, 1.22, 1.44],
    speed: 4, attackSpeed: 5, castSpeed: 6, duration: 7, ailmentDuration: 8,
  };
  const result = { damagePct: 10, attackPct: 20, meleePct: 30, spellDamagePct: 40, projectilePct: 50, strength: 1000, critMulti: 10, perfectAgony: 1 };
  // Perfect Agony (3.19) does not enter the base rates: crit-multiplier
  // modifiers apply at 50% to the DoT multiplier of ailments from crits
  // only, applied by the caller. 3.19 crit multiplier has no cap, so
  // the bonus is .5 * (10 - 1.5) = 4.25 on crit ailments, 0 otherwise.
  assert.deepEqual(calculateAilmentRates({ packets: mixedPackets, skill, support, result }), { poison: 36, bleed: 70, ignite: 45 });
  assert.equal(perfectAgonyDotBonus(result), 4.25);
  assert.equal(dotMultiplier(result, 'chaos', 'poison', true), 5.25);
  assert.equal(dotMultiplier(result, 'chaos', 'poison', false), 1);
});

test('converted fire and chaos ailment modifiers follow the full conversion path', () => {
  const skill = { tags: ['攻击'], effects: { convert: { cold: 1 } } };
  const support = {
    coldToFire: 1,
    increased: { physical: 10, cold: 20, lightning: 30, fire: .2, elemental: .3, chaos: .4 },
    more: { physical: 7, cold: 11, lightning: 13, fire: 1.2, elemental: 1.3, chaos: 1.4 },
  };
  const result = { firePct: .5, elementalDamagePct: .6, extraElementChaos: .5 };
  const hit = convertHit({ physicalBase: 100, skill, support, result });
  assert.deepEqual(hit.basePackets, [
    { path: ['physical', 'cold', 'fire'], amount: 100 },
    { path: ['physical', 'cold', 'chaos'], amount: 50, gain: true },
    { path: ['physical', 'cold', 'fire', 'chaos'], amount: 50, gain: true },
  ]);
  const rates = calculateAilmentRates({ packets: hit.basePackets, skill, support, result });
  // Ignite packet path physical/cold/fire eats every visited type's
  // increased and more (support.more.physical is Melee Physical's hit
  // more and is swapped out of ignite).
  near(rates.ignite, 90 * (1 + 10 + 20 + .2 + .3 + .5 + .6) * 11 * 1.2 * 1.3);
  // Poison packets: cold/chaos and cold/fire/chaos, each with its path.
  near(rates.poison, .3 * (50 * (1 + 10 + 20 + .3 + .4 + .6) * 11 * 1.3 * 1.4
    + 50 * (1 + 10 + 20 + .2 + .3 + .4 + .5 + .6) * 11 * 1.2 * 1.3 * 1.4));
  assert.equal(rates.bleed, 0);
});

test('conversion removes source eligibility and can create poison from originally elemental damage', () => {
  const convertedCold = convertHit({ physicalBase: 100, skill: { ...attack, effects: { convert: { cold: 1 } } } });
  assert.deepEqual(calculateAilmentRates({ packets: convertedCold.basePackets, skill: attack }), { poison: 0, bleed: 0, ignite: 0 });
  const result = { elementToChaos: 1, firePct: 10, elementalDamagePct: 20 };
  const support = { increased: { fire: 30, elemental: 40, chaos: .25 }, more: { fire: 3, elemental: 4, chaos: 1.5 } };
  const convertedChaos = convertHit({ fireBase: 100, skill: attack, support, result });
  assert.deepEqual(convertedChaos.basePackets, [{ path: ['fire', 'chaos'], amount: 100 }]);
  const rates = calculateAilmentRates({ packets: convertedChaos.basePackets, skill: attack, support, result });
  // Fire -> chaos poison keeps fire/elemental increased and more.
  near(rates.poison, 30 * (1 + 30 + 40 + .25 + 10 + 20) * 3 * 4 * 1.5);
  assert.equal(rates.bleed, 0);
  assert.equal(rates.ignite, 0);
});

test('native elemental spell and added damage retain their actual types without phantom physical gains', () => {
  const skill = { tags: ['法术', '火焰', '投射物'] };
  const support = {
    physicalToFire: .4, addedChaos: { min: 5, max: 15 },
    addedCold: { min: 20, max: 40 }, addedLightning: { min: 30, max: 50 },
  };
  const hit = convertHit({ physicalBase: 80, fireBase: 20, skill, support });
  assert.deepEqual(hit.basePackets, [packet('lightning', 40), packet('cold', 30), packet('fire', 100), packet('chaos', 10)]);
  assert.deepEqual(calculateAilmentRates({ packets: hit.basePackets, skill, support }), { poison: 3, bleed: 0, ignite: 90 });
});

test('DoT, ailment, path damage type and kind More apply only in their own scope', () => {
  const support = {
    dotMore: 1.39, ailmentMore: 1.44, poisonMore: 1.19, bleedMore: 1.25, igniteMore: 1.3,
    more: { chaos: 1.4, physical: 1.5, fire: 1.6, elemental: 1.7, cold: 20, spell: 30, melee: 40 },
  };
  const rates = calculateAilmentRates({ packets: mixedPackets, skill: attack, support });
  const common = 1.39 * 1.44;
  // support.more.physical is hit-scoped (Melee Physical/Brutality);
  // poison swaps in poisonPhysicalMore (absent here = 1) instead.
  near(rates.poison, .3 * (100 + 20 * 1.4) * common * 1.19);
  near(rates.bleed, 70 * common * 1.5 * 1.25);
  near(rates.ignite, 45 * common * 1.6 * 1.7 * 1.3);
});

test('Melee Physical affects physical-path melee poison, affects bleed once, and does not affect ignite', () => {
  const support = { more: { physical: 1.49 }, poisonPhysicalMore: 1.49, bleedPhysicalMore: 1.49 };
  near(calculateAilmentRates({ packets: [packet('physical', 100)], skill: meleeAttack, support }).poison, 30 * 1.49);
  // Native chaos poison has no physical in its path: no melee physical more.
  near(calculateAilmentRates({ packets: [packet('chaos', 100)], skill: meleeAttack, support }).poison, 30);
  const rates = calculateAilmentRates({ packets: mixedPackets, skill: meleeAttack, support });
  near(rates.poison, .3 * (100 * 1.49 + 20));
  near(rates.bleed, 70 * 1.49);
  near(rates.ignite, 45);
  for (const skill of [attack, { tags: ['攻击', '投射物'] }, { tags: ['法术', '近战'] }]) {
    const other = calculateAilmentRates({ packets: mixedPackets, skill, support });
    near(other.poison, 36);
    near(other.bleed, skill.tags.includes('攻击') ? 70 : 0);
    near(other.ignite, 45);
  }
});

test('explicit melee ailment modifiers work when a partial support object has no hit physical More', () => {
  const support = { poisonPhysicalMore: 1.49, bleedPhysicalMore: 1.49 };
  const rates = calculateAilmentRates({ packets: mixedPackets, skill: meleeAttack, support });
  near(rates.poison, .3 * (100 * 1.49 + 20));
  near(rates.bleed, 70 * 1.49);
});

test('Melee Physical and Brutality physical More combine once each for bleed', () => {
  const support = {
    brutality: 1, more: { physical: 1.49 * 1.39 },
    bleedPhysicalMore: 1.49, poisonPhysicalMore: 1.49,
  };
  for (const skill of [meleeAttack, attack]) {
    const rates = calculateAilmentRates({ packets: mixedPackets, skill, support });
    near(rates.bleed, 70 * 1.39 * (skill === meleeAttack ? 1.49 : 1));
    assert.equal(rates.poison, 0);
    assert.equal(rates.ignite, 0);
  }
});

test('separate ailmentPhysicalMore excludes hit physical More and still combines the explicit melee bonus', () => {
  const support = { ailmentPhysicalMore: 1.39, bleedPhysicalMore: 1.49, more: { physical: 100 } };
  const melee = calculateAilmentRates({ packets: mixedPackets, skill: meleeAttack, support });
  const ranged = calculateAilmentRates({ packets: mixedPackets, skill: attack, support });
  near(melee.bleed, 70 * 1.39 * 1.49);
  near(ranged.bleed, 70 * 1.39);
});

test('Fortify uses its explicit ailment More once and only for melee attacks', () => {
  const support = { more: { melee: 1.19 }, meleeAilmentMore: 1.19 };
  for (const skill of [meleeAttack, attack, { tags: ['攻击', '投射物'] }, { tags: ['法术', '近战'] }]) {
    const rates = calculateAilmentRates({ packets: mixedPackets, skill, support });
    const multiplier = skill === meleeAttack ? 1.19 : 1;
    near(rates.poison, 36 * multiplier);
    near(rates.bleed, skill.tags.includes('攻击') ? 70 * multiplier : 0);
    near(rates.ignite, 45 * multiplier);
  }
});

test('Brutality, Void Manipulation and Elemental Focus forbid only their disallowed ailments', () => {
  for (const [support, expected] of [
    [{ brutality: 1 }, { poison: 0, bleed: 70, ignite: 0 }],
    [{ voidManip: 1 }, { poison: 36, bleed: 70, ignite: 0 }],
    [{ elementalFocus: 1 }, { poison: 36, bleed: 70, ignite: 0 }],
  ]) {
    assert.deepEqual(calculateAilmentRates({ packets: mixedPackets, skill: meleeAttack, support }), expected);
  }
});

test('negative increases remain additive, rates stop at zero and zero More is respected', () => {
  const reduced = calculateAilmentRates({ packets: mixedPackets, skill: attack, genericIncrease: -.5, result: { dotPct: .2 } });
  near(reduced.poison, 36 * .7);
  near(reduced.bleed, 70 * .7);
  near(reduced.ignite, 45 * .7);
  assert.deepEqual(calculateAilmentRates({ packets: mixedPackets, skill: attack, genericIncrease: -2 }), { poison: 0, bleed: 0, ignite: 0 });
  assert.deepEqual(calculateAilmentRates({ packets: mixedPackets, skill: attack, support: { dotMore: 0 } }), { poison: 0, bleed: 0, ignite: 0 });
});

test('calculation leaves raw packets and modifier inputs unchanged', () => {
  const packets = Object.freeze([Object.freeze({ path: Object.freeze(['physical', 'fire']), amount: 50, gain: true })]);
  const skill = Object.freeze({ tags: Object.freeze(['攻击', '近战']) });
  const support = Object.freeze({ increased: Object.freeze({ fire: .5 }), more: Object.freeze({ fire: 2 }) });
  const result = Object.freeze({ ignitePct: .5 });
  assert.deepEqual(calculateAilmentRates({ packets, skill, support, result }), { poison: 0, bleed: 0, ignite: 180 });
  assert.deepEqual(packets, [{ path: ['physical', 'fire'], amount: 50, gain: true }]);
});
