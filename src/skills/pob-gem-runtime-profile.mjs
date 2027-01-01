import {
  DAMAGE_BASE,
  DAMAGE_INCREMENT,
  GEM_LEVEL_DATA,
  GEM_LEVEL_SOURCE_SHA256,
} from '../data/gem-level-data.mjs';
import {
  POB_GEM_DEFINITIONS,
  POB_GEM_DEFINITION_SOURCE_SHA256,
} from '../data/pob-gem-definitions.mjs';
import {POB_ACTIVE_GEMS} from '../data/pob-active-gem-catalog.mjs';
import {effectiveGemPhaseStatus} from './gem-scope.mjs';
import {deepFreeze,indexById} from '../core/util.mjs';

// These requirements are imported from the exact PoB skill declarations by
// tools/import-pob-active-gem-catalog.mjs. Keep the runtime profile on that
// source-backed catalog instead of maintaining a separate effect-id table.
const sourceWeaponRequirementsById = new Map(
  POB_ACTIVE_GEMS
    .filter(gem => gem.weaponRequirements)
    .map(gem => [gem.id, gem.weaponRequirements]),
);

const runtimeDefinitions = POB_GEM_DEFINITIONS.filter(gem =>
  effectiveGemPhaseStatus(gem) === 'in-scope'
  && gem.roles.some(role => role === 'active' || role === 'persistent'));
const definitionById = indexById(runtimeDefinitions);

export const POB_GEM_RUNTIME_PROFILE_IDS = Object.freeze(runtimeDefinitions.map(gem => gem.id));

function statusEvidence(status, extra = {}) {
  return status ? {...status, ...extra} : {
    status: 'sourceMissing',
    reason: 'The imported PathOfBuilding-dev record does not expose a status for this field.',
    ...extra,
  };
}

function sourceStatTable(definition, field) {
  const table = definition[field];
  if (!table || table.status !== 'present') return {status: table?.status ?? 'sourceMissing', values: {}};
  return {status: 'present', values: table.value};
}

function roundLikePathOfBuilding(value) {
  return Math.floor(value + 0.5);
}

function sourceLevelStatValues(data, rowIndex, actorLevel) {
  const row = data.sourceLevelRows[rowIndex];
  const rows = data.sourceLevelRows;
  const statNames = data.sourceSkillDefinition.stats;
  const nativeBase = data.sourceSkillDefinition.baseEffectiveness;
  const nativeIncrement = data.sourceSkillDefinition.incrementalEffectiveness;
  const baseValue = nativeBase.status === 'present' ? nativeBase.value : 1;
  const incrementValue = nativeIncrement.status === 'present' ? nativeIncrement.value : 0;
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * (actorLevel - 1))
    * baseValue * (1 + incrementValue) ** (actorLevel - 1);
  const values = {};
  const resolutions = {};

  // CalcTools.lua iterates every declared stat and uses `level[index] or 1`.
  // Some numeric columns are omitted as well as flags (3.19 Vaal Lightning
  // Strike level 1 omits both lightning endpoints and its projectile count).
  // Keep source rows untouched; resolve the source's implicit values here.
  const declaredStats = new Set([...statNames, ...Object.keys(row.statValues)]);
  for (const stat of declaredStats) {
    const sourceValue = row.statValues[stat];
    const statIndex = statNames.indexOf(stat);
    const interpolation = row.statInterpolation?.[statIndex] ?? 1;
    let value = sourceValue ?? 1;
    let method = sourceValue === undefined ? 'pob-default-stat-value' : 'source-level-value';

    if (interpolation === 3) {
      value = roundLikePathOfBuilding(effectiveness * value);
      method = 'pob-damage-effectiveness';
    } else if (interpolation === 2) {
      const nextRow = rows[rowIndex + 1] ?? row;
      const nextValue = nextRow.statValues[stat];
      const currentRequirement = row.levelRequirement;
      const nextRequirement = nextRow.levelRequirement;
      if (Number.isFinite(nextValue) && nextRequirement !== currentRequirement) {
        value = roundLikePathOfBuilding(value
          + (nextValue - value) * (actorLevel - currentRequirement)
            / (nextRequirement - currentRequirement));
        method = 'pob-linear-actor-level-interpolation';
      }
    }

    values[stat] = value;
    resolutions[stat] = {
      status: 'present',
      sourceValue,
      value,
      interpolation,
      method,
      sourceIndex: statIndex,
    };
  }

  return {
    values,
    resolutions,
    nativeEffectiveness: {
      status: nativeBase.status === 'present' && nativeIncrement.status === 'present'
        ? 'present'
        : 'sourceMissing',
      baseEffectiveness: statusEvidence(nativeBase),
      incrementalEffectiveness: statusEvidence(nativeIncrement),
      resolvedValue: effectiveness,
      pobFallbacks: {
        baseEffectiveness: nativeBase.status === 'present' ? null : 1,
        incrementalEffectiveness: nativeIncrement.status === 'present' ? null : 0,
      },
      sourcePath: data.source,
      runtimeSourcePath: 'PathOfBuilding-dev/src/Modules/CalcTools.lua',
    },
  };
}

