import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';
import {POB_PERSISTENT_AURA_GEMS, POB_PERSISTENT_EFFECT_GEMS, readPobPersistentSourceValue, resolvePersistentDeployment} from '../src/skills/pob-persistent-effect-rules.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {pobGemDeploymentProfile} from '../src/skills/pob-deployment-profile.mjs';
import {isGemAvailable} from '../src/skills/gem-instances.mjs';
import {POB_SUPPORT_RUNTIME_PROFILES, POB_SUPPORT_CONSUMERS} from '../src/skills/pob-support-runtime-profiles.mjs';
import {POB_SUPPORT_EFFECT_PROFILES} from '../src/skills/pob-support-effect-rules.mjs';
import {SKILLS, SUPPORTS, skillForId} from '../src/skills/skill-data.mjs';
import {classifyGemScope, COMPLETION_STATUSES} from '../src/skills/gem-scope.mjs';
import {POB_ACTIVE_DAMAGE_REGISTRY} from '../src/skills/pob-active-damage.mjs';
import {isVaalBuffGem, resolveVaalBuff} from '../src/skills/vaal-buffs.mjs';
import {isActiveEffectGem, resolveActiveEffect} from '../src/skills/active-effects.mjs';
import {ANCESTRAL_TOTEMS} from '../src/skills/ancestral-totems.mjs';
import {ONSLAUGHT_SUPPORT_ID,ONSLAUGHT_SUPPORT_DEFINITION} from '../src/skills/restored-319-gems.mjs';
import {gem319Key,gem319ByKey,gem319Rows,gem319Summary} from './gem-319-audit.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const baselinePath = resolve(root, 'work/skill-gem-coverage-baseline.json');
const persistentAuditPath = resolve(root, 'work/pob-persistent-gem-runtime-audit.json');
const outputPath = resolve(root, 'work/skill-gem-coverage-matrix.json');
const checkOnly = process.argv.includes('--check');
const verifySnapshot = process.argv.includes('--verify-snapshot');
const [baselineText, persistentAuditText] = await Promise.all([
  readFile(baselinePath, 'utf8'),
  readFile(persistentAuditPath, 'utf8'),
]);
const baseline = JSON.parse(baselineText);
const persistentAudit = JSON.parse(persistentAuditText);

const persistentByEffect = new Map(persistentAudit.entries.map(row => [row.effectId, row]));
const activeByEffect = new Map(POB_ACTIVE_GEMS.map(gem => [gem.effectId, gem]));
const supportByMetadataId = new Map(POB_SUPPORT_GEMS.map(gem => [gem.metadataId, gem]));
const skillsById = new Map(SKILLS.map(skill => [skill.id, skill]));
const supportsById = new Map(SUPPORTS.map(support => [support.id, support]));
const supportEffectsById = new Map(POB_SUPPORT_EFFECT_PROFILES.map(profile => [profile.sourceEffectId, profile]));
const persistentById = new Map(POB_PERSISTENT_EFFECT_GEMS.map(gem => [gem.id, gem]));
const minionByEffect = new Map(MINION_GEM_DATA.map(gem => [gem.grantedEffect, gem]));
const adapterById = new Map(Object.entries(POB_ACTIVE_ADAPTERS));
const damageByEffect = new Map(Object.values(POB_ACTIVE_DAMAGE_REGISTRY).map(row => [row.effectId, row]));
const automaticSkillByEffect = new Map(SKILLS
  .filter(skill => skill.pob?.effect && skill.effects?.automaticUse)
  .map(skill => [skill.pob.effect, skill]));
const userDeferredNames = new Set(['war banner', 'dread banner', 'defiance banner', 'temporal rift']);

// These cases assert specific gameplay outputs for the given row, including cases inside shared tests.
const linkedSupportCases = new Map();
function linkCases(path, testName, assertionType, targetsById) {
  for (const [id, targets] of Object.entries(targetsById)) {
    if (!linkedSupportCases.has(id)) linkedSupportCases.set(id, []);
    linkedSupportCases.get(id).push({path, testName, assertionType, targets});
  }
}
linkCases('support-fidelity.test.mjs', 'all level 1-20 more/increased rows stay in their typed channels',
  'Checks each named support’s actual linked stat at all twenty source levels.', {
    controlled: ['supportBonuses.more.spell'], brutality: ['supportBonuses.more.physical'],
    'elemental-focus': ['supportBonuses.more.elemental'], 'swift-affliction': ['supportBonuses.dotMore'],
    'melee-physical': ['supportBonuses.more.physical'],
    'bleed-support': ['supportBonuses.bleedMore'], echo: ['supportBonuses.speed'],
    multistrike: ['supportBonuses.speed', 'supportBonuses.repeatMultipliers'], culling: ['supportBonuses.increased.all'],
  });
linkCases('support-fidelity.test.mjs', 'point-damage gem level rows use the exact CalcTools effectiveness curve',
  'Compares both weapon or spell support damage endpoints with the PoB effectiveness curve at every level.', {
    'added-cold': ['supportBonuses.addedCold.min', 'supportBonuses.addedCold.max'],
    'added-lightning': ['supportBonuses.addedLightning.min', 'supportBonuses.addedLightning.max'],
    'poison-support': ['supportBonuses.addedChaos.min', 'supportBonuses.addedChaos.max'],
  });
linkCases('support-fidelity.test.mjs', 'typed damage channels and restrictions match the local PoB support definitions',
  'Asserts that linked Added Fire consumes the source fraction in its fire channel.', { 'added-fire': ['supportBonuses.physicalToFire'] });
linkCases('support-fidelity.test.mjs', 'ailment, duration, culling and fortify channels use independent fields',
  'Checks this linked support’s own combat channel.', {fortify: ['supportBonuses.more.melee'],
    'deadly-ailments': ['supportBonuses.ailmentMore']});
linkCases('support-catalog.test.mjs', 'PoB minion supports use isolated minion fields, original rows and summon-only links',
  'Checks each named support’s numeric linked minion outputs and isolation from the player.', {
    'minion-damage': ['supportBonuses.minionSupport.damageMore', 'supportBonuses.minionSupport.damagePct', 'supportBonuses.minionSupport.lifeMore'],
    'minion-life': ['supportBonuses.minionSupport.lifeMore', 'supportBonuses.minionSupport.lifePct'],
    'minion-speed': ['supportBonuses.minionSupport.movementSpeed', 'supportBonuses.minionSupport.attackSpeed', 'supportBonuses.minionSupport.castSpeed'],
    'elemental-army': ['supportBonuses.minionSupport.elementalResistance', 'supportBonuses.minionSupport.maximumElementalResistance', 'supportBonuses.minionSupport.elementalDamageMore', 'supportBonuses.minionSupport.exposureOnHitChance'],
    'summon-phantasm': ['supportBonuses.minionSupport.phantasm.killChance', 'supportBonuses.minionSupport.phantasm.limit', 'supportBonuses.minionSupport.phantasm.durationMs', 'supportBonuses.minionSupport.phantasm.rareUniqueHitChance', 'supportBonuses.minionSupport.phantasm.physicalDamageMinPerActive', 'supportBonuses.minionSupport.phantasm.physicalDamageMaxPerActive'],
    'feeding-frenzy': ['supportBonuses.minionSupport.feedingFrenzy.chanceOnHit', 'supportBonuses.minionSupport.feedingFrenzy.durationMs', 'supportBonuses.minionSupport.movementSpeed'],
    predator: ['supportBonuses.minionSupport.predator.focusedTargetDamageMore', 'supportBonuses.minionSupport.damageMore', 'supportBonuses.minionSupport.damagePct'],
    'meat-shield': ['supportBonuses.minionSupport.meatShield.damageTakenMore', 'supportBonuses.minionSupport.meatShield.nearbyDamageMore', 'supportBonuses.minionSupport.meatShield.tauntChance', 'supportBonuses.minionSupport.movementSpeed'],
    'infernal-legion': ['supportBonuses.minionSupport.infernalLegion.areaFireDamagePerSecond', 'supportBonuses.minionSupport.infernalLegion.burningRadiusBonus', 'supportBonuses.minionSupport.infernalLegion.selfBurnLifePerSecond', 'supportBonuses.minionSupport.damagePct'],
    'fresh-meat': ['supportBonuses.minionSupport.freshMeat.criticalStrikeChancePctPoints', 'supportBonuses.minionSupport.freshMeat.criticalStrikeMultiplierPct', 'supportBonuses.minionSupport.freshMeat.durationPctOfSummonDuration', 'supportBonuses.minionSupport.freshMeat.maxDurationMs', 'supportBonuses.minionSupport.criticalStrikeChancePct'],
  });
