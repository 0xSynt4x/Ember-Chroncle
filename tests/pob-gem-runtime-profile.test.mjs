import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {
  DAMAGE_BASE,
  DAMAGE_INCREMENT,
  GEM_LEVEL_DATA,
  GEM_LEVEL_SOURCE_SHA256,
} from '../src/data/gem-level-data.mjs';
import {
  POB_GEM_DEFINITIONS,
  POB_GEM_DEFINITION_SOURCE_SHA256,
} from '../src/data/pob-gem-definitions.mjs';
import {effectiveGemPhaseStatus} from '../src/skills/gem-scope.mjs';
import {
  POB_GEM_RUNTIME_PROFILE_IDS,
  pobGemRuntimeProfile,
  pobGemRuntimeProfiles,
} from '../src/skills/pob-gem-runtime-profile.mjs';

const sourceRoot = new URL('../PathOfBuilding-dev/src/Data/', import.meta.url);
const sourceFiles = new Map();

function currentRuntimeDefinitions() {
  return POB_GEM_DEFINITIONS.filter(gem => effectiveGemPhaseStatus(gem) === 'in-scope'
    && gem.roles.some(role => role === 'active' || role === 'persistent'));
}

async function sourceBlock(sourcePath, effectId) {
  if (!sourceFiles.has(sourcePath)) {
    sourceFiles.set(sourcePath, readFile(new URL(sourcePath, sourceRoot), 'utf8'));
  }
  const text = await sourceFiles.get(sourcePath);
  const start = text.indexOf('skills["' + effectId + '"] = {');
  assert.notEqual(start, -1, 'PoB skill definition exists for ' + effectId);
  const end = text.indexOf(String.fromCharCode(10) + '}', start);
  assert.notEqual(end, -1, 'PoB skill definition closes for ' + effectId);
  return text.slice(start, end);
}

function sourceWeaponTypes(block) {
  const marker = 'weaponTypes = {';
  const start = block.indexOf(marker);
  if (start < 0) return null;
  const end = block.indexOf(String.fromCharCode(10) + '\t},', start);
  assert.notEqual(end, -1, 'PoB weaponTypes table closes');
  const source = block.slice(start + marker.length, end);
  const values = [];
  for (const line of source.split(String.fromCharCode(10))) {
    const entryStart = line.indexOf('["');
    const entryEnd = line.indexOf('"]', entryStart + 2);
    if (entryStart >= 0 && entryEnd > entryStart && line.includes('= true', entryEnd)) {
      values.push(line.slice(entryStart + 2, entryEnd));
    }
  }
  assert.equal(values.length, source.split('["').length - 1, 'all PoB weaponTypes parse');
  return values;
}

test('runtime profiles expose every current in-scope active and persistent source identity', () => {
  const eligible = currentRuntimeDefinitions();
  // 578 catalog rows minus 57 phase-deferred (33 movement-discarded,
  // 6 link, 4 pact, Portal and 13 user-deferred mechanics including
  // Bodyswap of Sacrifice) minus 4 user-deferred banners/Temporal Rift
  // leaves 517 phase in-scope active/persistent gems (built transfigured
  // gems stay usable).
  assert.equal(eligible.length, 528); // trap/mine/banner wired 2026-12-27
  assert.equal(POB_GEM_RUNTIME_PROFILE_IDS.length, eligible.length);
  assert.deepEqual(POB_GEM_RUNTIME_PROFILE_IDS, eligible.map(gem => gem.id));

  for (const definition of eligible) {
    const profile = pobGemRuntimeProfile(definition.id);
    const data = GEM_LEVEL_DATA[definition.id];
    assert.ok(profile, definition.id + ' resolves');
    assert.equal(profile.id, definition.id);
    assert.equal(profile.metadataId, definition.metadataId);
    assert.equal(profile.effectId, definition.effectId);
    assert.deepEqual(profile.roles, definition.roles);
    assert.deepEqual(profile.tags, definition.tags);
    assert.deepEqual(profile.skillTypes, data.sourceSkillDefinition.skillTypes);
    assert.deepEqual(profile.sourceEvidence.sourceStatNames, data.sourceSkillDefinition.stats);
    assert.deepEqual(profile.sourceEvidence.sourceFieldStatus, data.sourceFieldStatus);
    assert.deepEqual(profile.sourceEvidence.sourceLevelRow, data.sourceLevelRows[0]);
    assert.equal(profile.sourceEvidence.gemDefinitionPath, 'PathOfBuilding-dev/src/Data/Gems.lua');
    assert.equal(profile.sourceEvidence.skillDefinitionRelativePath, data.source);
    assert.equal(profile.sourceEvidence.skillDefinitionHash,
      GEM_LEVEL_SOURCE_SHA256['PathOfBuilding-dev/src/Data/' + data.source]);
    assert.equal(profile.sourceEvidence.gemDefinitionHash,
      POB_GEM_DEFINITION_SOURCE_SHA256['PathOfBuilding-dev/src/Data/Gems.lua']);
    assert.equal(profile.consumerStatus.status, 'not-integrated');
  }
});