function qualityStatValues(quality, sourceTable) {
  if (sourceTable.status !== 'present') return {};
  return Object.fromEntries(Object.entries(sourceTable.values).map(([stat, perQuality]) => [
    stat,
    Math.trunc(perQuality * quality),
  ]));
}

// Sum a gem's level/quality/constant stat tables into one table.
// Not util.mergeStatValues (target/stats/scale accumulation into a
// stat pool with more/less multiplication) — same name, different
// meaning, hence the distinct name.
function mergeGemStatValueTables(levelValues, qualityValues, constantValues) {
  const merged = {...levelValues};
  for (const values of [qualityValues, constantValues]) {
    for (const [stat, value] of Object.entries(values)) merged[stat] = (merged[stat] ?? 0) + value;
  }
  return merged;
}

function levelSequence(data, quality, requestedActorLevel, qualityTable, constantTable) {
  const qualityValues = qualityStatValues(quality, qualityTable);
  const constantValues = {...constantTable.values};
  return data.sourceLevelRows.map((row, rowIndex) => {
    const actorLevel = requestedActorLevel ?? row.levelRequirement;
    const levelStats = sourceLevelStatValues(data, rowIndex, actorLevel);
    return {
      level: row.level,
      levelRequirement: row.levelRequirement,
      actorLevel,
      sourceValues: [...row.values],
      sourceStatValues: {...row.statValues},
      resolvedLevelValues: levelStats.values,
      statResolutions: levelStats.resolutions,
      statInterpolation: row.statInterpolation ? [...row.statInterpolation] : undefined,
      qualityValues: {...qualityValues},
      constantValues: {...constantValues},
      mergedValues: mergeGemStatValueTables(levelStats.values, qualityValues, constantValues),
      sourceFields: structuredClone(row.sourceFields),
    };
  });
}

function sourceField(data, rowIndex, key) {
  const row = data.sourceLevelRows[rowIndex];
  const levelValue = row.sourceFields[key];
  if (levelValue !== undefined) return {status: 'present', value: levelValue, location: 'sourceLevelRows'};

  const levelTiming = data.sourceSkillDefinition.timing?.byLevel?.[rowIndex]?.[key];
  if (levelTiming !== undefined) return {status: 'present', value: levelTiming, location: 'sourceSkillDefinition.timing.byLevel'};

  const topLevelTiming = data.sourceSkillDefinition.timing?.topLevel?.[key];
  if (topLevelTiming !== undefined) return {status: 'present', value: topLevelTiming, location: 'sourceSkillDefinition.timing.topLevel'};

  return statusEvidence(data.sourceFieldStatus?.['timing.' + key] ?? data.sourceFieldStatus?.[key]);
}

function sourceTiming(data, rowIndex) {
  const units = data.timing?.units ?? {};
  return Object.fromEntries(['castTime', 'attackTime', 'baseAttackTime', 'attackSpeed', 'attackSpeedMultiplier', 'cooldown', 'duration']
    .map(key => {
      const source = sourceField(data, rowIndex, key);
      return [key, {
        ...source,
        ...(units[key] ? {unit: units[key]} : {}),
        sourcePath: data.source,
      }];
    }));
}