linkCases('support-catalog.test.mjs', 'conversion, added chaos and damage supports use original rows at level 1 and 20',
  'Checks the actual linked source-level output into the named bonus channel.', {
    'added-chaos': ['supportBonuses.addedChaos.max'], 'void-manip': ['supportBonuses.more.chaos'],
    'crit-damage': ['supportBonuses.multi'], 'faster-casting': ['supportBonuses.castSpeed'],
  });
linkCases('support-catalog.test.mjs', 'ailment supports use original rows',
  'Checks each named support’s source-level effect in linked combat stats.', {
    'burning-damage': ['supportBonuses.igniteMore'], 'unbound-ailments': ['supportBonuses.ailmentMore', 'supportBonuses.ailmentDuration'],
    'vile-toxins': ['supportBonuses.poisonMore', 'supportBonuses.poisonHitStackLimit'], hypothermia: ['supportBonuses.chilledMore'],
  });
linkCases('pob-combustion.test.mjs', 'Combustion fixed ignite chance and fire resistance debuff are imported from PoB',
  'Compares the linked support’s ignite and enemy resistance effects to their source values.', {
    combustion: ['supportBonuses.igniteChance', 'supportBonuses.combustionFireResist'],
  });
linkCases('support-catalog.test.mjs', 'Divine Sentinel uses PoB levels, its six aura options, and minion skill compatibility',
  'Asserts linked minion area and maximum life values at the skill’s source level and quality.', {
    'divine-sentinel': ['supportBonuses.minionSupport.divineSentinel.areaOfEffectPct', 'supportBonuses.minionSupport.lifePct'],
  });
linkCases('support-catalog.test.mjs', 'duration supports use original rows',
  'Checks linked action duration and damage against the Less Duration level rows.', {
    'less-duration': ['supportBonuses.duration', 'supportBonuses.damage'],
  });
for (const [id, testName, target] of [
  ['force', '强击 = Ruthless: every third melee hit gains the original More', 'ruthless'],
  ['haste', '迅捷 = Faster Attacks: attack speed only, original rows', 'attackSpeed'],
  ['precision', '精准 = Increased Critical Strikes: +2% base crit, +60%..117% increased crit, +1% per quality', 'crit'],
  ['guard', '坚守 = Life Gain on Hit: flat life per hit, 6..44', 'lifeOnHit'],
  ['leech', '汲取 = Damage on Full Life: More damage while at full life', 'fullLifeMore'],
  ['projectiles', '投射增幅 = Faster Projectiles: increased projectile damage and speed', 'projectileMore'],
  ['more-duration', 'duration supports use original rows', 'duration'],
]) {
  linkCases('support-catalog.test.mjs', testName, 'Asserts the named support changes the linked stat using source levels.',
    {[id]: ['supportBonuses.' + target]});
}
const offeringTest = 'Offerings auto-use through the normal action clock, consume a corpse and save temporary PoB buffs';
const automaticActionCases = new Map([
  ['flesh-offering', {fields: ['attack_speed_+%_granted_from_skill', 'cast_speed_+%_granted_from_skill', 'base_movement_velocity_+%'], target: 'minion speed buff', testName: offeringTest}],
  ['bone-offering', {fields: ['monster_base_block_%', 'base_spell_block_%'], target: 'minion block buff', testName: offeringTest}],
  ['spirit-offering', {fields: ['spirit_offering_critical_strike_chance_+%', 'spirit_offering_critical_strike_multiplier_+'], target: 'minion critical strike buff', testName: offeringTest}],
  ['dark-pact', {fields: ['skeletal_chains_aoe_%_health_dealt_as_chaos_damage', 'number_of_chains'], target: 'skeleton life sacrifice and chaos hit chain', testName: 'Dark Pact uses active skeleton life and follows PoB chains against one idle target'}],
]);
const deploymentCases = new Map([
  ['pob-fire-trap', {kind: 'trap', durationStat: 'base_trap_duration', testName: 'a PoB Fire Trap applies source hit and burning, detonates, and preserves deployment identity'}],
  ['pob-storm-brand', {kind: 'brand', durationStat: 'base_skill_effect_duration', testName: 'a PoB brand keeps its source-backed lifetime and schedules repeated single-target actions'}],
]);
const persistentReservationCases = new Set([
  'pob-arctic-armour', 'pob-herald-of-ash', 'pob-herald-of-ice', 'pob-herald-of-thunder', 'pob-blood-and-sand',
  'pob-flesh-and-stone', 'pob-pride', 'pob-petrified-blood', 'pob-tempest-shield', 'pob-mana-infused-staff',
]);

// Ancestral Warchief/Protector restored from 3.19 (user decision
// 2026-12-28): absent from the PoB snapshot baseline, appended as
// source rows in the same shape so the denominator counts them.
const ancestralRows = Object.values(ANCESTRAL_TOTEMS).map(totem => ({
  id: totem.id, metadataId: totem.metadataId, name: totem.englishName,
  effect: totem.effectId, tags: totem.gemTags, roles: ['active'],
  variantTypes: ['base'], phaseStatus: 'in-scope',
  phaseReason: 'current-phase', completionStatus: 'in-scope',
  completionReason: 'current-phase', completionEligible: true,
  vaal: totem.id.includes('vaal-'), category: 'active', source: 'PoB v2.21.1 (3.19)',
  skillTypes: totem.skillTypes, projectId: totem.id, levelTable: true,
  sourceLevelTable: {status: 'sourcePresent', levelCount: 20},
  coverage: 'configured',
}));
const onslaughtSource=gem319Rows.find(row=>row.name==='Onslaught');
const onslaughtRows=[{id:ONSLAUGHT_SUPPORT_ID,projectId:ONSLAUGHT_SUPPORT_ID,
  metadataId:onslaughtSource.metadataId,name:'Onslaught',effect:onslaughtSource.effectId,
  tags:onslaughtSource.tags,roles:['support'],variantTypes:['base'],
  category:'support',source:'PoB v2.21.1 Skills/sup_dex.lua',
  skillTypes:onslaughtSource.skillTypes,vaal:false,levelTable:true,
  sourceLevelTable:{status:'sourcePresent',levelCount:40}}];
