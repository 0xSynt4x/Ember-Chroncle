import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {pobGemRuntimeProfile} from './pob-gem-runtime-profile.mjs';
import {classifyGemScope,effectiveGemPhaseStatus} from './gem-scope.mjs';

const deploymentTypeBySourceType = new Map([
  ['Trap', {kind: 'trap', relationship: 'direct'}],
  ['Trapped', {kind: 'trap', relationship: 'direct'}],
  ['Trappable', {kind: 'trap', relationship: 'deployableBy'}],
  ['RemoteMined', {kind: 'mine', relationship: 'direct'}],
  ['Mineable', {kind: 'mine', relationship: 'deployableBy'}],
  ['SummonsTotem', {kind: 'totem', relationship: 'direct'}],
  ['TotemsAreBallistae', {kind: 'totem', relationship: 'direct'}],
  ['Totemable', {kind: 'totem', relationship: 'deployableBy'}],
  ['Brand', {kind: 'brand', relationship: 'direct'}],
  ['CreatesMinion', {kind: 'summon', relationship: 'direct'}],
  ['CreatesSentinelMinion', {kind: 'summon', relationship: 'direct'}],
]);

const triggerSourceTypes = new Set(['Trigger', 'Triggered', 'Triggerable']);
const durationStatPattern = /duration/i;
const baseDurationStatPattern = /^(?:secondary_)?base_.*duration$/i;
const countCapacityContextPattern = /trap|mine|totem|brand|minion|summon|skeleton|zombie|spectre|golem|relic|sentinel|ballista/i;
const countCapacityStatPattern = /(?:^|_)(?:number|count|limit|capacity)(?:_|$)|(?:^|_)(?:allowed|to_summon|explosions)(?:_|$)/i;
const displayOnlyStatPattern = /^quality_display_.*_is_gem$/i;

const definitionById = new Map(POB_GEM_DEFINITIONS.map(definition => [definition.id, definition]));
const sourceTypesById = new Map(POB_GEM_DEFINITIONS
  .filter(definition => definition.roles.includes('active'))
  .map(definition => [definition.id, GEM_LEVEL_DATA[definition.id]?.sourceSkillDefinition?.skillTypes ?? []]));

function isDeploymentCandidate(definition) {
  const sourceTypes = sourceTypesById.get(definition.id) ?? [];
  return definition.roles.includes('active')
    && sourceTypes.some(sourceType => deploymentTypeBySourceType.has(sourceType));
}

export const POB_DEPLOYMENT_PROFILE_CANDIDATE_IDS = Object.freeze(
  POB_GEM_DEFINITIONS.filter(isDeploymentCandidate).map(definition => definition.id),
);

const deploymentCandidateIdSet = new Set(POB_DEPLOYMENT_PROFILE_CANDIDATE_IDS);

function deploymentEvidence(sourceTypes) {
  return sourceTypes.flatMap(sourceType => {
    const classification = deploymentTypeBySourceType.get(sourceType);
    return classification ? [{sourceType, ...classification}] : [];
  });
}

function sourceStatNames(data, profile) {
  const definition = data.sourceSkillDefinition;
  return [...new Set([
    ...definition.stats,
    ...Object.keys(definition.constantStats?.value ?? {}),
    ...Object.keys(definition.qualityStats?.value ?? {}),
    ...Object.keys(profile.stats.sourceLevelValues),
    ...Object.keys(profile.stats.constant.values),
    ...Object.keys(profile.stats.quality.perQuality),
  ])];
}

function sourceStatEvidence(statNames, profile, sourcePath, matches) {
  return statNames.filter(matches).map(stat => {
    const hasLevelValue = Object.hasOwn(profile.stats.resolvedLevelValues, stat);
    const hasConstantValue = Object.hasOwn(profile.stats.constant.values, stat);
    const hasQualityValue = Object.hasOwn(profile.stats.quality.perQuality, stat);
    const hasMergedValue = Object.hasOwn(profile.stats.merged, stat);
    const present = hasLevelValue || hasConstantValue || hasQualityValue || hasMergedValue;

    return {
      stat,
      status: present ? 'present' : 'sourceMissing',
      ...(hasMergedValue ? {value: profile.stats.merged[stat]} : {}),
      ...(hasLevelValue ? {
        sourceLevelValue: profile.stats.sourceLevelValues[stat],
        resolvedLevelValue: profile.stats.resolvedLevelValues[stat],
      } : {}),
      ...(hasConstantValue ? {constantValue: profile.stats.constant.values[stat]} : {}),
      ...(hasQualityValue ? {qualityPerQuality: profile.stats.quality.perQuality[stat]} : {}),
      ...(!present ? {reason: 'The PoB definition names this stat, but no value is imported for the requested gem level.'} : {}),
      sourcePath,
    };
  });
}