function sourceResourceCosts(data, rowIndex) {
  const sourceCost = data.sourceLevelRows[rowIndex].sourceFields.cost;
  const status = data.sourceFieldStatus.cost;
  const resources = data.sourceFieldStatus.costResources ?? {};
  const byResource = Object.fromEntries(Object.entries(resources).map(([resource, evidence]) => {
    if (sourceCost && Object.hasOwn(sourceCost, resource)) {
      return [resource, {status: 'present', value: sourceCost[resource], sourcePath: data.source}];
    }
    if (sourceCost) return [resource, statusEvidence({
      status: 'notApplicable',
      reason: evidence.notApplicableReason ?? 'The PoB cost table for this level does not list this resource.',
    }, {sourcePath: data.source})];
    return [resource, statusEvidence({
      status: 'sourceMissing',
      reason: evidence.sourceMissingReason ?? status.reason ?? 'The PoB source level has no cost table.',
    }, {sourcePath: data.source})];
  }));

  return {
    costTable: sourceCost === undefined
      ? statusEvidence(status, {sourcePath: data.source})
      : {status: 'present', values: {...sourceCost}, sourcePath: data.source},
    resources: byResource,
    manaMultiplier: sourceField(data, rowIndex, 'manaMultiplier'),
  };
}

function sourceReservation(data, rowIndex) {
  return Object.fromEntries(['manaReservationPercent', 'lifeReservationPercent', 'manaReservationFlat', 'lifeReservationFlat', 'reservationPercent']
    .map(key => [key, {
      ...statusEvidence(data.sourceFieldStatus[key]),
      ...(data.sourceLevelRows[rowIndex].sourceFields[key] !== undefined
        ? {value: data.sourceLevelRows[rowIndex].sourceFields[key], status: 'present'}
        : {}),
      sourcePath: data.source,
    }]));
}

function sourceVaalSoulData(data, rowIndex, costs) {
  const storedUses = sourceField(data, rowIndex, 'storedUses');
  const vaalStoredUses = sourceField(data, rowIndex, 'vaalStoredUses');
  const souls = costs.resources.Soul ?? statusEvidence(null, {sourcePath: data.source});
  return {
    soulCost: souls,
    storedUses: storedUses.status === 'present' ? storedUses : vaalStoredUses,
    vaalStoredUses,
    soulPreventionDuration: {
      ...sourceField(data, rowIndex, 'soulPreventionDuration'),
      unit: 'seconds',
      sourcePath: data.source,
    },
  };
}

function hitDamageRanges(data, values) {
  const ranges = new Map();
  const sourceStats = [...new Set([...data.sourceSkillDefinition.stats, ...Object.keys(values)])];
  for (const stat of sourceStats) {
    const match = /^(?:spell|attack)_(minimum|maximum)_(base|added)_(physical|fire|cold|lightning|chaos)_damage(?:_(.*))?$/.exec(stat);
    if (!match) continue;
    const [, endpoint, category, damageType, suffix = ''] = match;
    const key = [category, damageType, suffix].join('|');
    if (!ranges.has(key)) ranges.set(key, {category, damageType, suffix});
    if (Object.hasOwn(values, stat)) ranges.get(key)[endpoint] = {stat, value: values[stat]};
  }

  return [...ranges.values()].map(range => ({
    category: range.category,
    damageType: range.damageType,
    ...(range.suffix ? {sourceSuffix: range.suffix} : {}),
    status: range.minimum && range.maximum ? 'present' : 'sourceMissing',
    minimum: range.minimum?.value,
    maximum: range.maximum?.value,
    minimumSourceStat: range.minimum?.stat,
    maximumSourceStat: range.maximum?.stat,
    ...(range.minimum && range.maximum ? {} : {
      reason: 'The PoB skill definition does not provide both source endpoints for this damage range.',
    }),
    sourcePath: data.source,
  }));
}

function damageOverTimeStats(data, values) {
  return Object.entries(values)
    .filter(([stat]) => /^(?:secondary_)?base_(?:physical|fire|cold|lightning|chaos)_damage_to_deal_per_minute$/.test(stat))
    .map(([stat, value]) => ({
      stat,
      value,
      ...(stat.includes('damage_to_deal_per_minute') ? {
        unit: 'damage-per-minute',
        damagePerSecond: value / 60,
      } : {unit: 'source-stat-value'}),
      sourcePath: data.source,
    }));
}

function sourceStatisticEvidence(values, pattern) {
  const names = Object.keys(values).filter(stat => pattern.test(stat));
  return names.map(stat => ({stat, value: values[stat]}));
}

