import test from 'node:test';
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
    assert.equal(profile.phaseStatus, definition.phaseStatus, definition.id + ' phase status');
    assert.equal(profile.sourceIds.gemId, definition.id);
    assert.equal(profile.sourceIds.metadataId, definition.metadataId);
    assert.equal(profile.sourceIds.effectId, definition.effectId);
    assert.equal(profile.sourceIds.skillDefinitionPath, source.source);
    assert.deepEqual(profile.sourceSkillTypes, source.sourceSkillDefinition.skillTypes);
    assert.ok(profile.deploymentKinds.length > 0, definition.id + ' deployment kind');

    if (definition.phaseStatus === 'in-scope') {
      assert.equal(profile.runtimeProfileStatus.status, 'present', definition.id + ' runtime profile');
      for (const field of ['duration', 'countCapacity', 'cooldown', 'trigger', 'detonation']) {
        assert.ok(['present', 'sourceMissing'].includes(profile[field].status), definition.id + ' ' + field + ' status');
      }
    } else {
      assert.equal(profile.runtimeProfileStatus.status, 'phaseDeferred', definition.id + ' is not current');
      assert.equal(profile.runtimeProfileStatus.phaseStatus, definition.phaseStatus);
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
  assert.equal(fireTrap.cooldown.status, 'sourceMissing');
  assert.match(fireTrap.cooldown.reason, /No PoB skill-definition or level-row value/);

  assert.equal(pobGemDeploymentProfile('pob-support-invention'), null);
});

test('level profile exposes mine duration, cooldown, and source detonation data', () => {
  const smokeMine = pobGemDeploymentProfile('pob-smoke-mine', {level: 1});

  assert.ok(smokeMine.deploymentEvidence.some(evidence =>
    evidence.kind === 'mine' && evidence.relationship === 'direct' && evidence.sourceType === 'RemoteMined'));
  assert.equal(smokeMine.duration.status, 'present');
  assert.ok(smokeMine.duration.sourceStats.some(entry =>
    entry.stat === 'base_skill_effect_duration'
      && entry.value === 4000
      && entry.unit === 'milliseconds'
      && entry.seconds === 4));
  assert.equal(smokeMine.cooldown.status, 'present');
  assert.equal(smokeMine.cooldown.value, 5);
  assert.equal(smokeMine.detonation.status, 'sourceMissing');
  assert.ok(smokeMine.detonation.sourceStats.some(entry =>
    entry.stat === 'mine_detonates_instantly' && entry.status === 'sourceMissing'));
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
  assert.equal(trap.phaseStatus, 'in-scope');
  assert.equal(trap.runtimeProfileStatus.status, 'present');
  assert.equal(trap.duration.valuesSeconds.base_trap_duration, 4);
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
  const leapSlam = pobGemDeploymentProfile('pob-leap-slam');
  assert.equal(leapSlam.duration.status, 'sourceMissing');
  assert.equal(leapSlam.trigger.status, 'sourceMissing');
  assert.equal(leapSlam.detonation.status, 'sourceMissing');
  assert.ok(leapSlam.duration.reason);
  assert.ok(leapSlam.trigger.reason);
  assert.ok(leapSlam.detonation.reason);
});
