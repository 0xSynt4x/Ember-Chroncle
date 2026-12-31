import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_EFFECT_DEFINITIONS, castActiveEffect, expireActiveEffects,
  guardAbsorb, guardOnCooldown, resolveActiveEffect,
} from '../src/skills/active-effects.mjs';

const state = () => ({elapsed: 100, activeEffects: []});

test('Steelskin absorb cap scales per gem level and grants bleeding immunity', () => {
  const caps = [1, 5, 10, 15, 20, 21].map(level => {
    const s = state();
    return castActiveEffect(s, {id: 'a', definitionId: 'pob-quick-guard'}, level, 0, {}).absorbLeft;
  });
  assert.deepEqual(caps, [54, 145, 464, 1152, 2209, 2403]);
  assert.equal(resolveActiveEffect('pob-quick-guard', 20, 0).stats.bleedImmune, 1);
});

test('guard cooldown starts after buff, recovery and quality shorten it', () => {
  const s = state();
  const effect = castActiveEffect(s, {id: 'a', definitionId: 'pob-quick-guard'}, 20, 20,
    {durationFactor: 2, cooldownRecovery: .5});
  assert.equal(effect.until, 103); // 1.5s * 2 duration channel
  // 3s / (1 + 50% recovery + 10% quality CDR)
  assert.ok(Math.abs(effect.cooldownDuration - 3 / 1.6) < 1e-9);
  assert.equal(s.guardCooldownUntil, effect.until + effect.cooldownDuration);
  s.elapsed = 103;
  assert.ok(guardOnCooldown(s, 'pob-molten-shell'));
  s.elapsed = s.guardCooldownUntil;
  assert.ok(!guardOnCooldown(s, 'pob-molten-shell'));
});

test('depleted guard pool ends buff and starts shared cooldown then', () => {
  const s = state();
  const effect = castActiveEffect(s, {id: 'a', definitionId: 'pob-quick-guard'}, 1, 0, {});
  assert.equal(guardAbsorb(s, 1000), 1000 - 54);
  assert.equal(s.activeEffects.length, 0);
  assert.equal(s.guardCooldownUntil, 100 + effect.cooldownDuration);
});

test('Molten Shell absorbs by armour, grants armour, explodes on expiry', () => {
  const s = state();
  const effect = castActiveEffect(s, {id: 'a', definitionId: 'pob-molten-shell'}, 20, 0,
    {armour: 10000, armourPct: 0});
  assert.equal(resolveActiveEffect('pob-molten-shell', 20, 0).stats.armor, 858);
  // 20% of (10000 + 858 grant), under the 10000 cap; 75% absorbed.
  assert.ok(Math.abs(effect.absorbLeft - 2171.6) < 1e-9);
  assert.equal(guardAbsorb(s, 1000), 250);
  s.elapsed = effect.until;
  expireActiveEffects(s);
  assert.equal(s.activeEffects.length, 0);
  // 750 absorbed * 3000% reflected fire.
  assert.deepEqual(s.pendingGuardExplosions.map(e => e.amount), [22500]);
});

test('Molten Shell cap and Vaal per-hit explosion', () => {
  const s = state();
  const capped = castActiveEffect(s, {id: 'a', definitionId: 'pob-molten-shell'}, 20, 0,
    {armour: 1e9});
  assert.equal(capped.absorbLeft, 10000);
  const v = state();
  const vaal = castActiveEffect(v, {id: 'b', definitionId: 'pob-vaal-molten-shell'}, 20, 0,
    {armour: 10000});
  assert.equal(vaal.absorbPct, .39);
  assert.ok(Math.abs(guardAbsorb(v, 1000) - 610) < 1e-9);
  // 390 absorbed * 9000% reflected, immediately on the hit.
  assert.deepEqual(v.pendingGuardExplosions.map(e => e.amount), [35100]);
  assert.equal(v.activeEffects.length, 1, 'vaal shell stays up after exploding');
});

test('Immortal Call physical less scales per endurance charge consumed', () => {
  const none = resolveActiveEffect('pob-immortal-call', 20, 0);
  const three = resolveActiveEffect('pob-immortal-call', 20, 0, {enduranceCharges: 3});
  assert.ok(Math.abs(none.stats.physicalDamageTakenPct + .35) < 1e-9);
  assert.ok(Math.abs(three.stats.physicalDamageTakenPct - (-.35 - .45)) < 1e-9);
  assert.ok(Math.abs(three.stats.elementalDamageTakenPct + .34) < 1e-9);
  const s = state();
  const effect = castActiveEffect(s, {id: 'a', definitionId: 'pob-immortal-call'}, 20, 0,
    {enduranceCharges: 3});
  assert.equal(effect.enduranceCharges, 3);
  assert.ok(Math.abs((effect.until - effect.at) - 1.6) < 1e-9, 'duration +20% per charge');
});

test('Frost Shield is not a guard and starts at one stage', () => {
  assert.equal(ACTIVE_EFFECT_DEFINITIONS['pob-frost-shield'].kind, 'buff');
  const s = state();
  const steel = castActiveEffect(s, {id: 'a', definitionId: 'pob-quick-guard'}, 20, 0, {});
  assert.ok(steel);
  assert.ok(!guardOnCooldown(s, 'pob-frost-shield'));
  const frost = castActiveEffect(s, {id: 'b', definitionId: 'pob-frost-shield'}, 20, 0, {});
  assert.ok(frost, 'frost shield casts during guard cooldown');
  assert.equal(frost.stage, 1);
  assert.equal(frost.absorbLeft, 910);
  assert.equal(frost.absorbPct, .2);
  assert.equal(frost.drainRate, 730);
  assert.equal(frost.drainUntil, 101);
});