function hitTopology(definition, data, values) {
  const types = new Set(data.sourceSkillDefinition.skillTypes);
  const projectiles = sourceStatisticEvidence(values, /^(?:base_number_of_projectiles|number_of_additional_projectiles|number_of_projectiles_override|base_number_of_projectiles_in_spiral_nova)$/);
  const chains = sourceStatisticEvidence(values, /(?:^|_)(?:number_of_chains|additional_beam_only_chains|pact_skill_additional_beam_only_chains)$/);
  const bounces = sourceStatisticEvidence(values, /(?:^|_)number_of_bounces(?:_|$)|(?:^|_)bounce_count(?:_|$)/);
  const repeats = sourceStatisticEvidence(values, /(?:number_of_repeats|repeat_count|additional_hits)/);
  const baseProjectiles = projectiles.find(entry => entry.stat === 'base_number_of_projectiles');
  const overriddenProjectiles = projectiles.find(entry => entry.stat === 'number_of_projectiles_override');
  const additionalProjectiles = projectiles.find(entry => entry.stat === 'number_of_additional_projectiles');
  const projectedCount = overriddenProjectiles
    ? {status: 'present', value: overriddenProjectiles.value, sourceStat: overriddenProjectiles.stat}
    : baseProjectiles
      ? {
        status: 'present',
        value: baseProjectiles.value + (additionalProjectiles?.value ?? 0),
        sourceStats: [baseProjectiles.stat, ...(additionalProjectiles ? [additionalProjectiles.stat] : [])],
      }
      : additionalProjectiles && types.has('Projectile')
        // 3.19 rows list additional projectiles on a one-projectile base.
        ? {status: 'present', value: 1 + additionalProjectiles.value,
          sourceStats: [additionalProjectiles.stat]}
      : statusEvidence(projectiles.length
      ? {status: 'sourceMissing', reason: 'PoB supplies projectile modifiers but no base_number_of_projectiles value.'}
      : {status: types.has('Projectile') ? 'sourceMissing' : 'notApplicable', reason: types.has('Projectile')
        ? 'PoB marks the skill as a projectile but its imported source stats have no base projectile count.'
        : 'The PoB skill types and imported source stats specify no projectile count.'});
  const metric = (evidence, applies, reason) => evidence.length
    ? {status: 'present', sourceValues: evidence}
    : {status: applies ? 'sourceMissing' : 'notApplicable', sourceValues: [], reason};

  return {
    projectiles: {
      status: projectiles.length ? 'present' : types.has('Projectile') ? 'sourceMissing' : 'notApplicable',
      count: projectedCount,
      sourceValues: projectiles,
    },
    chains: metric(chains, types.has('Chains'), 'No PoB source chain count is imported.'),
    bounces: metric(bounces, false, 'No PoB source bounce-count stat is imported.'),
    repeats: metric(repeats, types.has('Multistrikeable'), 'No PoB source repeat or additional-hit stat is imported.'),
    sourcePath: data.source,
    definitionId: definition.id,
  };
}

function mechanicEvidence(skillTypes, statNames, typePattern, statPattern, sourcePath) {
  const matchedTypes = skillTypes.filter(type => typePattern.test(type));
  const matchedStats = statNames.filter(stat => statPattern.test(stat));
  const evidence = [
    ...matchedTypes.map(type => ({kind: 'skillType', value: type})),
    ...matchedStats.map(stat => ({kind: 'stat', value: stat})),
  ];
  return {
    status: evidence.length ? 'present' : 'notApplicable',
    evidence,
    sourcePath,
  };
}

function sourceMechanics(data) {
  const skillTypes = data.sourceSkillDefinition.skillTypes;
  const statNames = data.sourceSkillDefinition.stats;
  return {
    ground: mechanicEvidence(skillTypes, statNames, /Ground|ChillingArea|CausesBurning/, /ground/i, data.source),
    corpses: mechanicEvidence(skillTypes, statNames, /Corpse/, /corpse/i, data.source),
    deployment: {
      direct: mechanicEvidence(skillTypes, statNames,
        /^(?:Trap|Trapped|RemoteMined|SummonsTotem|TotemsAreBallistae|CreatesMinion|Brand|Orb)$/, /^$/, data.source),
      canBeDeployedBy: mechanicEvidence(skillTypes, statNames,
        /^(?:Trappable|Mineable|Totemable)$/, /^$/, data.source),
    },
  };
}