function fieldStatus(entries, hasDirectValue, sourcePath, fieldName) {
  if (hasDirectValue || entries.some(entry => entry.status === 'present')) {
    return {status: 'present', sourcePath};
  }
  return {
    status: 'sourceMissing',
    reason: 'No level-specific PoB source value is available for ' + fieldName + '.',
    sourcePath,
  };
}

function durationProfile(profile, statNames, sourcePath) {
  const timing = profile.timing.duration;
  const durationStats = sourceStatEvidence(
    statNames,
    profile,
    sourcePath,
    stat => durationStatPattern.test(stat) && !displayOnlyStatPattern.test(stat),
  );
  const baseDurationStats = durationStats.filter(entry => baseDurationStatPattern.test(entry.stat));
  const modifiers = durationStats.filter(entry => !baseDurationStatPattern.test(entry.stat));
  const sourceDurationValues = baseDurationStats.filter(entry => entry.status === 'present');
  const status = fieldStatus(
    baseDurationStats,
    timing.status === 'present',
    sourcePath,
    'skill duration',
  );

  return {
    ...status,
    timing,
    sourceStats: baseDurationStats.map(entry => ({
      ...entry,
      unit: 'milliseconds',
      ...(entry.value !== undefined ? {seconds: entry.value / 1000} : {}),
    })),
    valuesSeconds: Object.fromEntries(sourceDurationValues
      .filter(entry => Number.isFinite(entry.value))
      .map(entry => [entry.stat, entry.value / 1000])),
    durationModifiers: modifiers,
  };
}

function countCapacityProfile(profile, statNames, sourcePath) {
  const countStats = sourceStatEvidence(
    statNames,
    profile,
    sourcePath,
    stat => countCapacityContextPattern.test(stat) && countCapacityStatPattern.test(stat),
  );
  return {
    ...fieldStatus(countStats, false, sourcePath, 'deployment count or capacity'),
    sourceStats: countStats,
  };
}

function sourceOperationProfile(profile, statNames, sourcePath, operationName, typeMatcher, statMatcher) {
  const sourceTypes = profile.skillTypes.filter(typeMatcher);
  const sourceStats = sourceStatEvidence(statNames, profile, sourcePath, statMatcher);
  const status = fieldStatus(sourceStats, sourceTypes.length > 0, sourcePath, operationName);
  return {...status, sourceTypes, sourceStats};
}

function missingRuntimeField(sourcePath, fieldName) {
  return {
    status: 'sourceMissing',
    reason: 'No PoB runtime profile is available to resolve ' + fieldName + '.',
    sourcePath,
  };
}

/** Return source-backed deployment data for one active PoB gem and level. */
const deploymentProfileCache = new Map();
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
export function pobGemDeploymentProfile(id, options = {}) {
  const level = options.level ?? 1;
  if (Number.isInteger(level) && level >= 1) {
    const key = id + '|' + level;
    const hit = deploymentProfileCache.get(key);
    if (hit !== undefined) return hit;
    const profile = deepFreeze(buildDeploymentProfile(id, options));
    if (deploymentProfileCache.size >= 1024)
      deploymentProfileCache.delete(deploymentProfileCache.keys().next().value);
    deploymentProfileCache.set(key, profile);
    return profile;
  }
  return buildDeploymentProfile(id, options);
}

