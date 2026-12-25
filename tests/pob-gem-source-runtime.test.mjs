import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {pobSupportRuntimeEffect, applyPobSupportSourceEffects} from '../src/skills/pob-support-runtime.mjs';
import {POB_SUPPORT_RUNTIME_PROFILES} from '../src/skills/pob-support-runtime-profiles.mjs';
import {pobSupportEligible} from '../src/skills/pob-support-eligibility.mjs';
import {pobRuntimeSkill} from '../src/skills/pob-runtime-skills.mjs';
import {canSupport, skillForId, SUPPORTS} from '../src/skills/skill-data.mjs';
import {createGame, getStats} from '../src/core/engine.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';

const inScopeSupports = POB_SUPPORT_GEMS.filter(row => row.phaseStatus === 'in-scope');

function reducerTarget() {
  return {
    damage:1, additionalProjectiles:0, areaOfEffectPct:0, attackSpeed:1, castSpeed:1,
    projectileMore:1, duration:1, lifeOnHit:0, crit:0, multi:0, igniteChance:0,
    poisonChance:0, bleedChance:0, physicalToLightning:0, coldToFire:0, physicalToFire:0,
    dotMore:1, sourceEffects:[],
    more:{physical:1,fire:1,cold:1,lightning:1,chaos:1,spell:1,melee:1},
    increased:{all:0,physical:0,projectile:0,fire:0,cold:0,lightning:0,chaos:0},
  };
}

test('all in-scope PoB supports expose source rows and a registered runtime consumer', () => {
  // 225 minus the two deferred Vaal supports, link-deferred Frigid Bond
  // and user-deferred SupportVoidstorm.
  assert.equal(inScopeSupports.length, 221);
  for (const row of inScopeSupports) {
    const projectId = row.projectSupportId ?? row.id;
    const source = GEM_LEVEL_DATA[row.id];
    const definition = SUPPORTS.find(candidate => candidate.id === projectId);
    const runtime = pobSupportRuntimeEffect(row.id, 1, 0);
    const profile = POB_SUPPORT_RUNTIME_PROFILES[projectId];

    assert.ok(source?.sourceLevelRows?.length, row.id + ' source level rows');
    assert.equal(source.sourceSkillDefinition?.support, true, row.id + ' source support flag');
    assert.ok(definition?.pob?.sourceBacked, row.id + ' project support definition');
    assert.equal(definition.pob.id, row.id, row.id + ' source identity');
    assert.ok(runtime, row.id + ' reducer input');
    assert.ok(profile, row.id + ' runtime profile');
    assert.ok(profile.runtimeConsumer.path, row.id + ' live consumer path');
    assert.ok(profile.runtimeConsumer.export, row.id + ' live consumer export');
    assert.equal(profile.qualificationConsumer.export, 'canSupport', row.id + ' eligibility consumer');
    assert.ok(profile.behaviorTests.length, row.id + ' behavior evidence');
  }
});

test('all in-scope source-backed active skills and mixed-role shells resolve through the normal stat entry point', () => {
  const activeRows = POB_ACTIVE_GEMS.filter(row => row.phaseStatus === 'in-scope'
    && (row.category === 'active' || row.category === 'support-hybrid'));
  let sourceBackedCount = 0;
  for (const [index, row] of activeRows.entries()) {
    const skill = skillForId(row.id);
    if (!skill?.pob?.sourceBacked) continue;
    sourceBackedCount++;

    const source = GEM_LEVEL_DATA[row.id];
    const state = createGame('scion', 8000 + index);
    state.level = 100;
    state.skillId = row.id;
    const stats = getStats(state);
    const damage = nativeSkillDamage(state, skill, stats);

    assert.ok(source?.sourceLevelRows?.length, row.id + ' source level rows');
    assert.equal(skill.pob.effect, row.effectId, row.id + ' source effect identity');
    assert.equal(skill.pob.source, source.source, row.id + ' source path');
    assert.equal(state.skillId, row.id, row.id + ' normal stat entry point');
    if (skill.effects?.minion?.sourceId) {
      assert.equal(skill.effects.minion.sourceId, 'summon-skeletons', row.id + ' minion source identity');
      assert.equal(skill.effects.minion.levelDataId, row.id, row.id + ' minion level data identity');
    } else {
      assert.ok(damage, row.id + ' native damage consumer');
    }
  }
  // Movement/discarded and other deferred actives left the in-scope set.
  assert.equal(sourceBackedCount, 423);
});

test('all in-scope PoB supports reach the source-backed qualification and reducer paths', () => {
  const activeSkills = POB_ACTIVE_GEMS.map(row => pobRuntimeSkill(row.id)).filter(Boolean);
  assert.ok(activeSkills.length > 0);

  for (const row of inScopeSupports) {
    const source = GEM_LEVEL_DATA[row.id];
    const definition = SUPPORTS.find(candidate => candidate.id === (row.projectSupportId ?? row.id));
    for (const skill of activeSkills) {
      const activeSource = GEM_LEVEL_DATA[skill.id].sourceSkillDefinition;
      const sourceResult = pobSupportEligible(source, activeSource.skillTypes, activeSource);
      assert.equal(canSupport(definition, skill), sourceResult, row.id + ' -> ' + skill.id);
    }
  }
});

test('the generic reducer emits one trace entry for every source level, quality and constant field', async t => {
  for (const row of inScopeSupports) {
    await t.test('PoB support ' + row.id + ' consumes its source fields through the reducer', () => {
      const source = GEM_LEVEL_DATA[row.id];
      const runtime = pobSupportRuntimeEffect(row.id, 1, 20);
      const target = reducerTarget();
      applyPobSupportSourceEffects(target, runtime);
      const expected = [
        ...Object.keys(runtime.values).map(stat => 'level:' + stat),
        ...Object.keys(runtime.qualityValues).map(stat => 'quality:' + stat),
        ...Object.keys(runtime.constantValues).map(stat => 'constant:' + stat),
      ].sort();
      const actual = target.sourceEffects[0].fields.map(field => field.sourceKind + ':' + field.stat).sort();
      assert.deepEqual(actual, expected, row.id + ' source field trace');
      assert.deepEqual(target.sourceEffects[0].flags, runtime.flags, row.id + ' source flags');
      assert.equal(target.sourceEffects[0].sourcePath, source.source, row.id + ' source path');
    });
  }
});