const buildRow = (sourceRow, sourceIndex) => {
  const activeGem = activeByEffect.get(sourceRow.effect) ?? null;
  const supportGem = supportByMetadataId.get(sourceRow.metadataId) ?? null;
  const persistentSource = persistentByEffect.get(sourceRow.effect) ?? null;
  const projectId = sourceRow.projectId ?? persistentSource?.id ?? activeGem?.id ?? supportGem?.id ?? 'pob-' + slug(sourceRow.effect);
  const skill = skillsById.get(projectId) ?? null;
  const activeRuntimeSkill = skillForId(projectId);
  const support = supportsById.get(projectId) ?? null;
  const persistentRule = persistentById.get(projectId) ?? null;
  const minion = minionByEffect.get(sourceRow.effect) ?? null;
  const adapter = adapterById.get(projectId) ?? null;
  const automaticSkill = automaticSkillByEffect.get(sourceRow.effect) ?? null;
  const damageSource = damageByEffect.get(sourceRow.effect) ?? null;
  const category = sourceRow.category;
  const phase = phaseStatus(sourceRow);
  const original319 = gem319ByKey.get(gem319Key(sourceRow.name,sourceRow.tags?.includes('support')));
  const catalogRequirements = original319?.requirements ?? supportGem?.sourceFields.requirements ?? activeGem?.requirements
    ?? (ANCESTRAL_TOTEMS[projectId] ? {strength: 100, dexterity: 0, intelligence: 0} : null);
  const levelData = GEM_LEVEL_DATA[projectId]
    ?? (ANCESTRAL_TOTEMS[projectId] ? {
      effect: ANCESTRAL_TOTEMS[projectId].effectId,
      sourceGem: {metadataId: ANCESTRAL_TOTEMS[projectId].metadataId},
      sourceLevelRows: ANCESTRAL_TOTEMS[projectId].levels,
      levelRows: ANCESTRAL_TOTEMS[projectId].levels,
    } : null);
  const supportEffectProfile = supportGem ? supportEffectsById.get(sourceRow.effect) ?? null : null;
  const runtimeProfile = resolveRuntimeProfile({
    sourceRow, projectId, phase, levelData, supportGem, support, supportEffectProfile,
    persistentSource, persistentRule, minion, adapter, automaticSkill, activeRuntimeSkill, damageSource,
  });
  const tests = runtimeProfile?.behaviorTests ?? [];
  const unresolvedSupportFields = supportEffectProfile?.fields.filter(field =>
    !runtimeProfile?.sourceFieldConsumers.some(evidence => evidence.sourceKind === field.sourceKind
      && evidence.sourceField === field.statId)) ?? [];
  const unresolved = [];

  if (phase.completionStatus === 'in-scope') {
    if (!sourceRow.projectId && !activeGem && !supportGem && !persistentSource) unresolved.push('no stable catalog mapping');
    if (!catalogRequirements) unresolved.push('missing PoB attribute requirements');
    if (!levelData) unresolved.push('missing imported project gem-level data');
    if (!runtimeProfile) unresolved.push('missing explicit runtime profile and engine consumer');
    if (!tests.length) unresolved.push('missing explicit behavior-test evidence');
    if (runtimeProfile?.gap) unresolved.push(runtimeProfile.gap);
    if (category === 'support-hybrid' && !runtimeProfile) unresolved.push('missing distinct mixed-role active behavior evidence');
    if (unresolvedSupportFields.length) unresolved.push('unverified PoB support source field consumers');
    if (supportGem && !supportEffectProfile) unresolved.push('missing PoB support source field audit');
  }

  const adaptation = resolveAdaptation({sourceRow, persistentRule, adapter, minion, runtimeProfile, tests, damageSource});
  if (phase.completionStatus === 'in-scope' && adaptation.status !== 'resolved') unresolved.push('missing per-profile single-encounter adaptation');

  return {
    sourceIndex,
    projectId,
    projectIdSource: sourceRow.projectId ? 'locked source-to-project mapping'
      : persistentSource ? 'persistent runtime audit'
        : activeGem ? 'active gem catalog'
          : supportGem ? 'support gem catalog'
            : 'stable effect-derived ID',
    effectId: sourceRow.effect,
    metadataId: sourceRow.metadataId,
    name: sourceRow.name,
    original319: original319 ? {name:original319.name,metadataId:original319.metadataId,
      effectId:original319.effectId} : null,
    source: sourceRow.source,
    category,
    tags: sourceRow.tags,
    skillTypes: sourceRow.skillTypes,
    vaal: sourceRow.vaal,
    ...(activeGem?.category === 'support-hybrid' ? {mixedActiveAndSupportRole: true} : {}),
    phaseStatus: phase.phaseStatus,
    phaseReason: phase.phaseReason,
    completionStatus: phase.completionStatus,
    completionReason: phase.completionReason,
    nextPhase: phase.nextPhase,
    attributes: catalogRequirements ? {
      strength: catalogRequirements.strength,
      dexterity: catalogRequirements.dexterity,
      intelligence: catalogRequirements.intelligence,
    } : {status: 'sourceMissing'},
    gemColor: catalogRequirements ? colorFromRequirements(catalogRequirements) : ['sourceMissing'],
    levelData: {
      sourceHasLevelTable: sourceRow.sourceLevelTable?.status === 'sourcePresent',
      sourceLevelCount: sourceRow.sourceLevelTable?.levelCount ?? null,
      sourceMissingReason: sourceRow.sourceLevelTable?.reason ?? null,
      imported: Boolean(levelData),
      importedLevelCount: levelData?.levelRows?.length ?? 0,
      projectMissingReason: levelData?.levelRows?.length ? null : 'No imported project level table is registered for this stable project ID.',
      ...(supportGem ? {importedProjectLevelData: supportGem.sourceFields.importedProjectLevelData} : {}),
    },
    directoryState: {
      skill: Boolean(skill || activeRuntimeSkill),
      support: Boolean(support),
      minion: Boolean(minion),
      persistent: Boolean(persistentRule),
      activeCatalog: Boolean(activeGem),
      supportCatalog: Boolean(supportGem),
    },
    runtimeProfile,
    supportQualification: supportGem ? {
      sourceRequiredSkillTypes: supportGem.sourceFields.skill?.requiredSkillTypes ?? [],
      sourceExcludedSkillTypes: supportGem.sourceFields.skill?.excludedSkillTypes ?? [],
      projectConsumer: support ? 'src/skills/skill-data.mjs#canSupport' : null,
    } : null,
    supportFieldCoverage: supportEffectProfile ? {
      status: supportEffectProfile.profileStatus,
      mapped: supportEffectProfile.fields.filter(field => field.disposition.status === 'mapped').length,
      unsupported: supportEffectProfile.fields.filter(field => field.disposition.status === 'unsupported').length,
      sourceMissing: supportEffectProfile.fields.filter(field => field.disposition.status === 'sourceMissing').length,
      deferred: supportEffectProfile.fields.filter(field => field.disposition.status === 'deferred').length,
      fields: supportEffectProfile.fields.map(field => ({...field})),
      unresolved: unresolvedSupportFields.map(field => ({
        sourceKind: field.sourceKind,
        statId: field.statId,
        status: field.disposition.status,
        reason: field.disposition.reason ?? null,
      })),
    } : null,
    behaviorTests: tests,
    singleEncounterAdaptation: adaptation,
    unresolved,
  };
};
const rows = [...baseline.rows.map(buildRow),
  ...[...ancestralRows,...onslaughtRows].map((row, index) => buildRow(row, baseline.rows.length + index))];

const phaseCounts = Object.fromEntries(COMPLETION_STATUSES.map(status => [
  status, rows.filter(row => row.completionStatus === status).length,
]));
const availabilityCounts = Object.fromEntries(['in-scope', 'deferred', 'user-deferred'].map(status => [
  status, rows.filter(row => row.phaseStatus === status).length,
]));
const runtimeCounts = Object.fromEntries([...new Set(rows.map(row => row.runtimeProfile?.status ?? 'missing'))].map(status => [
  status, rows.filter(row => (row.runtimeProfile?.status ?? 'missing') === status).length,
]));
const inScopeRows = rows.filter(row => row.completionStatus === 'in-scope');
const unresolvedRows = inScopeRows.filter(row => row.unresolved.length > 0);
const matrix = {
  schemaVersion: 3,
  source: {baseline: 'work/skill-gem-coverage-baseline.json', sourceFilesSha256: baseline.sourceFilesSha256},
  edition319:gem319Summary,
  scope: {sourceRows: rows.length, currentPhase: 'PoE 3.19 boundary; newer source rows retained as inventory only', counts: phaseCounts, availabilityCounts, runtimeCounts},
  validation: {
    uniqueProjectIds: new Set(rows.map(row => row.projectId)).size === rows.length,
    allRowsHavePhaseStatus: rows.every(row => ['in-scope', 'deferred', 'user-deferred'].includes(row.phaseStatus) && COMPLETION_STATUSES.includes(row.completionStatus)),
    allRowsHaveSourceIdentity: rows.every(row => row.effectId && row.metadataId && row.source),
    userDeferredEffects: rows.filter(row => row.completionStatus === 'user-deferred').map(row => row.name).sort(),
    mixedActiveSupportRows: rows.filter(row => row.mixedActiveAndSupportRole).length,
    inScopeRowsWithUnresolvedEvidence: unresolvedRows.length,
    inScopeRowsWithResolvedEvidence: inScopeRows.length - unresolvedRows.length,
    unresolvedByReason: countReasons(unresolvedRows),
    complete: new Set(rows.map(row => row.projectId)).size === rows.length
      && !gem319Summary.missing.length&&!gem319Summary.outsideBoundary.length
      && !gem319Summary.unmappedAcquirable.length
      && unresolvedRows.length === 0,
  },
  rows,
};

assert.equal(rows.length, baseline.rows.length+ancestralRows.length+onslaughtRows.length,
  'Expected locked newer source inventory plus each restored 3.19 gem exactly once');
assert.equal(matrix.validation.uniqueProjectIds, true, 'Project IDs must be unique across source rows');
assert.equal(matrix.validation.allRowsHavePhaseStatus, true, 'Every source row needs a phase status');
assert.equal(matrix.validation.allRowsHaveSourceIdentity, true, 'Every source row needs a PoB identity and source path');
assert.deepEqual(matrix.validation.userDeferredEffects, ['Temporal Rift']);
assert.equal(matrix.validation.mixedActiveSupportRows, 19, 'Mixed active/support effects must remain single source rows');

