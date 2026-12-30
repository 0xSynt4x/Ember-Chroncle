import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMitigation, mitigateDamage, normalizeDamageParts } from '../src/combat/mitigation.mjs';

test('omitted defenses preserve existing five-part damage', () => {
  const input = { physical: 10, fire: 20, cold: 30, lightning: 40, chaos: 50 };
  const result = calculateMitigation(input);
  assert.deepEqual(result.parts, input);
  assert.equal(result.total, 150);
  assert.equal(result.reduction, 0);
  assert.equal(result.mode, 'direct');
});

test('resistance applies per elemental and chaos component', () => {
  const result = mitigateDamage({
    damageParts: { physical: 100, fire: 100, cold: 100, lightning: 100, chaos: 100 },
    defenses: { resistance: { fire: .25, cold: .5, lightning: .75, chaos: .2 } },
  });
  assert.deepEqual(result.parts, { physical: 100, fire: 75, cold: 50, lightning: 25, chaos: 80 });
  assert.equal(result.total, 330);
});

test('maximum resistance caps can differ between damage channels', () => {
  const result = mitigateDamage({
    damageParts: { fire: 100, chaos: 100 },
    defenses: {
      resistance: { fire: .9, chaos: .9 },
      resistCap: { fire: .85, chaos: .75 },
    },
  });
  assert.ok(Math.abs(result.parts.fire - 15) < 1e-9);
  assert.ok(Math.abs(result.parts.chaos - 25) < 1e-9);
});

test('penetration affects direct hits but not damage over time', () => {
  const options = {
    damageParts: { fire: 100, chaos: 100 },
    defenses: { resistance: { fire: .4, chaos: .3 } },
    penetration: { fire: .2, chaos: .1 },
  };
  const hit = mitigateDamage(options);
  const dot = mitigateDamage({ ...options, mode: 'dot' });
  assert.deepEqual(hit.parts, { physical: 0, fire: 80, cold: 0, lightning: 0, chaos: 80 });
  assert.deepEqual(dot.parts, { physical: 0, fire: 60, cold: 0, lightning: 0, chaos: 70 });
});

test('exposure lowers resistance for both hits and ongoing damage', () => {
  const options = {
    damageParts: { lightning: 100 },
    defenses: { resistance: { lightning: .5 } },
    exposure: { lightning: .2 },
  };
  assert.equal(mitigateDamage(options).parts.lightning, 70);
  assert.equal(mitigateDamage({ ...options, mode: 'dot' }).parts.lightning, 70);
});

test('physical reduction affects five-part result and armor is direct-hit mitigation', () => {
  const options = {
    damageParts: { physical: 100 },
    defenses: { physicalReduction: .3, armor: 10000 },
  };
  const hit = mitigateDamage(options);
  const dot = mitigateDamage({ ...options, mode: 'dot' });
  assert.ok(hit.parts.physical < 70);
  assert.equal(dot.parts.physical, 70);
  assert.equal(hit.reductions.physical, 1 - hit.parts.physical / 100);
});

test('resistance has no floor (original rules)', () => {
  const result = mitigateDamage({
    damageParts: { fire: 100, chaos: 100 },
    defenses: { resistance: { fire: .1, chaos: -.8 } },
    penetration: { fire: .8 },
  });
  assert.ok(Math.abs(result.parts.fire - 170) < 1e-9);
  assert.ok(Math.abs(result.parts.chaos - 180) < 1e-9);
  assert.ok(Math.abs(result.reductions.fire + .7) < 1e-9);
});

test('normalization clamps invalid or negative channels without mutation', () => {
  const input = { physical: -2, fire: 3, cold: NaN, lightning: '4', chaos: 5 };
  assert.deepEqual(normalizeDamageParts(input), { physical: 0, fire: 3, cold: 0, lightning: 0, chaos: 5 });
  assert.equal(input.physical, -2);
});