test('profile options reject invalid source levels and quality without changing source records', () => {
  assert.equal(pobGemRuntimeProfile('missing-gem'), null);
  assert.throws(() => pobGemRuntimeProfile('fireball', {level: 0}), RangeError);
  assert.throws(() => pobGemRuntimeProfile('fireball', {level: 41}), RangeError);
  assert.throws(() => pobGemRuntimeProfile('fireball', {quality: -1}), RangeError);
  assert.throws(() => pobGemRuntimeProfile('fireball', {quality: 2.5}), RangeError);
  assert.throws(() => pobGemRuntimeProfile('fireball', {actorLevel: 0}), RangeError);

  const requested = pobGemRuntimeProfiles({level: 2, quality: 20});
  assert.equal(requested.length, POB_GEM_RUNTIME_PROFILE_IDS.length);
  assert.ok(requested.every(profile => profile.level === 2 && profile.quality === 20));
});

test('profiles keep the complete per-level sequence, requirements, and exact source fields', () => {
  for (const definition of currentRuntimeDefinitions()) {
    const data = GEM_LEVEL_DATA[definition.id];
    const profile = pobGemRuntimeProfile(definition.id, {level: 2, quality: 17});
    assert.equal(profile.levelRequirement, data.sourceLevelRows[1].levelRequirement, definition.id);
    assert.deepEqual(profile.levelRequirements, data.requirements, definition.id + ' level requirement sequence');
    assert.deepEqual(profile.gemAttributeRequirements, data.sourceGem.requirements,
      definition.id + ' source gem attribute requirements');
    assert.equal(profile.levelSequence.length, data.sourceLevelRows.length, definition.id + ' source row count');

    for (const [index, row] of data.sourceLevelRows.entries()) {
      const sequenceRow = profile.levelSequence[index];
      assert.equal(sequenceRow.level, row.level, definition.id + ' source sequence level');
      assert.equal(sequenceRow.levelRequirement, row.levelRequirement, definition.id + ' source requirement');
      assert.deepEqual(sequenceRow.sourceValues, row.values, definition.id + ' source values');
      assert.deepEqual(sequenceRow.sourceStatValues, row.statValues, definition.id + ' source statValues');
      assert.deepEqual(sequenceRow.sourceFields, row.sourceFields, definition.id + ' source fields');
      assert.deepEqual(sequenceRow.statInterpolation, row.statInterpolation,
        definition.id + ' statInterpolation');
      assert.deepEqual(sequenceRow.qualityValues, profile.stats.quality.values,
        definition.id + ' quality merge across levels');
      assert.deepEqual(sequenceRow.constantValues, profile.stats.constant.values,
        definition.id + ' constant merge across levels');
      for (const [stat, value] of Object.entries(sequenceRow.sourceStatValues)) {
        assert.ok(Object.hasOwn(sequenceRow.resolvedLevelValues, stat), definition.id + ' retains ' + stat);
        assert.ok(Number.isFinite(sequenceRow.resolvedLevelValues[stat]), definition.id + ' resolves ' + stat);
        assert.ok(Object.hasOwn(sequenceRow.statResolutions[stat], 'sourceValue'), definition.id + ' records ' + stat);
        assert.equal(sequenceRow.statResolutions[stat].sourceValue, value, definition.id + ' raw ' + stat);
      }
    }

    assert.deepEqual(profile.stats.merged, profile.levelSequence[1].mergedValues,
      definition.id + ' selected level matches its source sequence row');
  }
});

test('weapon restrictions match the read-only PathOfBuilding-dev effect declarations', async t => {
  // The locked PoB source snapshot is local-only (not in the repo).
  if (currentRuntimeDefinitions()
    .some(definition => !existsSync(new URL(GEM_LEVEL_DATA[definition.id].source, sourceRoot)))) {
    t.skip('local PoB source snapshot not present');
    return;
  }
  for (const definition of currentRuntimeDefinitions()) {
    const profile = pobGemRuntimeProfile(definition.id);
    const block = await sourceBlock(GEM_LEVEL_DATA[definition.id].source, definition.effectId);
    const sourceTypes = sourceWeaponTypes(block);
    assert.equal(profile.weaponTypes.sourcePath, GEM_LEVEL_DATA[definition.id].source);
    if (sourceTypes) {
      assert.equal(profile.weaponTypes.status, 'present', definition.effectId);
      assert.deepEqual(profile.weaponTypes.values, sourceTypes, definition.effectId);
      assert.ok(profile.weaponTypes.sourceHash, definition.effectId + ' source hash');
    } else {
      assert.equal(profile.weaponTypes.status, 'notApplicable', definition.effectId);
      assert.match(profile.weaponTypes.reason, /does not declare weaponTypes/);
    }
  }
});