const generated = JSON.stringify(matrix, null, 2) + '\n';
if (checkOnly || verifySnapshot) {
  const current = await readFile(outputPath, 'utf8');
  if (current !== generated) {
    console.error('Gem coverage matrix is stale. Run node tools/build-gem-coverage-matrix.mjs.');
    process.exitCode = 1;
  } else if (checkOnly) {
    if (matrix.validation.complete) {
      console.log('Gem coverage matrix complete: ' + rows.length + ' source rows, ' + inScopeRows.length + ' in-scope.');
    } else {
      console.error('Gem coverage is incomplete: ' + unresolvedRows.length + '/' + inScopeRows.length + ' current rows have unresolved evidence.');
      console.error(JSON.stringify(matrix.validation.unresolvedByReason));
      process.exitCode = 1;
    }
  }
} else {
  await writeFile(outputPath, generated);
  console.log('Wrote evidence-based coverage matrix: ' + rows.length + ' rows, ' + phaseCounts['in-scope'] + ' current, ' + unresolvedRows.length + ' with unresolved evidence.');
}

function evidence(sourceField, sourcePath, consumer, target, sourceKind) {
  return {sourceField, sourcePath, consumer, target, ...(sourceKind ? {sourceKind} : {})};
}

function behavior(path, testName, assertionType, caseId) {
  return {path: 'tests/' + path, testName, assertionType, caseId};
}

function runtime(kind, profile, sourceRow, projectId, sourceFieldConsumers, behaviorTests, gap = null) {
  if (!sourceFieldConsumers.length) return null;
  const consumers = [...new Set(sourceFieldConsumers.map(field => field.consumer))];
  return {
    status: gap ? 'partial' : 'implemented', kind, profile,
    sourceIdentity: {projectId, effectId: sourceRow.effect, metadataId: sourceRow.metadataId},
    consumer: consumers.map(reference => {
      const [path, name] = reference.split('#');
      return {path, export: name};
    }),
    sourceFieldConsumers, behaviorTests, ...(gap ? {gap} : {}),
  };
}

