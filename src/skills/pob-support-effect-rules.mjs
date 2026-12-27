import { POB_GEM_DEFINITIONS } from '../data/pob-gem-definitions.mjs';
import { POB_ACTIVE_GEM_CATALOG_COUNTS } from '../data/pob-active-gem-catalog.mjs';
import { GEM_LEVEL_DATA } from '../data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_SUPPORT_STAT_RULES, POB_SUPPORT_FIELD_BOUNDARIES} from './pob-support-stat-rules.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';
import {effectiveGemPhaseStatus,isWiredGemId} from './gem-scope.mjs';

const definitionSourcePath = 'src/data/pob-gem-definitions.mjs#POB_GEM_DEFINITIONS';
const levelDataSourcePath = 'src/data/gem-level-data.mjs#GEM_LEVEL_DATA';

const runtimeByEffect = new Map(POB_SUPPORT_GEMS.filter(row => row.phaseStatus === 'in-scope' || isWiredGemId(row.id))
  .map(row => [row.effectId, row.projectSupportId ?? row.id]));

function fieldRecord(fields, sourceKind, statId, sourcePath) {
  const key = sourceKind + '|' + statId;
  let field = fields.get(key);
  if (!field) {
    field = { sourceKind, statId, sourcePath, valuesByLevel: {} };
    fields.set(key, field);
  }
  return field;
}

function sourceStatTable(definition, data, kind) {
  const property = kind === 'quality' ? 'qualityStats' : 'constantStats';
  return {
    values: data.sourceSkillDefinition?.[property]?.value ?? {},
    path: 'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceSkillDefinition.' + property + '.value',
  };
}

function collectFields(definition, data) {
  const fields = new Map();
  const levelRows = data.sourceLevelRows ?? [];
  for (const row of levelRows) {
    for (const [statId, value] of Object.entries(row.statValues ?? {})) {
      fieldRecord(fields, 'level', statId,
        'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceLevelRows[level - 1].statValues[' + JSON.stringify(statId) + ']')
        .valuesByLevel[row.level] = value;
    }
  }
  for (const row of levelRows) {
    const manaMultiplier = row.sourceFields?.manaMultiplier;
    if (manaMultiplier !== undefined) {
      fieldRecord(fields, 'manaMultiplier', 'manaMultiplier',
        'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceLevelRows[level - 1].sourceFields.manaMultiplier')
        .valuesByLevel[row.level] = manaMultiplier;
    }
  }
  for (const row of levelRows) {
    for (const stat of ['cooldown', 'storedUses', 'manaReservationPercent']) {
      if (!Object.hasOwn(row.sourceFields, stat)) continue;
      fieldRecord(fields, 'timing', stat,
        'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceLevelRows[level - 1].sourceFields.' + stat)
        .valuesByLevel[row.level] = row.sourceFields[stat];
    }
  }
  const skillDefinition = data.sourceSkillDefinition ?? {};
  const declaredStats = skillDefinition.stats ?? [];
  for (const statId of declaredStats) {
    const found = [...fields.values()].some(field => field.statId === statId);
    if (!found) fieldRecord(fields, 'declared', statId,
      'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceSkillDefinition.stats');
  }
  const sourceQuality = sourceStatTable(definition, data, 'quality');
  for (const [statId, value] of Object.entries(sourceQuality.values)) {
    fieldRecord(fields, 'quality', statId,
      sourceQuality.path + '[' + JSON.stringify(statId) + ']')
      .value = value;
  }
  const sourceConstants = sourceStatTable(definition, data, 'constant');
  for (const [statId, value] of Object.entries(sourceConstants.values)) {
    fieldRecord(fields, 'constant', statId,
      sourceConstants.path + '[' + JSON.stringify(statId) + ']')
      .value = value;
  }
  const flags = new Set([...(skillDefinition.baseFlags ?? []), ...(data.constantFlags ?? [])]);
  for (const statId of flags) {
    fieldRecord(fields, 'flag', statId,
      'GEM_LEVEL_DATA[' + JSON.stringify(definition.id) + '].sourceSkillDefinition.baseFlags / constantFlags')
      .value = true;
  }
  return [...fields.values()];
}