function unresolvedMechanics(data, hitDamage, dotStats, topology, nativeEffectiveness) {
  const unresolved = [];
  const weaponDamageSource = data.sourceSkillDefinition.skillTypes.includes('Attack')
    && data.sourceLevelRows.some(row => Object.hasOwn(row.sourceFields, 'baseMultiplier')
      || Object.hasOwn(row.sourceFields, 'damageEffectiveness'));
  if ((data.sourceSkillDefinition.skillTypes.includes('Damage') || weaponDamageSource) && hitDamage.length === 0) {
    unresolved.push({
      mechanic: 'hit-damage',
      status: 'sourceMissing',
      reason: 'PoB supplies no imported level-based min/max damage stat pair. Weapon-derived base damage requires the runtime weapon.',
      sourcePath: data.source,
    });
  }
  for (const range of hitDamage) {
    if (range.status !== 'present') unresolved.push({mechanic: 'hit-damage-range', ...range});
  }
  if (data.sourceSkillDefinition.skillTypes.includes('DamageOverTime') && dotStats.length === 0) {
    unresolved.push({
      mechanic: 'damage-over-time',
      status: 'sourceMissing',
      reason: 'PoB tags this skill as DamageOverTime but the imported source rows contain no supported DoT statistic.',
      sourcePath: data.source,
    });
  }
  if (topology.projectiles.status === 'sourceMissing') {
    unresolved.push({mechanic: 'projectile-hit-count', ...topology.projectiles});
  }
  if (nativeEffectiveness.status === 'sourceMissing'
    && data.sourceLevelRows.some(row => row.statInterpolation?.includes(3))) {
    unresolved.push({
      mechanic: 'native-damage-effectiveness-source',
      status: 'sourceMissing',
      reason: 'PoB CalcTools applies its documented 1/0 fallback, but the gem definition omits native effectiveness source fields.',
      sourcePath: data.source,
    });
  }
  return unresolved;
}

function weaponTypes(definition, data) {
  const requirements = sourceWeaponRequirementsById.get(definition.id);
  const sourceValues = requirements?.weaponTypes;
  return sourceValues
    ? {
      status: 'present',
      values: [...sourceValues],
      requirements: structuredClone(requirements),
      sourcePath: data.source,
      sourceHash: GEM_LEVEL_SOURCE_SHA256['PathOfBuilding-dev/src/Data/' + data.source] ?? null,
      extraction: 'source-backed PoB active gem weaponRequirements',
    }
    : {
      status: 'notApplicable',
      reason: 'The exact PoB skill definition does not declare weaponTypes.',
      sourcePath: data.source,
      sourceHash: GEM_LEVEL_SOURCE_SHA256['PathOfBuilding-dev/src/Data/' + data.source] ?? null,
    };
}