function resolveRuntimeProfile(input) {
  const {sourceRow, projectId, phase, levelData, supportGem, support, supportEffectProfile,
    persistentSource, persistentRule, minion, adapter, automaticSkill, activeRuntimeSkill, damageSource} = input;
  const build = (kind, profile, fields, tests, gap) => runtime(kind, profile, sourceRow, projectId, fields, tests, gap);
  if (ANCESTRAL_TOTEMS[projectId]) {
    const totem = ANCESTRAL_TOTEMS[projectId];
    return build('deployment', totem.englishName + ' ancestor totem', [
      evidence('damagePct', 'src/skills/ancestral-totems.mjs#levels',
        'src/core/engine.mjs#calculateStats', 'weapon damage % by gem level'),
      evidence('buffPct', 'src/skills/ancestral-totems.mjs#levels',
        'src/skills/ancestral-totems.mjs#ancestorTotemBuffs',
        totem.buffKind === 'meleeMore' ? 'more melee damage while active' : 'more attack speed while active'),
      evidence('duration', 'src/skills/ancestral-totems.mjs#ANCESTRAL_TOTEMS',
        'src/core/engine.mjs#deploymentForAction', 'totem lifetime'),
      evidence('manaCost', 'src/skills/ancestral-totems.mjs#levels',
        'src/skills/gem-levels.mjs#gemManaCost', 'mana cost by gem level'),
    ], [behavior('ancestral-totems.test.mjs',
      'ancestral totems deploy, attack with the weapon and buff while alive',
      'Sockets each gem, checks shop/drop availability, deployment, weapon pulses, buff values and expiry.',
      projectId)]);
  }
  if (projectId === ONSLAUGHT_SUPPORT_ID
      && ONSLAUGHT_SUPPORT_DEFINITION.pob.effect === sourceRow.effect
      && ONSLAUGHT_SUPPORT_DEFINITION.pob.metadataId === sourceRow.metadataId) {
    return build('support', 'restored 3.19 Onslaught', [
      ...['support_scion_onslaught_on_killing_blow_%_chance',
        'support_scion_onslaught_on_killing_blow_duration_ms'].map(stat=>evidence(stat,
        levelData.source+'#levelRows[].statValues', 'src/core/systems.mjs#supportBonuses',
        stat.endsWith('chance')?'onslaughtSupport.killChance':'onslaughtSupport.killDuration')),
      evidence('support_scion_onslaught_for_3_seconds_on_hitting_unique_enemy_%_chance',
        levelData.source+'#constantStats','src/core/systems.mjs#supportBonuses','onslaughtSupport.uniqueHitChance'),
      evidence('attack_and_cast_speed_+%',levelData.source+'#qualityStats',
        'src/core/engine.mjs#calculateStats','attackSpeed and castSpeed'),
      evidence('manaMultiplier',levelData.source+'#sourceLevelRows[].sourceFields',
        'src/core/systems.mjs#gemCostInfo','linked skill cost multiplier'),
    ],[behavior('seal-319-leaks-restored-gems.test.mjs',
      'Onslaught Support settles: quality speed global, kill procs onslaught',
      'Checks the source kill/unique chances and durations, linked quality speeds and live on-kill buff.',projectId)]);
  }
  if (phase.completionStatus !== 'in-scope' || levelData?.effect !== sourceRow.effect
      || levelData.sourceGem?.metadataId !== sourceRow.metadataId || !levelData.sourceLevelRows?.length
      || !(activeRuntimeSkill?.pob?.sourceBacked || isGemAvailable(activeRuntimeSkill?.id ?? projectId))) return null;

  if (sourceRow.category === 'support' || sourceRow.category === 'support-hybrid') {
    return supportRuntimeProfile(input, build);
  }
  if (projectId === 'pob-brand-recall') {
    return build('active-mechanic','brand recall',[
      evidence('brand_recall_spend_%_of_recalled_brands_cost',levelData.source+'#constantStats',
        'src/core/engine.mjs#castBrandRecall','recall activation and additional brand cost'),
      evidence('base_cooldown_speed_+%',levelData.source+'#levelRows[].statValues',
        'src/core/engine.mjs#calculateStats','recall cooldown recovery'),
    ],[behavior('brand-totem-guard-d.test.mjs',
      'brand recall activates, re-attaches and does not refresh durations',
      'Checks immediate activations, reattachment cap and preservation of both brand clocks.',projectId)]);
  }
  if (projectId === 'pob-brand-support') {
    return build('deployment','arcanist brand',[
      evidence('base_skill_effect_duration',levelData.source+'#constantStats',
        'src/core/engine.mjs#deploymentForAction','attached brand duration'),
      evidence('base_secondary_skill_effect_duration',levelData.source+'#constantStats',
        'src/core/engine.mjs#deploymentForAction','detached brand duration'),
      evidence('base_sigil_repeat_frequency_ms',levelData.source+'#constantStats',
        'src/core/engine.mjs#brandActivationInterval','linked spell activation interval'),
    ],[behavior('brand-totem-guard-d.test.mjs',
      'arcanist brand triggers linked spell; spell does not self-cast',
      'Checks brand deployment, damage only on activation, and no hand-cast of linked spells.',projectId)]);
  }
  if (projectId === 'cyclone') {
    return build('active-mechanic','approved custom Cyclone',[
      evidence('cost.Mana',levelData.source+'#sourceLevelRows[].sourceFields',
        'src/skills/gem-levels.mjs#gemManaCost','mana cost per channel action'),
      evidence('damageEffectiveness',levelData.source+'#addedDamageEffectiveness[]',
        'src/core/systems.mjs#nativeSkillDamage','added damage effectiveness'),
    ],[behavior('gem-acquisition-319.test.mjs',
      '旋风斩例外可获取，按等级表支付费用并持续攻击',
      'Sockets the approved custom gem, checks source cost, and observes repeated channel hits.',projectId)]);
  }
  if (adapter?.pob.effectId === sourceRow.effect && activeRuntimeSkill?.effects?.damageBase === 'pob-gem-level-rows'
      && activeRuntimeSkill.effects.damageType === adapter.mechanics.hit.damageType) {
    const damage = pobGemRuntimeProfile(projectId, {level: 1, actorLevel: 100})?.damage;
    const fields = (damage?.hitRanges ?? []).filter(range => range.status === 'present'
      && range.category === 'base' && range.damageType === adapter.mechanics.hit.damageType
      && Number.isFinite(range.minimum) && Number.isFinite(range.maximum))
      .flatMap(range => [range.minimumSourceStat, range.maximumSourceStat].filter(Boolean).map(stat =>
        evidence(stat, range.sourcePath, 'src/core/systems.mjs#nativeSkillDamage', 'typed hit damage')));
    for (const {stat, sourcePath, damagePerSecond} of damage?.damageOverTime ?? []) {
      if (stat === activeRuntimeSkill.effects.nativeDot?.levelStat && Number.isFinite(damagePerSecond)) {
        fields.push(evidence(stat, sourcePath, 'src/core/systems.mjs#nativeSkillDamage', 'native damage per second'));
      }
    }
    const testName = 'PoB active ' + projectId + ' selects, trains from source rows, and executes combat';
    const assertionType = projectId === 'pob-vaal-fireball'
      ? 'Compares source fire damage, spends the equipped instance Vaal use, and observes encounter damage.'
      : projectId === 'pob-ice-nova-alt-x'
        ? 'Compares the PoB hit rows, asserts the 50% conditional more multiplier reaches the engine skill multiplier, and executes combat.'
        : 'Compares each PoB hit with native damage and executes an equipped combat action.';
    const behaviorTests = [behavior('pob-active-runtime.test.mjs', testName, assertionType, projectId)];
    if (projectId === 'pob-fire-trap') {
      const deployment = pobGemDeploymentProfile(projectId);
      const trapDuration = deployment?.duration.sourceStats.find(row =>
        row.stat === 'base_trap_duration' && Number.isFinite(row.seconds));
      if (trapDuration) {
        fields.push(evidence(trapDuration.stat, trapDuration.sourcePath,
          'src/core/engine.mjs#deploymentForAction', 'trap lifetime'));
        behaviorTests.push(behavior('active-deployment-runtime.test.mjs',
          'a PoB Fire Trap applies source hit and burning, detonates, and preserves deployment identity',
          'Checks source-backed trap lifetime, detonation, hit, native fire DoT, and restored deployment identity.', projectId));
      }
    }
    return build('direct', adapter.mechanics.action, fields, behaviorTests);
  }
  const spec = activeRuntimeSkill?.effects?.minion;
  if (minion?.grantedEffect === sourceRow.effect && minion.pob.gemMetadataId === sourceRow.metadataId
      && spec?.sourceId === minion.id && spec.operation === minion.operation && minion.pob.levelRows?.length) {
    const fields = [
      evidence('sourceFamily', minion.pob.sourceFile, 'src/combat/allies.mjs#minionConfigFor', spec.family),
      evidence('variant', minion.pob.sourceFile, 'src/combat/allies.mjs#minionConfigFor', spec.variant),
      evidence('operation', minion.pob.sourceFile, 'src/combat/allies.mjs#minionConfigFor', spec.operation),
    ];
    const actorIds = Object.keys(minion.pob.actors);
    if (actorIds.length) {
      fields.push(evidence('actors', minion.pob.sourceFile, 'src/combat/allies.mjs#minionConfigFor', actorIds.join(', ')));
    }
    return build('minion', 'PoB summon action', fields, [behavior('minion-all-skills-runtime.test.mjs',
      '55 个 PoB 召唤技能通过正常选择和自动战斗入口生成或升级对应召唤物',
      'Named subtest checks this source’s actor family and variant, automatic encounter action, and restoration.', minion.id)]);
  }
  if (automaticSkill?.id === projectId) return automaticActionProfile(input, build);
  if (projectId === 'pob-automation' || projectId === 'pob-autoexertion') {
    const autoexertion = projectId === 'pob-autoexertion';
    return build('persistent', autoexertion ? 'autoexertion-trigger' : 'automation-trigger',
      [evidence(autoexertion ? 'call_to_arms_behaviour' : 'automation_behaviour', levelData.source,
        'src/core/engine.mjs#automationCast',
        autoexertion ? 'linked warcry reservation and exert-only trigger'
          : 'linked instant spell trigger at 150% cost')],
      [behavior('reservation-links.test.mjs',
        autoexertion ? 'Autoexertion reserves 20% per warcry and triggers it exert-only'
          : 'Automation triggers linked instant spell off cooldown at 150% cost',
        'Sockets the hybrid gem with a linked skill and checks reservation/trigger behaviour.', projectId)]);
  }
  if (projectId === 'pob-spellslinger') {
    return build('persistent', 'spellslinger-trigger',
      [evidence('spellslinger_mana_reservation', levelData.source,
        'src/core/engine.mjs#spellslingerCast', 'linked spell trigger cooldown')],
      [behavior('spellslinger-runtime.test.mjs',
        'Spellslinger triggers linked spells on attack with its own cooldown',
        'Sockets Spellslinger with a linked spell, attacks, and checks the triggered cast and cooldown.', projectId)]);
  }
  if (['pob-soul-link','pob-flame-link','pob-vampiric-link','pob-protective-link','pob-intuitive-link','pob-destructive-link'].includes(projectId)) {
    return build('automatic', 'link-to-ally',
      [evidence('base_skill_effect_duration', levelData.source,
        'src/skills/link-gems.mjs#applyLinkGems', 'link duration and mana-per-minute drain to minion/totem')],
      [behavior('link-pact-gems.test.mjs',
        'link gems establish on a living minion and grant level-row buffs',
        'Sockets link gems, links to a living minion, and checks level-row buff values.', projectId)]);
  }
  // Trap/mine/banner actives without a damage-registry profile
  // (wired 2026-12-27): conversion trap, detonate mines, banners.
  if (['pob-conversion-trap','pob-gem-detonate-mines','pob-war-banner',
      'pob-dread-banner','pob-defiance-banner'].includes(projectId)) {
    const banner = projectId.endsWith('-banner');
    return build('deployment', banner ? 'placed banner aura'
        : projectId === 'pob-gem-detonate-mines' ? 'mine detonation trigger'
        : 'conversion trap',
      [evidence('base_skill_effect_duration', levelData.source,
        banner ? 'src/skills/trap-mine-banner.mjs#bannerAura'
          : 'src/core/engine.mjs#attackEnemy',
        banner ? 'placed banner duration and valour scaling'
          : projectId === 'pob-gem-detonate-mines'
            ? 'forced mine chain detonation'
            : 'converted pack duration')],
      [behavior('trap-mine-banner.test.mjs',
        banner ? 'valour settles per encounter and placed banner consumes it'
          : projectId === 'pob-gem-detonate-mines'
            ? 'blastchain mines wait for the threshold then chain as one sequence'
            : 'trap triggers on the pack and clears minions through the pack multiplier',
        'Sockets the gem, runs combat ticks and checks the trap/mine/banner settlement.',
        projectId)]);
  }
  const deployment = deploymentRuntimeProfile(projectId, build);
  if (deployment) return deployment;
  const activeMechanic = activeMechanicProfile(projectId, levelData, activeRuntimeSkill, build);
  if (activeMechanic) return activeMechanic;
  if (persistentSource?.runtimeStatus === 'implemented' && persistentRule?.effectId === sourceRow.effect) {
    const aura = POB_PERSISTENT_AURA_GEMS.includes(persistentRule);
    const testedReservation = aura || persistentReservationCases.has(projectId);
    const effectRules = persistentRule.supportedEffectRules.filter(rule => rule.targetStatsField && Number.isFinite(rule.scale)
      && [1, 20].every(level => level <= levelData.levelRows.length
        && Number.isFinite(readPobPersistentSourceValue(projectId, rule.sourcePath, level))));
    const fields = effectRules.map(rule =>
      evidence(rule.statId, levelData.source + '#' + rule.sourcePath,
        'src/skills/auras.mjs#applyAuras', rule.targetStatsField));
    const tests = fields.length ? [behavior('pob-persistent-effect-rules.test.mjs',
      'persistent effect resolver scales supported stats and preserves per-level mana/life reservation',
      'This rule’s exact source field and scale are checked against its runtime stat at levels 1 and 20.', projectId)] : [];
    const reservationField = ['manaReservationPercent', 'manaReservationFlat'].find(field =>
      levelData.levelRows.some(row => Number.isFinite(row[field]) && row[field] > 0));
    if (testedReservation && reservationField) {
      fields.push(evidence(reservationField, levelData.source + '#levelRows[].' + reservationField,
        'src/skills/auras.mjs#applyAuras', 'manaCap'));
      tests.push(behavior(aura ? 'pob-persistent-aura-runtime.test.mjs' : 'pob-persistent-effect-adapters-runtime.test.mjs',
        aura ? '19 PoB persistent gems activate from equipped instances and reserve their source-level mana'
          : 'equipped instances apply supported effects and reserve the source-level mana cost',
        'The equipped instance changes the mana budget by its own source reservation and releases it on removal.', projectId));
    }
    if (projectId === 'pob-pride') {
      fields.push(evidence('physical_damage_aura_nearby_enemies_physical_damage_taken_+%_max', levelData.source,
        'src/combat/defense.mjs#outgoing', 'physical hit and bleed damage taken over four seconds'));
      tests.push(behavior('pob-persistent-effect-adapters-runtime.test.mjs',
        'Pride keeps its ramping enemy physical-damage-taken effect off player damage stats',
        'Verifies the physical hit and bleed ramp at 0, 2, 4 and 8 seconds, independent of action count.', projectId));
    }
    const gap = !effectRules.length ? 'persistent reservation has no tested effect'
      : effectRules.length < persistentRule.supportedEffectRules.length ? 'missing persistent effect source values'
      : !testedReservation || !reservationField ? 'missing live persistent activation evidence' : null;
    return build('persistent', 'persistent reservation and effect', fields, tests, gap);
  }
  if (isVaalBuffGem(projectId)) {
    const resolved = resolveVaalBuff(projectId, 20, 0);
    if (resolved?.fields.length) {
      const fields = resolved.fields.map(field => evidence(field.stat,
        levelData.source + '#' + field.source, 'src/skills/vaal-buffs.mjs#applyVaalBuffStats', field.field, field.source));
      fields.push(evidence('base_skill_effect_duration', levelData.source,
        'src/skills/vaal-buffs.mjs#castVaalBuff', 'buff duration'));
      return build('vaal-buff', resolved.name + ' timed buff', fields,
        [behavior('vaal-buffs-runtime.test.mjs',
          'Vaal buff ' + projectId + ' casts from souls, applies source effects and saves',
          'Casts from stored Vaal souls, checks source duration and stat fields, expiry and save restoration.', projectId)],
        resolved.unsupported.length ? null : null);
    }
  }
  if (isActiveEffectGem(projectId)) {
    const resolved = resolveActiveEffect(projectId, 20, 0, {power: 10});
    if (resolved) {
      const fields = resolved.fields.map(field => evidence(field.stat,
        levelData.source + '#' + field.source, 'src/skills/active-effects.mjs#applyActiveEffectStats', field.field, field.source));
      if (projectId === 'pob-berserk' && resolved.durationType === 'rage') {
        fields.push(evidence('berserk_base_rage_loss_per_second',levelData.source+'#constantStats',
          'src/combat/rage.mjs#tickBerserkRage','accelerating Rage consumption and depletion'));
        fields.push(evidence('berserk_rage_loss_+%_per_second',levelData.source+'#constantStats',
          'src/combat/rage.mjs#tickBerserkRage','twenty percent more Rage loss each second'));
        return build('active-effect', 'Berserk until Rage depletion',fields,[
          behavior('berserk-319.test.mjs',
            'Berserk multiplies existing more pools and grants no spell hit damage or cast speed',
            'Checks attack-only damage and speed, movement speed and damage taken in independent multiplicative pools.',projectId),
          behavior('berserk-319.test.mjs',
            'Berserk consumes five Rage in its first second then twenty percent more each second and ends at zero',
            'Checks accelerating consumption, fractional carry and termination at zero Rage.',projectId),
          behavior('berserk-319.test.mjs',
            'Berserk cooldown waits for depletion and online, offline and saved Rage loss remain identical',
            'Checks the frozen cooldown, post-buff cooldown, save restoration and online/offline equality.',projectId),
        ]);
      }
      fields.push(evidence('base_skill_effect_duration', levelData.source,
        'src/skills/active-effects.mjs#castActiveEffect', 'effect duration'));
      return build('active-effect', resolved.name + ' timed effect', fields,
        [behavior('active-effects-runtime.test.mjs',
          'Active effect ' + projectId + ' casts, applies source effects and saves',
          'Casts the gem, checks source duration and stat fields, expiry and save restoration.', projectId)]);
    }
  }
  if (projectId === 'pob-rejuvenation-totem' || projectId === 'pob-vaal-rejuvenation-totem') {
    const deployment = pobGemDeploymentProfile(projectId);
    const duration = deployment?.duration.sourceStats.find(row => row.stat === 'base_totem_duration' && Number.isFinite(row.seconds));
    const regen = levelData.levelRows[19]?.statValues?.['base_life_regeneration_rate_per_minute'];
    if (duration && Number.isFinite(regen)) {
      const fields = [
        evidence('base_life_regeneration_rate_per_minute', levelData.source + '#levelRows[].statValues',
          'src/core/engine.mjs#applyRejuvenationTotemStats', 'regen'),
        evidence(duration.stat, duration.sourcePath, 'src/core/engine.mjs#deploymentForAction', 'totem lifetime'),
      ];
      if (projectId === 'pob-vaal-rejuvenation-totem') {
        fields.push(evidence('vaal_rejuvenation_totem_%_damage_taken_applied_to_totem_instead',
          levelData.source + '#constantStats', 'src/core/engine.mjs#applyRejuvenationTotemStats', 'totemDamageRedirectPct'));
      }
      return build('deployment', 'rejuvenation totem', fields,
        [behavior('vaal-buffs-runtime.test.mjs',
          'Rejuvenation Totem and its Vaal version grant source life regeneration',
          'Deploys the totem, checks source-row regeneration, Vaal damage redirect and save restoration.', projectId)]);
    }
  }
  // Claim the structured damage registry only when identity, field
  // consumers, named behavior test and adaptation all match this row.
  if (damageSource?.sourceIdentity.projectId === projectId
      && damageSource.sourceIdentity.effectId === sourceRow.effect
      && damageSource.sourceIdentity.metadataId === sourceRow.metadataId
      && damageSource.sourceFieldConsumers.length
      && damageSource.behaviorTests.length
      && damageSource.behaviorTests.every(test => test.caseId === damageSource.id
        && test.path === 'tests/pob-active-damage.test.mjs')
      && damageSource.singleEncounterAdaptation?.projectSettlement) {
    return build('active-damage', damageSource.origin + ' damage source',
      damageSource.sourceFieldConsumers.map(field => evidence(field.sourceField, field.sourcePath,
        field.consumer, field.target, field.sourceKind)),
      damageSource.behaviorTests.map(test => behavior('pob-active-damage.test.mjs',
        test.testName, test.assertionType, test.caseId)));
  }
  return null;
}