function buildDeploymentProfile(id, options = {}) {
  if (!deploymentCandidateIdSet.has(id)) return null;

  const definition = definitionById.get(id);
  const data = GEM_LEVEL_DATA[id];
  const level = options.level ?? 1;
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError('PoB deployment profile level must be a positive integer.');
  }

  const sourceTypes = data.sourceSkillDefinition.skillTypes;
  const sourcePath = data.source;
  const levelRow = data.sourceLevelRows?.[level - 1];
  if (data.sourceLevelRows?.length && level > data.sourceLevelRows.length) {
    throw new RangeError('PoB deployment profile level must be within the imported source rows.');
  }

  const base = {
    id: definition.id,
    name: definition.name,
    phaseStatus: effectiveGemPhaseStatus(definition),
    phaseReason: effectiveGemPhaseStatus(definition) === 'in-scope'
      ? null : classifyGemScope({effectId:definition.effectId,
          tags:definition.tags ?? [], skillTypes:sourceTypes}).phaseReason,
    level,
    levelRequirement: levelRow?.levelRequirement ?? null,
    sourceIds: {
      gemId: definition.id,
      metadataId: definition.metadataId,
      effectId: definition.effectId,
      skillDefinitionPath: sourcePath,
    },
    sourceSkillTypes: [...sourceTypes],
  };

  if (effectiveGemPhaseStatus(definition) !== 'in-scope') {
    return {
      ...base,
      deploymentKinds: [...new Set(deploymentEvidence(sourceTypes).map(entry => entry.kind))],
      deploymentEvidence: deploymentEvidence(sourceTypes),
      runtimeProfileStatus: {
        status: 'phaseDeferred',
        phaseStatus: effectiveGemPhaseStatus(definition),
        reason: base.phaseReason,
      },
    };
  }

  if (!data.sourceLevelRows?.length || !levelRow) {
    return {
      ...base,
      deploymentKinds: [...new Set(deploymentEvidence(sourceTypes).map(entry => entry.kind))],
      deploymentEvidence: deploymentEvidence(sourceTypes),
      runtimeProfileStatus: {
        status: 'sourceMissing',
        reason: 'No PoB source level row is available for the in-scope deployment skill.',
        sourcePath,
      },
      duration: missingRuntimeField(sourcePath, 'duration'),
      countCapacity: missingRuntimeField(sourcePath, 'deployment count or capacity'),
      cooldown: missingRuntimeField(sourcePath, 'cooldown'),
      trigger: missingRuntimeField(sourcePath, 'trigger data'),
      detonation: missingRuntimeField(sourcePath, 'detonation data'),
    };
  }

  const profile = pobGemRuntimeProfile(id, {level});
  if (!profile) {
    return {
      ...base,
      deploymentKinds: [...new Set(deploymentEvidence(sourceTypes).map(entry => entry.kind))],
      deploymentEvidence: deploymentEvidence(sourceTypes),
      runtimeProfileStatus: {
        status: 'sourceMissing',
        reason: 'The in-scope PoB gem has no runtime profile.',
        sourcePath,
      },
      duration: missingRuntimeField(sourcePath, 'duration'),
      countCapacity: missingRuntimeField(sourcePath, 'deployment count or capacity'),
      cooldown: missingRuntimeField(sourcePath, 'cooldown'),
      trigger: missingRuntimeField(sourcePath, 'trigger data'),
      detonation: missingRuntimeField(sourcePath, 'detonation data'),
    };
  }

  const evidence = deploymentEvidence(sourceTypes);
  const statNames = sourceStatNames(data, profile);
  return {
    ...base,
    deploymentKinds: [...new Set(evidence.map(entry => entry.kind))],
    deploymentEvidence: evidence,
    runtimeProfileStatus: {status: 'present', phaseStatus: profile.phaseStatus},
    duration: durationProfile(profile, statNames, sourcePath),
    countCapacity: countCapacityProfile(profile, statNames, sourcePath),
    cooldown: profile.timing.cooldown,
    trigger: sourceOperationProfile(
      profile,
      statNames,
      sourcePath,
      'trigger data',
      type => triggerSourceTypes.has(type),
      stat => /trigger/i.test(stat),
    ),
    detonation: sourceOperationProfile(
      profile,
      statNames,
      sourcePath,
      'detonation data',
      type => /detonat/i.test(type),
      stat => /detonat/i.test(stat),
    ),
  };
}