test('native damage, sequence, resource, and mechanic records preserve separate source evidence', () => {
  const profile = pobGemRuntimeProfile('fireball', {level: 1, quality: 20, actorLevel: 50});
  const data = GEM_LEVEL_DATA.fireball;
  const rawMinimum = data.sourceLevelRows[0].statValues.spell_minimum_base_fire_damage;
  const nativeBase = data.sourceSkillDefinition.baseEffectiveness.value;
  const nativeIncrement = data.sourceSkillDefinition.incrementalEffectiveness.value;
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * 49)
    * nativeBase * (1 + nativeIncrement) ** 49;
  assert.equal(profile.stats.resolvedLevelValues.spell_minimum_base_fire_damage,
    Math.round(effectiveness * rawMinimum));
  assert.deepEqual(profile.damage.hitRanges, [{
    category: 'base',
    damageType: 'fire',
    status: 'present',
    minimum: profile.stats.resolvedLevelValues.spell_minimum_base_fire_damage,
    maximum: profile.stats.resolvedLevelValues.spell_maximum_base_fire_damage,
    minimumSourceStat: 'spell_minimum_base_fire_damage',
    maximumSourceStat: 'spell_maximum_base_fire_damage',
    sourcePath: data.source,
  }]);
  assert.equal(profile.stats.quality.values['base_projectile_speed_+%'], 20); // 3.19 Fireball quality
  assert.equal(profile.stats.constant.values['base_chance_to_ignite_%'], 25);
  assert.equal(profile.stats.merged['base_projectile_speed_+%'], 20);
  assert.equal(profile.damage.addedDamageEffectiveness.value, data.sourceLevelRows[0].sourceFields.damageEffectiveness);

  const arc = pobGemRuntimeProfile('lightning', {level: 1, quality: 20});
  assert.equal(arc.stats.merged.number_of_chains, 4); // 3.19 Arc chains
  assert.deepEqual(arc.hitCounts.chains.sourceValues, [{stat: 'number_of_chains', value: 4}]);
  assert.equal(pobGemRuntimeProfile('pob-wild-strike').hitCounts.projectiles.count.value, 3);

  const elementalHit = pobGemRuntimeProfile('pob-elemental-hit');
  assert.deepEqual(elementalHit.damage.hitRanges.map(range => range.damageType).sort(),
    ['cold', 'fire', 'lightning']);
  assert.ok(elementalHit.damage.hitRanges.every(range => range.status === 'present'
    && range.minimum >= 0 && range.maximum >= range.minimum));

  const vaalFireball = pobGemRuntimeProfile('pob-vaal-fireball');
  assert.equal(vaalFireball.vaal.soulCost.status, 'present');
  assert.equal(vaalFireball.vaal.soulCost.value, 30);
  assert.equal(vaalFireball.vaal.vaalStoredUses.value, 1);
  assert.equal(vaalFireball.vaal.soulPreventionDuration.value, 4);
  assert.equal(pobGemRuntimeProfile('fireball').costs.resources.Life.status, 'notApplicable');

  const causticArrow = pobGemRuntimeProfile('poison');
  const dot = causticArrow.damage.damageOverTime.find(source =>
    source.stat === 'base_chaos_damage_to_deal_per_minute');
  assert.ok(dot);
  assert.equal(dot.value, causticArrow.stats.merged[dot.stat]);
  assert.equal(dot.unit, 'damage-per-minute');
  assert.equal(dot.damagePerSecond, dot.value / 60);
  assert.equal(causticArrow.damage.damageOverTime.some(source =>
    source.stat.endsWith('_%') || source.stat.includes('cooldown_ms')), false);

  const attack = pobGemRuntimeProfile('double');
  assert.deepEqual(attack.damage.hitRanges, []);
  assert.ok(attack.hitCounts.repeats.sourceValues.some(source =>
    source.stat === 'base_skill_number_of_additional_hits' && source.value === 1));
  assert.ok(attack.unresolvedMechanics.some(mechanic => mechanic.mechanic === 'hit-damage'));
  assert.equal(pobGemRuntimeProfile('double').weaponTypes.status, 'present');
  assert.ok(pobGemRuntimeProfile('fireball').unresolvedMechanics.some(mechanic =>
    mechanic.mechanic === 'projectile-hit-count'));
  assert.equal(pobGemRuntimeProfile('pob-detonate-dead').mechanics.corpses.status, 'present');
  assert.ok(pobGemRuntimeProfile('pob-fire-trap')); // trap/mine wired 2026-12-27
  assert.equal(pobGemRuntimeProfile('pob-cold-snap').mechanics.ground.status, 'present');
  assert.equal(pobGemRuntimeProfile('fireball').weaponTypes.status, 'notApplicable');
  assert.equal(profile.consumerStatus.status, 'not-integrated');
});