function supportRuntimeProfile({projectId, sourceRow, levelData, supportGem, support, supportEffectProfile}, build) {
  const consumerProfile = POB_SUPPORT_CONSUMERS[sourceRow.effect];
  if (consumerProfile && supportEffectProfile) {
    const fields = [];
    const tests = [];
    let gap = null;
    for (const field of supportEffectProfile.fields) {
      const consumer = consumerProfile.consumers.find(entry => entry.sourceKind === field.sourceKind
        && entry.sourceField === field.statId);
      if (!consumer) { gap = 'linked support has unverified source fields'; continue; }
      if (consumer.status === 'deferred') { gap = 'linked support has deferred source fields'; continue; }
      fields.push(evidence(field.statId, consumer.sourcePath,
        consumer.notApplicable ? 'src/skills/pob-support-effect-rules.mjs#notApplicable'
          : 'src/skills/pob-support-runtime.mjs#applyPobSupportSourceEffects',
        consumer.target ?? consumer.reason ?? 'not applicable in single encounter', field.sourceKind));
    }
    for (const test of consumerProfile.behaviorTests) {
      tests.push(behavior(test.path.replace('tests/', ''), test.testName, test.assertionType, projectId));
    }
    if (sourceRow.category === 'support-hybrid'
      && !consumerProfile.behaviorTests.some(test => test.role === 'support-grant')) {
      gap = 'missing distinct mixed-role active behavior evidence';
    }
    if (fields.length && tests.length) return build('support', consumerProfile.profile, fields, tests, gap);
  }
  const profile = POB_SUPPORT_RUNTIME_PROFILES[projectId];
  if (!profile || !support || supportGem?.effectId !== sourceRow.effect
      || supportEffectProfile?.runtimeSupportId !== projectId || !levelData.sourceSkillDefinition?.support) return null;
  const fields = [];
  const tests = [];
  if (profile.profile === 'linked-support-bonus') {
    const cases = linkedSupportCases.get(projectId) ?? [];
    for (const field of supportEffectProfile.fields) {
      const mapping = field.disposition;
      const testCase = cases.find(entry => entry.targets.includes(mapping.target));
      if (!testCase || mapping.status !== 'mapped' || !mapping.exactSemanticMatch || mapping.runtimeSupportId !== projectId) continue;
      // The audit's runtimeInputConnected flag describes the generic reducer's input.
      // These hand-authored cases read the project ID's own imported rows and tables.
      const path = supportInputPath(field, levelData);
      if (!path) continue;
      fields.push(evidence(field.statId, levelData.source + '#' + path,
        'src/core/systems.mjs#supportBonuses', mapping.target, field.sourceKind));
      if (!tests.some(test => test.testName === testCase.testName && test.path === 'tests/' + testCase.path)) {
        tests.push(behavior(testCase.path, testCase.testName, testCase.assertionType, projectId));
      }
    }
  }
  if (fields.length && levelData.manaMultipliers?.some(Number.isFinite)) {
    const cost = supportEffectProfile.fields.find(field => field.sourceKind === 'manaMultiplier'
      && field.disposition.status === 'mapped' && field.disposition.runtimeSupportId === projectId);
    if (cost && Object.entries(cost.valuesByLevel).every(([level, value]) =>
      levelData.manaMultipliers[level - 1] === value)) {
      fields.push(evidence(cost.statId, levelData.source + '#manaMultipliers[]', 'src/core/systems.mjs#gemCostInfo',
        'linked skill cost multiplier', cost.sourceKind));
    }
  }
  const hasUnverifiedFields = supportEffectProfile.fields.some(field => !fields.some(proof =>
    proof.sourceKind === field.sourceKind && proof.sourceField === field.statId));
  const gap = sourceRow.category === 'support-hybrid' ? 'missing distinct mixed-role active behavior evidence'
    : hasUnverifiedFields ? 'linked support has unverified source fields' : null;
  return build('support', profile.profile, fields, tests, gap);
}