function secondaryFields(definition, rule) {
  const fields = [];
  const path = 'POB_SUPPORT_SECONDARY.' + definition.effectId + '.';
  const add = (sourceKind, statId, property, value, valuesByLevel = {}) => {
    fields.push({sourceKind, statId, sourcePath: path + property, value, valuesByLevel,
      role: 'secondary', sourceEffectId: rule.effectId});
  };
  if (rule.values) add('level', rule.stat, 'values[level - 1]', undefined,
    Object.fromEntries(rule.values.map((value, index) => [index + 1, value])));
  for (const [stat, value] of Object.entries(rule.qualityStats ?? {})) add('quality', stat, 'qualityStats[' + JSON.stringify(stat) + ']', value);
  for (const [stat, value] of Object.entries(rule.constantStats ?? {})) add('constant', stat, 'constantStats[' + JSON.stringify(stat) + ']', value);
  for (const stat of rule.flags) add('declared', stat, 'flags', true);
  for (const stat of ['manaMultiplier', 'cooldown', 'storedUses']) {
    if (rule[stat] !== undefined) add(stat === 'manaMultiplier' ? stat : 'timing', stat, stat, rule[stat]);
  }
  return fields;
}

const boundaryReasons = {
  pvp: 'PvP-only modifier. The encounter enemy is a monster.',
  display: 'PoB presentation or client visual marker without a numerical PvE effect.',
  spatial: 'The single encounter has no terrain or target coordinates. Spread, range and selection geometry are omitted.',
};

const timingTargets = {
  cooldown: 'cooldownSeconds', storedUses: 'storedUses', manaReservationPercent: 'cost.manaReservationPercent',
};

function classifyField(definition, field) {
  const {sourcePath, sourceKind, statId} = field;
  if (effectiveGemPhaseStatus(definition) !== 'in-scope') return {status: 'deferred', reason: definition.phaseReason, sourcePath};
  const runtimeSupportId = runtimeByEffect.get(definition.effectId);
  if ((sourceKind === 'level' || sourceKind === 'timing' || sourceKind === 'manaMultiplier') && field.value === undefined) {
    const missingLevels = GEM_LEVEL_DATA[definition.id].sourceLevelRows.map(row => row.level)
      .filter(level => !Object.hasOwn(field.valuesByLevel, level));
    // Enlighten L1 has no multiplier modifier. CalcActiveSkill only adds the
    // mod on rows where the field exists. Keep the absent level observable.
    if (missingLevels.length && sourceKind !== 'manaMultiplier') return {
      status: 'sourceMissing', sourcePath, missingLevels, reason: 'PoB omits this numeric input at the listed levels.',
    };
    if (missingLevels.length) field.notApplicableLevels = missingLevels;
  }
  const boundary = POB_SUPPORT_FIELD_BOUNDARIES[statId];
  if (boundaryReasons[boundary]) return {status: 'unsupported', notApplicable: true, sourcePath,
    reason: boundaryReasons[boundary], scope: boundary};
  const base = {status: 'mapped', sourcePath, runtimeSupportId, exactSemanticMatch: true};
  if (sourceKind === 'manaMultiplier') return {...base, target: 'gemSupportManaMultiplier',
    unit: '1 + source percentage / 100', scale: 0.01, offset: 1,
    enginePath: 'src/skills/pob-support-cost.mjs#pobSupportCostInfo'};
  if (boundary === 'weapon') return {...base, target: 'eligible weapon family', unit: 'eligibility', scale: 1,
    enginePath: 'src/skills/pob-support-eligibility.mjs#pobSupportEligible'};
  const rule = POB_SUPPORT_STAT_RULES[statId];
  const enginePath = 'src/skills/pob-support-runtime.mjs#applyPobSupportSourceEffects';
  if (sourceKind === 'timing' && timingTargets[statId]) return {...base, enginePath,
    target: 'supportBonuses.' + timingTargets[statId], unit: 'source units', scale: 1};
  if (!rule || !runtimeSupportId) return {status: 'unsupported', sourcePath, reason: 'No exact support consumer for this source field.'};
  return {...base, enginePath, target: 'supportBonuses.' + rule.targets[0], targets: rule.targets,
    condition: rule.condition, operation: rule.mode, unit: rule.unit, scale: rule.scale};
}

