import test from 'node:test';
import assert from 'node:assert/strict';
import { POB_GEM_DEFINITIONS } from '../src/data/pob-gem-definitions.mjs';
import { GEM_LEVEL_DATA } from '../src/data/gem-level-data.mjs';
import {
  POB_SUPPORT_EFFECT_PROFILES,
  POB_SUPPORT_EFFECT_PROFILE_COUNTS,
  resolvePobSupportEffectProfile,
} from '../src/skills/pob-support-effect-rules.mjs';
import {effectiveGemPhaseStatus} from '../src/skills/gem-scope.mjs';

const supportDefinitions = POB_GEM_DEFINITIONS.filter(definition => definition.roles.includes('support'));

test('coverage equation and support phase counts match source definitions', () => {
  assert.equal(POB_GEM_DEFINITIONS.length, 822);
  assert.equal(POB_SUPPORT_EFFECT_PROFILE_COUNTS.activePersistentCandidates, 559);
  assert.equal(POB_SUPPORT_EFFECT_PROFILE_COUNTS.supportCandidates, 263);
  assert.equal(POB_SUPPORT_EFFECT_PROFILE_COUNTS.baselineEquation, '822 = 559 + 263');
  // Deferred: 38 awakened + 2 Vaal supports + SupportVoidstorm
  // (2026-12-25 scope; Link wired 2026-12-26, trap/mine/banner 2026-12-27).
  // Trigger/deployment/reservation archetypes stay phase in-scope and are
  // deferred only from the completion denominator.
  assert.deepEqual(POB_SUPPORT_EFFECT_PROFILE_COUNTS.phaseStatus, {
    'in-scope': 222,
    deferred: 41,
    'user-deferred': 0,
  });
  assert.equal(Object.values(POB_SUPPORT_EFFECT_PROFILE_COUNTS.phaseStatus)
    .reduce((total, count) => total + count, 0), 263);
  assert.equal(POB_SUPPORT_EFFECT_PROFILE_COUNTS.fullyMapped
    + POB_SUPPORT_EFFECT_PROFILE_COUNTS.unresolved, 222);
});

test('every support candidate has a unique inspectable source-backed profile', () => {
  assert.equal(POB_SUPPORT_EFFECT_PROFILES.length, 263);
  assert.equal(new Set(POB_SUPPORT_EFFECT_PROFILES.map(profile => profile.id)).size, 263);
  for (const definition of supportDefinitions) {
    const profile = resolvePobSupportEffectProfile(definition.id);
    assert.equal(profile.sourceEffectId, definition.effectId);
    assert.equal(profile.phaseStatus, effectiveGemPhaseStatus(definition));
    assert.equal(profile.sourceLevelDataPath, GEM_LEVEL_DATA[definition.id]?.source ?? null);
    assert.deepEqual(profile.poeEligibilityTags, definition.tags);
    assert.ok(Array.isArray(profile.requireSkillTypes));
    assert.ok(Array.isArray(profile.excludeSkillTypes));
    assert.ok(Array.isArray(profile.addSkillTypes));
    assert.ok(profile.sourceGemDefinitionPath.includes('pob-gem-definitions.mjs'));
    assert.ok(profile.sourceLevelDataModule.includes('gem-level-data.mjs'));
    assert.ok(profile.fields.length > 0, profile.id + ' has classified source fields');
  }
});

test('each source stat, quality stat, constant and marker has a disposition', () => {
  for (const profile of POB_SUPPORT_EFFECT_PROFILES) {
    const source = GEM_LEVEL_DATA[profile.id];
    const declared = new Set(source?.sourceSkillDefinition?.stats ?? []);
    for (const row of source?.sourceLevelRows ?? []) {
      for (const statId of Object.keys(row.statValues ?? {})) declared.add(statId);
    }
    for (const statId of Object.keys(source?.qualityStats ?? {})) {
      assert.ok(profile.fields.some(field => field.sourceKind === 'quality' && field.statId === statId), profile.id + ' quality ' + statId);
    }
    for (const statId of Object.keys(source?.constantStats ?? {})) {
      assert.ok(profile.fields.some(field => field.sourceKind === 'constant' && field.statId === statId), profile.id + ' constant ' + statId);
    }
    for (const statId of declared) {
      assert.ok(profile.fields.some(field => field.statId === statId), profile.id + ' source stat ' + statId);
    }
    const sourceFlags = new Set([...(source?.sourceSkillDefinition?.baseFlags ?? []), ...(source?.constantFlags ?? [])]);
    for (const statId of sourceFlags) {
      assert.ok(profile.fields.some(field => field.sourceKind === 'flag' && field.statId === statId), profile.id + ' flag ' + statId);
    }
    for (const field of profile.fields) {
      assert.ok(['mapped', 'unsupported', 'sourceMissing', 'deferred'].includes(field.disposition.status));
      assert.ok(field.sourcePath);
      if (field.sourceKind === 'level' || field.sourceKind === 'quality' || field.sourceKind === 'constant') {
        for (const value of Object.values(field.valuesByLevel ?? {})) assert.equal(Number.isFinite(value), true);
        if (field.value !== undefined) assert.equal(Number.isFinite(field.value), true);
      }
      if (field.disposition.status === 'mapped') {
        assert.equal(field.disposition.exactSemanticMatch, true);
        assert.ok(field.disposition.target);
        assert.ok(field.disposition.enginePath.startsWith('src/'));
        assert.ok(Number.isFinite(field.disposition.scale));
      }
      if (field.disposition.status === 'unsupported' || field.disposition.status === 'sourceMissing') {
        assert.ok(field.disposition.reason, profile.id + ' explains ' + field.statId);
      }
      if (field.disposition.status === 'sourceMissing') {
        for (const level of field.disposition.missingLevels ?? []) {
          assert.equal(Object.hasOwn(field.valuesByLevel ?? {}, level), false,
            profile.id + ' has no inferred value at ' + field.statId + ' level ' + level);
        }
        if (!field.disposition.missingLevels) assert.equal(field.value, undefined);
      }
    }
  }
});

