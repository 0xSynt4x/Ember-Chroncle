import test from 'node:test';
import {effectiveGemPhaseStatus} from '../src/skills/gem-scope.mjs';
import assert from 'node:assert/strict';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_GEM_DEFINITIONS} from '../src/data/pob-gem-definitions.mjs';
import {
  POB_DEPLOYMENT_PROFILE_CANDIDATE_IDS,
  pobGemDeploymentProfile,
} from '../src/skills/pob-deployment-profile.mjs';

const deploymentSourceTypes = new Set([
  'Trap',
  'Trapped',
  'Trappable',
  'RemoteMined',
  'Mineable',
  'SummonsTotem',
  'TotemsAreBallistae',
  'Totemable',
  'Brand',
  'CreatesMinion',
  'CreatesSentinelMinion',
]);

function expectedDeploymentCandidates() {
  return POB_GEM_DEFINITIONS.filter(definition => {
    const sourceTypes = GEM_LEVEL_DATA[definition.id]?.sourceSkillDefinition?.skillTypes ?? [];
    return definition.roles.includes('active')
      && sourceTypes.some(sourceType => deploymentSourceTypes.has(sourceType));
  });
}

test('source coverage includes every active deployment candidate and preserves phase status', () => {
  const expected = expectedDeploymentCandidates();
  assert.deepEqual(POB_DEPLOYMENT_PROFILE_CANDIDATE_IDS, expected.map(definition => definition.id));

  for (const definition of expected) {
    const source = GEM_LEVEL_DATA[definition.id];
    const profile = pobGemDeploymentProfile(definition.id);

    assert.ok(profile, definition.id + ' must have a deployment profile record');
    // Wired trap/mine/banner gems override the generated phase.
    assert.equal(profile.phaseStatus, effectiveGemPhaseStatus(definition),
      definition.id + ' phase status');
    assert.equal(profile.sourceIds.gemId, definition.id);
    assert.equal(profile.sourceIds.metadataId, definition.metadataId);
    assert.equal(profile.sourceIds.effectId, definition.effectId);
    assert.equal(profile.sourceIds.skillDefinitionPath, source.source);
    assert.deepEqual(profile.sourceSkillTypes, source.sourceSkillDefinition.skillTypes);
    assert.ok(profile.deploymentKinds.length > 0, definition.id + ' deployment kind');

    if (effectiveGemPhaseStatus(definition) === 'in-scope') {
      assert.equal(profile.runtimeProfileStatus.status, 'present', definition.id + ' runtime profile');
      for (const field of ['duration', 'countCapacity', 'cooldown', 'trigger', 'detonation']) {
        assert.ok(['present', 'sourceMissing'].includes(profile[field].status), definition.id + ' ' + field + ' status');
      }
    } else {
      assert.equal(profile.runtimeProfileStatus.status, 'phaseDeferred', definition.id + ' is not current');
      assert.equal(profile.runtimeProfileStatus.phaseStatus, effectiveGemPhaseStatus(definition));
      assert.equal(profile.duration, undefined);
      assert.equal(profile.countCapacity, undefined);
      assert.equal(profile.cooldown, undefined);
      assert.equal(profile.trigger, undefined);
      assert.equal(profile.detonation, undefined);
    }
  }
});

test('deployment kinds come from PoB skill types and distinguish direct from compatible deployment', () => {
  const fireTrap = pobGemDeploymentProfile('pob-fire-trap');
  assert.ok(fireTrap.sourceSkillTypes.includes('Trapped'));
  assert.ok(fireTrap.deploymentEvidence.some(evidence =>
    evidence.kind === 'trap' && evidence.relationship === 'direct' && evidence.sourceType === 'Trapped'));
  assert.ok(fireTrap.deploymentEvidence.some(evidence =>
    evidence.kind === 'mine' && evidence.relationship === 'deployableBy' && evidence.sourceType === 'Mineable'));
  // Trap/mine wired 2026-12-27.
  assert.equal(fireTrap.phaseStatus, 'in-scope');
  assert.equal(fireTrap.phaseReason, null);

  assert.equal(pobGemDeploymentProfile('pob-support-invention'), null);
});