function makeProfile(definition) {
  const data = GEM_LEVEL_DATA[definition.id];
  const fields = data ? collectFields(definition, data) : [];
  const secondary = POB_SUPPORT_SECONDARY[definition.effectId];
  if (secondary) fields.push(...secondaryFields(definition, secondary));
  if (!fields.length) {
    fields.push({ sourceKind: 'definition', statId: '(source profile)', sourcePath: levelDataSourcePath });
  }
  const dispositions = fields.map(field => ({
    ...field,
    disposition: data ? classifyField(definition, field) : {
      status: 'sourceMissing',
      reason: 'No GEM_LEVEL_DATA record exists for this PoB support candidate.',
      sourcePath: levelDataSourcePath,
    },
  }));
  const unsupported = dispositions.filter(field => field.disposition.status === 'unsupported').length;
  const sourceMissing = dispositions.filter(field => field.disposition.status === 'sourceMissing').length;
  const fullyMapped = effectiveGemPhaseStatus(definition) === 'in-scope'
    && dispositions.length > 0
    && dispositions.every(field => field.disposition.status === 'mapped');
  return {
    id: definition.id,
    name: definition.name,
    metadataId: definition.metadataId,
    sourceEffectId: definition.effectId,
    sourceGemDefinitionPath: definitionSourcePath,
    sourceLevelDataPath: data?.source ?? null,
    sourceLevelDataModule: levelDataSourcePath,
    phaseStatus: effectiveGemPhaseStatus(definition),
    phaseReason: definition.phaseReason,
    poeEligibilityTags: [...definition.tags],
    requireSkillTypes: [...(data?.requireSkillTypes ?? [])],
    excludeSkillTypes: [...(data?.excludeSkillTypes ?? [])],
    addSkillTypes: [...(data?.addSkillTypes ?? [])],
    runtimeSupportId: effectiveGemPhaseStatus(definition) === 'in-scope' ? runtimeByEffect.get(definition.effectId) ?? null : null,
    fields: dispositions,
    profileStatus: fullyMapped ? 'fully-mapped' : effectiveGemPhaseStatus(definition) === 'in-scope' ? 'unresolved' : effectiveGemPhaseStatus(definition),
    fieldCounts: {
      total: dispositions.length,
      mapped: dispositions.filter(field => field.disposition.status === 'mapped').length,
      unsupported,
      sourceMissing,
      deferred: dispositions.filter(field => field.disposition.status === 'deferred').length,
      runtimeInputDisconnected: dispositions.filter(field => field.runtimeInputConnected === false).length,
    },
  };
}

const supportDefinitions = POB_GEM_DEFINITIONS.filter(definition => definition.roles.includes('support'));
export const POB_SUPPORT_EFFECT_PROFILES = supportDefinitions.map(makeProfile);
export const POB_SUPPORT_EFFECT_PROFILE_COUNTS = Object.freeze({
  sourceRecords: POB_GEM_DEFINITIONS.length,
  activePersistentCandidates: POB_ACTIVE_GEM_CATALOG_COUNTS.activePersistentCandidates,
  supportCandidates: supportDefinitions.length,
  baselineEquation: POB_GEM_DEFINITIONS.length + ' = '
    + POB_ACTIVE_GEM_CATALOG_COUNTS.activePersistentCandidates + ' + ' + supportDefinitions.length,
  phaseStatus: Object.freeze(Object.fromEntries(
    ['in-scope', 'deferred', 'user-deferred'].map(status => [
      status,
      POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.phaseStatus === status).length,
    ]),
  )),
  fullyMapped: POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.profileStatus === 'fully-mapped').length,
  unresolved: POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.profileStatus === 'unresolved').length,
  runtimeEffectMapped: POB_SUPPORT_EFFECT_PROFILES.filter(profile => profile.phaseStatus === 'in-scope' && profile.runtimeSupportId).length,
  sourceMissingFields: POB_SUPPORT_EFFECT_PROFILES.reduce((total, profile) => total + profile.fieldCounts.sourceMissing, 0),
  unsupportedFields: POB_SUPPORT_EFFECT_PROFILES.reduce((total, profile) => total + profile.fieldCounts.unsupported, 0),
  runtimeInputDisconnectedFields: POB_SUPPORT_EFFECT_PROFILES.reduce((total, profile) => total + profile.fieldCounts.runtimeInputDisconnected, 0),
});

export function resolvePobSupportEffectProfile(id) {
  const profile = POB_SUPPORT_EFFECT_PROFILES.find(entry => entry.id === id || entry.runtimeSupportId === id);
  if (!profile) throw new RangeError('Unknown PoB support candidate: ' + id);
  return profile;
}