test('numeric level mappings retain source values and cite runtime destinations', () => {
  const addedFire = resolvePobSupportEffectProfile('pob-support-added-fire-damage');
  const conversion = addedFire.fields.find(field => field.statId === 'physical_damage_%_to_add_as_fire');
  assert.equal(conversion.disposition.status, 'mapped');
  assert.equal(conversion.disposition.runtimeSupportId, 'added-fire');
  assert.equal(conversion.disposition.target, 'supportBonuses.physicalToFire');
  assert.equal(conversion.valuesByLevel[1], 25);
  assert.equal(conversion.valuesByLevel[20], 39);
  assert.match(conversion.sourcePath, /sourceLevelRows/);
  assert.ok(POB_SUPPORT_EFFECT_PROFILE_COUNTS.runtimeEffectMapped > 0);
  const manaMultiplier = addedFire.fields.find(field => field.sourceKind === 'manaMultiplier');
  assert.equal(manaMultiplier.disposition.status, 'mapped');
  assert.equal(manaMultiplier.disposition.target, 'gemSupportManaMultiplier');
  assert.equal(manaMultiplier.disposition.offset, 1);
  assert.equal(manaMultiplier.valuesByLevel[1], 20);
});

test('conversion supports keep fixed conversion separate from level-scaled gained damage', () => {
  for (const [id, effect, constantStat, extraStat, target] of [
    ['pob-support-physical-to-lightning','SupportPhysicalToLightning','skill_physical_damage_%_to_convert_to_lightning','physical_damage_%_to_add_as_lightning','supportBonuses.physicalToLightning'],
    ['pob-support-cold-to-fire','SupportColdToFire','skill_cold_damage_%_to_convert_to_fire','cold_damage_%_to_add_as_fire','supportBonuses.coldToFire'],
  ]) {
    const profile = resolvePobSupportEffectProfile(id);
    assert.equal(profile.sourceEffectId, effect);
    const conversion = profile.fields.find(field => field.sourceKind === 'constant' && field.statId === constantStat);
    const extra = profile.fields.find(field => field.sourceKind === 'level' && field.statId === extraStat);
    assert.equal(conversion.disposition.status, 'mapped');
    assert.equal(conversion.disposition.target, target);
    assert.equal(conversion.value, 50);
    assert.equal(extra.disposition.status, 'mapped');
    assert.equal(extra.disposition.target, effect === 'SupportColdToFire'
      ? 'supportBonuses.extraColdFire' : 'supportBonuses.extraPhysLightning');
    assert.equal(extra.valuesByLevel[1], 10);
    assert.equal(extra.valuesByLevel[20], 29);
  }
});

test('unhandled source stats preserve explicit unsupported or sourceMissing reasons', () => {
  const unresolved = POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.profileStatus === 'unresolved');
  assert.equal(unresolved.length, POB_SUPPORT_EFFECT_PROFILE_COUNTS.unresolved);
  assert.ok(unresolved.length > 0);
  for (const profile of POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.phaseStatus === 'in-scope')) {
    for (const field of profile.fields.filter(field => field.disposition.status === 'unsupported')) {
      assert.ok(field.disposition.notApplicable, profile.id + ' ' + field.statId);
      assert.ok(['spatial', 'display', 'pvp'].includes(field.disposition.scope));
    }
  }
  for (const profile of unresolved) {
    assert.ok(profile.fields.some(field => ['unsupported', 'sourceMissing'].includes(field.disposition.status)), profile.id);
  }
  assert.throws(() => resolvePobSupportEffectProfile('not-a-support'), RangeError);
});
