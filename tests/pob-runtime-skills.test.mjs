import assert from 'node:assert/strict';
import test from 'node:test';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {pobRuntimeSkill, pobRuntimeVaalProfile} from '../src/skills/pob-runtime-skills.mjs';

test('Vaal runtime profile normalizes the three source-backed soul fields by level', () => {
  const raw = pobGemRuntimeProfile('pob-vaal-fireball', {level: 20});
  const normalized = pobRuntimeVaalProfile('pob-vaal-fireball', 20);

  assert.deepEqual(normalized, {
    soulCost: raw.vaal.soulCost.value,
    storedUseCapacity: raw.vaal.storedUses.value,
    soulPreventionDuration: raw.vaal.soulPreventionDuration.value,
  });
  assert.equal(Object.isFrozen(normalized), true);
  assert.equal(pobRuntimeVaalProfile('fireball'), null);
});

test('every in-scope Vaal active gem has finite cost, capacity and prevention data', () => {
  const vaalGems = POB_ACTIVE_GEMS.filter(gem => gem.vaalGem && gem.phaseStatus === 'in-scope');
  assert.ok(vaalGems.length > 0);
  // Vaal Breach is user-deferred (2026-12-25) and must not claim a profile.
  assert.equal(pobRuntimeVaalProfile('pob-vaal-breach'), null);

  for (const gem of vaalGems) {
    const profile = pobRuntimeVaalProfile(gem.id);
    assert.ok(profile, gem.id + ' should have a runtime Vaal profile');
    assert.ok(Number.isSafeInteger(profile.soulCost) && profile.soulCost > 0, gem.id + ' soul cost');
    assert.ok(Number.isSafeInteger(profile.storedUseCapacity) && profile.storedUseCapacity > 0,
      gem.id + ' stored-use capacity');
    assert.ok(Number.isFinite(profile.soulPreventionDuration) && profile.soulPreventionDuration >= 0,
      gem.id + ' soul prevention duration');
  }
});

test('Vaal active runtime shells retain their normal active-skill and Vaal tags', () => {
  const vaalFireball = pobRuntimeSkill('pob-vaal-fireball');
  const fireball = pobRuntimeSkill('fireball');

  assert.equal(vaalFireball.effects.vaal, true);
  assert.ok(vaalFireball.tags.includes('瓦尔'));
  assert.equal(fireball.effects.vaal, undefined);
  assert.ok(!fireball.tags.includes('瓦尔'));
});

test('Vaal profile queries reject levels outside imported source rows', () => {
  assert.throws(() => pobRuntimeVaalProfile('pob-vaal-fireball', 0), /within the imported source rows/);
});