function supportInputPath(field, levelData) {
  const {statId, sourceKind, value, valuesByLevel} = field;
  if (sourceKind === 'level' && Object.keys(valuesByLevel).length && Object.entries(valuesByLevel).every(([level, raw]) =>
    Number.isFinite(raw) && levelData.sourceLevelRows[level - 1]?.statValues?.[statId] === raw)) {
    return 'sourceLevelRows[].statValues[' + JSON.stringify(statId) + ']';
  }
  const table = sourceKind === 'quality' ? 'qualityStats' : sourceKind === 'constant' ? 'constantStats' : null;
  if (table && Number.isFinite(value) && levelData[table]?.[statId] === value) {
    return table + '[' + JSON.stringify(statId) + ']';
  }
  return null;
}

function automaticActionProfile({automaticSkill, levelData, projectId}, build) {
  const action = automaticSkill.effects.automaticUse;
  const audit = automaticActionCases.get(projectId);
  if (!audit) return null;
  const fields = audit.fields.flatMap(stat => {
    const constant = Number.isFinite(levelData.constantStats?.[stat]);
    const row = levelData.actionData?.statValuesByLevel?.some(values => Number.isFinite(values[stat]));
    return constant || row ? [evidence(stat, levelData.source + '#' + (constant ? 'constantStats' : 'actionData.statValuesByLevel'),
      'src/combat/allies.mjs#castAutomaticMinionAction', audit.target)] : [];
  });
  return build('automatic', action.kind, fields, audit.testName ? [behavior('minion-automatic-actions.test.mjs',
    audit.testName, 'Automatic action checks this source-specific sacrifice or temporary combat buff.', projectId)] : [],
  audit.testName ? null : 'missing distinct automatic-action effect test');
}

function mineRuntimeProfile(projectId, rule, build) {
  const data = GEM_LEVEL_DATA[projectId];
  const source = data.sourceSkillDefinition;
  if (!source.skillTypes.includes('RemoteMined') || rule.effectId !== data.effect || !rule.mine) return null;
  const fields = [];
  const consumers = {
    mineDuration: 'src/core/engine.mjs#deploymentForAction',
    detonationDelay: 'src/core/engine.mjs#advanceDeployedActions',
    projectiles: 'src/core/engine.mjs#mineHitCount',
    mineAuraEffect: 'src/skills/auras.mjs#applyMineAura',
    fireExposure: 'src/combat/defense.mjs#enemyDefense',
    enemyCritChancePct: 'src/core/engine.mjs#calculateStats',
    enemyDamageTakenPct: 'src/combat/defense.mjs#outgoing',
    addedFireTakenMin: 'src/skills/auras.mjs#applyMineAura',
    addedFireTakenMax: 'src/skills/auras.mjs#applyMineAura',
    addedFireTakenLimitMin: 'src/skills/auras.mjs#applyMineAura',
    addedFireTakenLimitMax: 'src/skills/auras.mjs#applyMineAura',
  };
  for (const level of [1, 20]) {
    const deployment = resolvePersistentDeployment(projectId, level, 20);
    const row = data.sourceLevelRows[level - 1];
    if (!(deployment?.mineDuration > deployment?.detonationDelay && deployment.detonationDelay > 0)
        || !(row?.sourceFields.manaReservationFlat > 0 && row.sourceFields.cost?.Mana > 0)) return null;
    const hit = pobGemRuntimeProfile(projectId, {level})?.damage.hitRanges.find(range => range.damageType === rule.mine.damageType);
    if (!(hit?.minimum > 0 && hit.maximum >= hit.minimum)) return null;
    for (const entry of [...rule.hitEffectRules, ...rule.deploymentEffectRules]) {
      if (!Number.isFinite(readPobPersistentSourceValue(projectId, entry.sourcePath, level))) return null;
    }
  }
  for (const entry of rule.deploymentEffectRules) {
    const consumer = consumers[entry.targetStatsField];
    if (!consumer) return null;
    if (!entry.qualityOnly) fields.push(evidence(entry.statId, data.source + '#' + entry.sourcePath, consumer, entry.targetStatsField));
    if (entry.qualityPath) fields.push(evidence(entry.statId, data.source + '#' + entry.qualityPath,
      'src/skills/pob-persistent-effect-rules.mjs#resolvePersistentDeployment', entry.targetStatsField, 'quality'));
  }
  for (const entry of rule.hitEffectRules) {
    fields.push(evidence(entry.statId, data.source + '#' + entry.sourcePath, 'src/core/systems.mjs#nativeSkillDamage',
      rule.mine.damageType + ' ' + entry.targetStatsField + ' hit damage'));
  }
  if (projectId === 'pob-pyroclast-mine-alt-x') {
    if (!data.sourceLevelRows.every(row => row.values.length >= 4)) return null;
    fields.push(evidence('values', data.source + '#sourceLevelRows[].values[0..3]',
      'src/core/systems.mjs#nativeSkillDamage', 'distinct initial explosion and projectile damage'));
  }
  if (rule.mine.sequenceFlag) fields.push(evidence(rule.mine.sequenceFlag, data.source + '#sourceSkillDefinition.stats',
    'src/core/engine.mjs#mineHitCount', 'projectile per ' + rule.mine.priorMinesPerProjectile + ' previous detonations'));
  fields.push(evidence('manaReservationFlat', data.source + '#sourceLevelRows[].sourceFields',
    'src/skills/auras.mjs#applyAuras', 'reservation per armed mine'));
  fields.push(evidence('cost.Mana', data.source + '#sourceLevelRows[].sourceFields',
    'src/core/engine.mjs#attackEnemy', 'one upfront payment per throw'));
  const tests=[behavior('pob-mine-runtime.test.mjs',
    projectId + ' reserves per armed mine, applies its enemy aura and detonates each source segment',
    'Checks levels 1 and 20, resource payment, reservation release, enemy modifiers, quality, delayed hit count and restored online/offline state.', projectId)];
  if(projectId==='pob-pyroclast-mine')tests.push(behavior('panel-banner-decisions.test.mjs',
    'pyroclast added fire taken channel settles in panel',
    'Checks the capped added-fire-taken channel instead of exposure.',projectId));
  return build('deployment', 'mine', fields, tests);
}