function profileFor(definition, data, level, quality, requestedActorLevel) {
  const rowIndex = level - 1;
  const row = data.sourceLevelRows[rowIndex];
  const actorLevel = requestedActorLevel ?? row.levelRequirement;
  const sourceDefinition = data.sourceSkillDefinition;
  const levelStats = sourceLevelStatValues(data, rowIndex, actorLevel);
  const qualityTable = sourceStatTable(sourceDefinition, 'qualityStats');
  const constantTable = sourceStatTable(sourceDefinition, 'constantStats');
  const qualityValues = qualityStatValues(quality, qualityTable);
  const constantValues = {...constantTable.values};
  const mergedValues = mergeGemStatValueTables(levelStats.values, qualityValues, constantValues);
  const costs = sourceResourceCosts(data, rowIndex);
  const damageRanges = hitDamageRanges(data, mergedValues);
  const dotStats = damageOverTimeStats(data, mergedValues);
  const hitCounts = hitTopology(definition, data, mergedValues);
  const mechanics = sourceMechanics(data);
  const baseEffectivenessStatus = levelStats.nativeEffectiveness;

  return {
    id: definition.id,
    metadataId: definition.metadataId,
    effectId: definition.effectId,
    name: definition.name,
    roles: [...definition.roles],
    category: definition.definitionCategory,
    phaseStatus: effectiveGemPhaseStatus(definition),
    phaseReason: definition.phaseReason,
    level,
    levelRequirement: row.levelRequirement,
    levelRequirements: data.requirements ? [...data.requirements] : [],
    gemAttributeRequirements: structuredClone(data.sourceGem.requirements),
    levelSequence: levelSequence(data, quality, requestedActorLevel, qualityTable, constantTable),
    quality,
    actorLevel,
    tags: [...definition.tags],
    skillTypes: [...sourceDefinition.skillTypes],
    sourceBaseFlags: [...sourceDefinition.baseFlags],
    grantedEffects: definition.secondaryEffectId ? [definition.effectId, definition.secondaryEffectId] : [definition.effectId],
    timing: sourceTiming(data, rowIndex),
    costs,
    reservation: sourceReservation(data, rowIndex),
    vaal: sourceVaalSoulData(data, rowIndex, costs),
    weaponTypes: weaponTypes(definition, data),
    hitCounts,
    damage: {
      addedDamageEffectiveness: row.sourceFields.damageEffectiveness === undefined
        ? statusEvidence(data.sourceFieldStatus.damageEffectiveness, {sourcePath: data.source})
        : {status: 'present', value: row.sourceFields.damageEffectiveness, sourcePath: data.source},
      nativeEffectiveness: baseEffectivenessStatus,
      hitRanges: damageRanges,
      damageOverTime: dotStats,
    },
    mechanics,
    stats: {
      sourceLevelValues: {...row.statValues},
      resolvedLevelValues: levelStats.values,
      statResolutions: levelStats.resolutions,
      quality: {status: qualityTable.status, perQuality: {...qualityTable.values}, values: qualityValues},
      constant: {status: constantTable.status, values: constantValues},
      merged: mergedValues,
    },
    sourceEvidence: {
      gemDefinitionPath: 'PathOfBuilding-dev/src/Data/Gems.lua',
      skillDefinitionPath: 'PathOfBuilding-dev/src/Data/' + data.source,
      skillDefinitionRelativePath: data.source,
      levelRowsPath: 'PathOfBuilding-dev/src/Data/' + data.source,
      gemDefinitionHash: POB_GEM_DEFINITION_SOURCE_SHA256['PathOfBuilding-dev/src/Data/Gems.lua'],
      skillDefinitionHash: GEM_LEVEL_SOURCE_SHA256['PathOfBuilding-dev/src/Data/' + data.source] ?? null,
      sourceSkillTypes: [...sourceDefinition.skillTypes],
      sourceStatNames: [...sourceDefinition.stats],
      sourceFieldStatus: structuredClone(data.sourceFieldStatus),
      sourceLevelRow: structuredClone(row),
    },
    unresolvedMechanics: unresolvedMechanics(data, damageRanges, dotStats, hitCounts, baseEffectivenessStatus),
    consumerStatus: {
      status: 'not-integrated',
      reason: 'This module exposes PoB source-derived profiles. A game-system consumer must still implement and validate the corresponding behavior.',
    },
  };
}

// Profiles are pure functions of (id, level, quality, actorLevel) over
// immutable imported data, but building one clones the full evidence
// payload. Memoize bounded and deep-freeze so a consumer can never
// pollute the shared copy; numeric output is unchanged.
const profileCache = new Map();

export function pobGemRuntimeProfile(id, options = {}) {
  const definition = definitionById.get(id);
  if (!definition) return null;
  const data = GEM_LEVEL_DATA[id];
  if (!data?.sourceLevelRows?.length) return null;

  const level = options.level ?? 1;
  const quality = options.quality ?? 0;
  const actorLevel = options.actorLevel;
  if (!Number.isInteger(level) || level < 1 || level > data.sourceLevelRows.length) {
    throw new RangeError('PoB gem profile level must be within the imported source rows.');
  }
  if (!Number.isInteger(quality) || quality < 0) {
    throw new RangeError('PoB gem profile quality must be a non-negative integer.');
  }
  if (actorLevel !== undefined && (!Number.isInteger(actorLevel) || actorLevel < 1)) {
    throw new RangeError('PoB gem profile actorLevel must be a positive integer.');
  }
  const key = id + '|' + level + '|' + quality + '|' + (actorLevel ?? '');
  const hit = profileCache.get(key);
  if (hit) return hit;
  const profile = deepFreeze(profileFor(definition, data, level, quality, actorLevel));
  if (profileCache.size >= 2048) profileCache.delete(profileCache.keys().next().value);
  profileCache.set(key, profile);
  return profile;
}

export function pobGemRuntimeProfiles(options = {}) {
  return POB_GEM_RUNTIME_PROFILE_IDS.map(id => pobGemRuntimeProfile(id, options));
}