test('discarded movement gems are phase-deferred in deployment profiles', () => {
  const smokeMine = pobGemDeploymentProfile('pob-smoke-mine', {level: 1});
  assert.equal(smokeMine.phaseStatus, 'deferred');
  assert.equal(smokeMine.phaseReason, 'movement-discarded'); // Smoke Mine is movement, stays discarded
  assert.equal(smokeMine.runtimeProfileStatus.status, 'phaseDeferred');
});

test('totem and summon capacity values retain their exact PoB stat keys and level values', () => {
  const ballista = pobGemDeploymentProfile('pob-siege-ballista', {level: 1});
  const skeletons = pobGemDeploymentProfile('summon', {level: 1});
  const skeletonsAtLevel20 = pobGemDeploymentProfile('summon', {level: 20});
  const ballistaCapacity = ballista.countCapacity.sourceStats.find(entry =>
    entry.stat === 'number_of_additional_totems_allowed');
  const skeletonCount = skeletons.countCapacity.sourceStats.find(entry =>
    entry.stat === 'number_of_melee_skeletons_to_summon');
  const skeletonCapacity = skeletons.countCapacity.sourceStats.find(entry =>
    entry.stat === 'base_number_of_skeletons_allowed');

  assert.equal(ballistaCapacity.status, 'present');
  assert.equal(ballistaCapacity.value, 2);
  assert.equal(skeletonCount.status, 'present');
  assert.equal(skeletonCount.value, 2);
  assert.equal(skeletonCapacity.status, 'present');
  assert.equal(skeletonCapacity.value, 5);
  assert.equal(skeletonsAtLevel20.level, 20);
  assert.equal(skeletonsAtLevel20.levelRequirement, GEM_LEVEL_DATA.summon.requirements[19]);
});

test('brand trigger and Bear Trap of Skewers follow the locked source classification', () => {
  const stormBrand = pobGemDeploymentProfile('pob-storm-brand');
  assert.ok(stormBrand.deploymentEvidence.some(evidence =>
    evidence.kind === 'brand' && evidence.relationship === 'direct' && evidence.sourceType === 'Brand'));
  assert.equal(stormBrand.trigger.status, 'present');
  assert.ok(stormBrand.trigger.sourceTypes.includes('Triggerable'));

  const trap = pobGemDeploymentProfile('pob-bear-trap-alt-x');
  assert.equal(trap.sourceIds.effectId, 'BearTrapAltX');
  // Transfigured trap variant: completion deferred, phase in scope.
  assert.equal(trap.phaseStatus, 'in-scope');
  const awakened = POB_GEM_DEFINITIONS.find(gem => gem.id === 'pob-support-awakened-added-fire-damage');
  assert.equal(awakened.phaseStatus, 'deferred');
  assert.equal(pobGemDeploymentProfile(awakened.id), null);
});

test('sentinel minion source type is registered as a summon deployment', () => {
  const heraldOfPurity = pobGemDeploymentProfile('herald-of-purity');
  assert.ok(heraldOfPurity.sourceSkillTypes.includes('CreatesSentinelMinion'));
  assert.ok(heraldOfPurity.deploymentEvidence.some(evidence =>
    evidence.kind === 'summon'
      && evidence.relationship === 'direct'
      && evidence.sourceType === 'CreatesSentinelMinion'));
});

test('absent duration and trigger data report sourceMissing explicitly', () => {
  const iceNova = pobGemDeploymentProfile('pob-ice-nova');
  assert.equal(iceNova.duration.status, 'sourceMissing');
  assert.equal(iceNova.detonation.status, 'sourceMissing');
  assert.ok(iceNova.duration.reason);
  assert.ok(iceNova.detonation.reason);
});