function deploymentRuntimeProfile(projectId, build) {
  const persistent = persistentById.get(projectId);
  if (persistent?.mine) return mineRuntimeProfile(projectId, persistent, build);
  const audit = deploymentCases.get(projectId);
  if (!audit) return null;
  const profile = pobGemDeploymentProfile(projectId);
  if (profile?.runtimeProfileStatus.status !== 'present'
      || !profile.deploymentEvidence.some(row => row.kind === audit.kind && row.relationship === 'direct')) return null;
  const duration = profile.duration.sourceStats.find(row => row.stat === audit.durationStat && Number.isFinite(row.seconds));
  if (!duration) return null;
  const fields = [evidence(duration.stat, duration.sourcePath, 'src/core/engine.mjs#deploymentForAction', 'deployment lifetime')];
  if (audit.kind === 'mine' && profile.cooldown.status === 'present' && Number.isFinite(profile.cooldown.value)) {
    fields.push(evidence('cooldown', profile.cooldown.sourcePath, 'src/core/engine.mjs#deploymentForAction', 'deployment cooldown'));
  }
  return build('deployment', audit.kind, fields, [behavior('active-deployment-runtime.test.mjs', audit.testName,
    audit.assertionType ?? 'The equipped source deploys and uses its exact PoB lifetime in the single encounter.', projectId)], audit.gap);
}

function activeMechanicProfile(projectId, levelData, skill, build) {
  if (skill?.effects?.damageBase !== 'pob-gem-level-rows') return null;
  if (projectId === 'fireball' && Number.isFinite(levelData.constantStats?.['base_chance_to_ignite_%'])) {
    return build('active-mechanic', 'native ignite on hit', [evidence('base_chance_to_ignite_%',
      levelData.source + '#constantStats', 'src/core/engine.mjs#applyHitEffects', 'non-critical fire hit ignite chance')],
    [behavior('support-catalog.test.mjs', 'Fireball has a 25% native chance to ignite on a non-critical hit',
      'Counts Fireball ignites from non-critical live hits.', projectId)]);
  }
  if (projectId === 'void' && skill.effects.nativeDot?.hitless) {
    const dot = pobGemRuntimeProfile(projectId, {level: 1})?.damage.damageOverTime.find(row =>
      row.stat === 'base_fire_damage_to_deal_per_minute' && Number.isFinite(row.damagePerSecond));
    if (dot) return build('active-mechanic', 'hitless native fire damage', [evidence(dot.stat, dot.sourcePath,
      'src/core/systems.mjs#nativeSkillDamage', 'native fire damage per second')],
    [behavior('support-catalog.test.mjs', 'Scorching Ray inflicts native fire damage over time without a hit or ignite',
      'A live cast applies native fire damage without producing a hit or ignite.', projectId)]);
  }
  if (projectId === 'pob-lacerate'
      && Number.isFinite(levelData.sourceLevelRows[0].sourceFields.baseMultiplier)) {
    return build('active-mechanic', 'weapon damage multiplier', [evidence('baseMultiplier',
      levelData.source + '#sourceLevelRows[].sourceFields', 'src/core/systems.mjs#nativeSkillDamage', 'weapon hit multiplier')],
    [behavior('pob-active-runtime.test.mjs', 'source weapon damage effectiveness scales attack skills without flat source hit rows',
      'Compares the source weapon multiplier at gem levels 1 and 20, then advances the equipped Lacerate instance through the automatic encounter loop.', projectId)]);
  }
  return null;
}

function resolveAdaptation({sourceRow, persistentRule, adapter, minion, runtimeProfile, tests, damageSource}) {
  const ruleSource = 'PoB ' + sourceRow.effect + ' / ' + sourceRow.source;
  const empty = {status: 'unresolved', ruleSource, projectSettlement: null, observableResult: [], differencesFromPoe: null};
  if (!runtimeProfile || !tests.length) return empty;
  const observableResult = tests.map(test => test.path + ' · ' + test.testName + ' [' + test.caseId + ']');
  const fields = runtimeProfile.sourceFieldConsumers.map(field => field.target).join(', ');
  const result = (projectSettlement, differencesFromPoe) => ({
    status: runtimeProfile.status === 'partial' ? 'partial' : 'resolved',
    ruleSource, projectSettlement, observableResult, differencesFromPoe,
  });
  switch (runtimeProfile.kind) {
    case 'direct':
      return result(adapter.mechanics.action + ' with ' + adapter.mechanics.hit.targetHitsPerCast + ' hit segment(s) against the current target',
        [...adapter.unsupportedMechanics]);
    case 'minion':
      return result(minion.sourceFamily + ' ' + minion.operation + ' (' + minion.variant + ') via ' + minion.idleSimulation.trigger,
        ['Actor placement and multi-target allocation use the single-encounter summon model.']);
    case 'persistent':
      return result('Equipped persistent instance applies ' + fields,
        [...persistentRule.unsupportedMechanics, ...persistentRule.sourceMissingMechanics].map(item => item.reason));
    case 'automatic':
      return result('Automatic ' + runtimeProfile.profile + ' settles ' + fields,
        ['Automatic action timing and target selection use the project single-encounter model.']);
    case 'support':
      return result('Eligible linked support applies ' + fields,
        ['Only the listed destinations are evidenced in the single-encounter model.']);
    case 'deployment':
      if (persistentRule?.mine) return result(persistentRule.description + ' ' + fields,
        ['All explosions and projectiles hit the current target separately. Mines ready within one quarter-second tick form an automatic sequence in placement order.']);
      return result(runtimeProfile.profile + ' deployment settles ' + fields,
        ['Deployment timing targets the existing encounter. Spatial placement and coverage are omitted.']);
    case 'active-effect':
      return result(runtimeProfile.profile + ' applies ' + fields
        + (sourceRow.effect==='Berserk'?' until Rage depletion':' for its source duration against the current encounter'),
        ['Area radius and multi-target effects are not modeled in the single-encounter model.']);
    case 'vaal-buff':
      return result(runtimeProfile.profile + ' applies ' + fields + ' for its source duration against the current encounter',
        ['Aura radius is not modeled in the single-encounter model.']);
    case 'active-damage':
      return result(damageSource.singleEncounterAdaptation.projectSettlement,
        [...damageSource.singleEncounterAdaptation.differencesFromPoe]);
    case 'active-mechanic':
      return result(runtimeProfile.profile + ' applies ' + fields,
        sourceRow.projectId==='cyclone'
          ? ['Custom Cyclone damage and action timing are retained by the explicit user exception (docs/边界.md).']
          : ['The evidenced effect is evaluated against the current encounter target.']);
    default:
      return empty;
  }
}

function phaseStatus(row) {
  const scope = classifyGemScope({
    effectId: row.effect, name: row.name, tags: row.tags ?? [],
    skillTypes: row.skillTypes ?? [], variantTypes: row.variantTypes ?? [],
  });
  const original=gem319Rows.find(gem=>gem.key===gem319Key(row.name,row.tags?.includes('support')));
  if(!original)return {...scope,completionStatus:'deferred',completionEligible:false,
    completionReason:'post-3.19-source-inventory',nextPhase:'仅保留数据，无获取入口'};
  if(!original.inBoundary)return {...scope,completionStatus:scope.completionStatus==='in-scope'
    ?'discarded':scope.completionStatus,completionEligible:false,
    completionReason:original.reason,nextPhase:'边界外，不接入'};
  return {...scope,phaseStatus:'in-scope',completionStatus:'in-scope',completionEligible:true,
    completionReason:'current-phase',nextPhase:null};
}

function colorFromRequirements(requirements) {
  return [
    requirements.strength > 0 ? 'red' : null,
    requirements.dexterity > 0 ? 'green' : null,
    requirements.intelligence > 0 ? 'blue' : null,
  ].filter(Boolean);
}

function countReasons(unresolvedRows) {
  const counts = {};
  for (const row of unresolvedRows) {
    for (const reason of row.unresolved) counts[reason] = (counts[reason] ?? 0) + 1;
  }
  return counts;
}

function slug(value) {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
