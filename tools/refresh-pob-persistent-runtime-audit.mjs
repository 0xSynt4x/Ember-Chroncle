import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  POB_ACTIVE_GEM_CATALOG_COUNTS,
  POB_ACTIVE_GEMS,
} from '../src/data/pob-active-gem-catalog.mjs';
import {
  POB_GEM_DEFINITION_COUNTS,
  POB_GEM_DEFINITIONS,
} from '../src/data/pob-gem-definitions.mjs';
import { createSocketLayout } from '../src/items/socket-layout.mjs';
import {
  createGemInstance,
  validateGemInstances,
} from '../src/skills/gem-instances.mjs';
import { equippedGemGroups } from '../src/skills/gem-loadout.mjs';
import { POB_PERSISTENT_RUNTIME_STATUS } from '../src/skills/pob-persistent-adapters.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const auditPath = resolve(root, 'work/pob-persistent-gem-runtime-audit.json');
const checkOnly = process.argv.includes('--check');
const audit = JSON.parse(readFileSync(auditPath, 'utf8'));
const registry = new Map(POB_PERSISTENT_RUNTIME_STATUS.map(row => [row.id, row]));
const activeGemById = new Map(POB_ACTIVE_GEMS.map(gem => [gem.id, gem]));
const definitionById = new Map(POB_GEM_DEFINITIONS.map(gem => [gem.id, gem]));
const persistentDefinitions = POB_GEM_DEFINITIONS.filter(gem => gem.roles.includes('persistent'));
const userDeferredIds = [
  'pob-war-banner',
  'pob-dread-banner',
  'pob-defiance-banner',
  'pob-temporal-rift',
];
const projectEvidencePaths = [
  'src/data/pob-active-gem-catalog.mjs',
  'src/data/pob-gem-definitions.mjs',
  'src/skills/skill-data.mjs',
  'src/data/gem-level-data.mjs',
  'src/data/minion-gem-data.mjs',
  'src/skills/auras.mjs',
  'src/skills/pob-persistent-adapters.mjs',
  'src/skills/pob-persistent-effect-rules.mjs',
  'src/skills/gem-instances.mjs',
  'src/skills/gem-loadout.mjs',
  'src/items/socket-layout.mjs',
  'src/core/engine.mjs',
  'src/core/systems.mjs',
  'src/combat/allies.mjs',
  'src/combat/defense.mjs',
  'src/combat/deployment-runtime.mjs',
  'tests/active-deployment-runtime.test.mjs',
  'tests/pob-mine-runtime.test.mjs',
  'tests/pob-persistent-effect-adapters-runtime.test.mjs',
  'tests/pob-minion-reservation.test.mjs',
  'tests/minion-all-skills-runtime.test.mjs',
  'tests/minion-gem-catalog-integration.test.mjs',
  'tests/pob-persistent-aura-runtime.test.mjs',
  'tests/gem-instances.test.mjs',
  'tests/gem-loadout.test.mjs',
];

function count(rows, predicate) {
  return rows.filter(predicate).length;
}

function countBy(rows, field, values) {
  return Object.fromEntries(values.map(value => [
    value,
    count(rows, row => row[field] === value),
  ]));
}

function sha256(relativePath) {
  return createHash('sha256')
    .update(readFileSync(resolve(root, relativePath)))
    .digest('hex');
}

function verifyCoverageBaseline() {
  const activePersistent = count(
    POB_GEM_DEFINITIONS,
    gem => gem.roles.includes('active') && !gem.roles.includes('support'),
  );
  const supports = count(POB_GEM_DEFINITIONS, gem => gem.roles.includes('support'));
  const dualMarked = count(
    POB_GEM_DEFINITIONS,
    gem => gem.roles.includes('active') && gem.roles.includes('support'),
  );
  const phaseStatusCounts = countBy(
    POB_GEM_DEFINITIONS,
    'phaseStatus',
    ['in-scope', 'deferred', 'user-deferred'],
  );

  assert.equal(POB_GEM_DEFINITIONS.length, 822, 'PoB definition baseline must contain 822 records.');
  assert.equal(POB_ACTIVE_GEMS.length, 578, 'Active catalog must contain 578 granted-effect records.');
  assert.equal(activePersistent, 559, 'Active/persistent candidate count must be 559.');
  assert.equal(supports, 263, 'Support candidate count must be 263.');
  assert.equal(activePersistent + supports, POB_GEM_DEFINITIONS.length,
    'The 559 active/persistent and 263 support candidate sets must cover 822 records.');
  assert.equal(dualMarked, 19, 'The 19 hybrid records must remain represented in support candidates.');
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.activePersistentCandidates, activePersistent);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.supportCandidates, supports);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.dualMarkedRows, dualMarked);
  assert.deepEqual(phaseStatusCounts, {
    'in-scope': 734,
    deferred: 84,
    'user-deferred': 4,
  }, 'Current-phase catalog counts changed.');
  assert.deepEqual(phaseStatusCounts, POB_GEM_DEFINITION_COUNTS.phaseStatusCounts);
  assert.equal(POB_GEM_DEFINITION_COUNTS.completionDenominator, 503);
  assert.deepEqual(
    POB_ACTIVE_GEM_CATALOG_COUNTS.phaseStatusCounts,
    phaseStatusCounts,
    'Active catalog phase counts must match the complete definitions.',
  );

  return {
    sourceGemRecords: POB_GEM_DEFINITIONS.length,
    grantedEffectRows: POB_ACTIVE_GEMS.length,
    activePersistentCandidates: activePersistent,
    supportCandidates: supports,
    dualMarkedRows: dualMarked,
    candidateTotal: activePersistent + supports,
    activeCandidatesExcludeHybridRows: true,
    supportCandidatesIncludeHybridRows: dualMarked,
    persistentCategoryRows: count(POB_ACTIVE_GEMS, gem => gem.category === 'persistent'),
    activeCategoryRows: count(POB_ACTIVE_GEMS, gem => gem.category === 'active'),
    supportHybridRows: count(POB_ACTIVE_GEMS, gem => gem.category === 'support-hybrid'),
    phaseStatusCounts,
    completionDenominator: POB_GEM_DEFINITION_COUNTS.completionDenominator,
  };
}

function verifyGemInstanceSourceContract() {
  const state = {
    sequence: 0,
    gemInstances: {},
    equipment: {
      weapon: {
        id: 'audit-source-contract-weapon',
        sockets: createSocketLayout(['蓝'], [[0]]),
      },
    },
  };
  const instance = createGemInstance(state, 'pob-haste');
  state.equipment.weapon.sockets.gemIds[0] = instance.id;
  validateGemInstances(state);

  const sourceRows = equippedGemGroups(state).flatMap(group => group.sources);
  const persistentSources = sourceRows.filter(source =>
    source.role === 'active' && source.activation === 'persistent');
  assert.equal(persistentSources.length, 1, 'An equipped persistent gem instance must produce one persistent source.');
  const source = persistentSources[0];
  assert.equal(source.kind, 'gem-instance');
  assert.equal(source.gemInstanceId, instance.id);
  assert.equal(source.definitionId, 'pob-haste');
  assert.equal(source.linkGroupId, 'audit-source-contract-weapon:0');
  assert.equal(source.equipmentSlot, 'weapon');
  assert.equal(source.itemId, 'audit-source-contract-weapon');
  assert.equal(source.socketIndex, 0);
  assert.equal(source.role, 'active');
  assert.equal(source.activation, 'persistent');
  assert.equal(source.valid, true);

  const engineSource = readFileSync(resolve(root, 'src/core/engine.mjs'), 'utf8');
  const systemsSource = readFileSync(resolve(root, 'src/core/systems.mjs'), 'utf8');
  const auraSource = readFileSync(resolve(root, 'src/skills/auras.mjs'), 'utf8');
  const runtimeConsumesGemLoadout =
    /persistentSkillRuntime\s*\(/.test(engineSource) &&
    /equippedGemGroups\s*\(/.test(systemsSource) &&
    /equippedGemGroups\s*\(/.test(auraSource) &&
    /gemRuntimeFor\s*\(\s*state\s*,\s*instance\.id\s*\)/.test(auraSource);

  return {
    sourceKind: source.kind,
    sourceFields: [
      'id',
      'kind',
      'equipmentSlot',
      'itemId',
      'socketIndex',
      'linkGroupId',
      'gemInstanceId',
      'definitionId',
      'supportedInstanceId',
      'mechanismId',
      'role',
      'activation',
      'order',
      'valid',
      'reason',
    ],
    role: source.role,
    activation: source.activation,
    fixtureValidated: true,
    runtimeConsumerConnected: runtimeConsumesGemLoadout,
    runtimeConsumerFiles: ['src/core/engine.mjs', 'src/core/systems.mjs', 'src/skills/auras.mjs'],
  };
}

function userDeferredReason(entry) {
  const reason = entry.phaseReason === 'user-requested-deferment'
    ? '用户已明确决定暂缓该宝石。'
    : '该宝石已标记为用户暂缓。';
  return entry.name + '（' + entry.effectId + '）：' + reason + ' 当前不计入阶段完成率。';
}

function deferredReason(entry) {
  return entry.name + '（' + entry.effectId + '）：PoB 变体类型为 ' +
    entry.variantTypes.join('、') + '，按当前阶段规则延后处理。';
}

function currentRuntimeReason(entry, current, phaseStatus, runtimeConsumerConnected) {
  if (phaseStatus === 'user-deferred') return userDeferredReason(entry);
  if (phaseStatus === 'deferred') return deferredReason(entry);

  let reason = current.reason
    .replace(
      /现有[^；]+；此条核心效果与等级缩放未由现有规则实现。/u,
      '当前没有此 effectId 的持续效果适配器，核心效果与等级缩放尚未接入。',
    )
    .replaceAll('独立持续技能石开关', '定义级持续启用配置');

  if (current.status === 'implemented') {
    reason += runtimeConsumerConnected
      ? ' 持续运行已读取装备宝石实例来源，SourceRecord 使用 kind=gem-instance、role=active、activation=persistent，并按 instanceId 保存保留池和运行态。'
      : ' 持续运行来源应由装备宝石实例产生 gem-instance SourceRecord，使用 role=active 与 activation=persistent；当前 engine/systems/auras 尚未形成消费链路。';
  } else {
    reason += runtimeConsumerConnected
      ? ' 宝石实例来源已进入运行调度；该条仍缺少对应的持续效果适配器。'
      : ' 当前统一宝石实例来源契约也尚未接入持续效果消费者。';
  }
  return reason;
}

function adapterMapping(current, runtimeConsumerConnected) {
  if (!current.runtime) return null;
  const { runtimeTrigger, ...runtime } = current.runtime;
  return {
    ...runtime,
    adapterTrigger: runtimeTrigger,
    adapterInput: 'equippedGemGroups(state).persistent and gemRuntime[instanceId]',
    sourceContract: {
      sourceKind: 'gem-instance',
      role: 'active',
      activation: 'persistent',
      sourcePath: 'src/skills/gem-loadout.mjs#equippedGemGroups',
      consumerConnected: runtimeConsumerConnected,
    },
  };
}

function makeEntry(entry) {
  const gem = activeGemById.get(entry.id);
  const currentDefinition = definitionById.get(entry.id);
  const current = registry.get(entry.id);
  assert.ok(gem, 'Missing persistent catalog definition for ' + entry.id + '.');
  assert.ok(currentDefinition, 'Missing complete gem definition for ' + entry.id + '.');
  assert.ok(current, 'Missing persistent runtime registry row for ' + entry.id + '.');
  assert.equal(gem.category, 'persistent', entry.id + ' must remain a persistent candidate.');

  const phaseStatus = gem.phaseStatus;
  const runtimeStatus = phaseStatus === 'user-deferred'
    ? 'user-deferred'
    : phaseStatus === 'deferred'
      ? 'deferred'
      : current.status;
  const catalogEntry = {
    ...entry,
    phaseReason: gem.phaseReason,
    variantTypes: gem.variantTypes,
  };
  const reason = currentRuntimeReason(
    catalogEntry,
    current,
    phaseStatus,
    sourceContract.runtimeConsumerConnected,
  );
  const runtime = runtimeStatus === 'implemented'
    ? adapterMapping(current, sourceContract.runtimeConsumerConnected)
    : null;

  return {
    ...entry,
    classification: phaseStatus === 'user-deferred' ? 'user-deferred' : entry.classification,
    classificationReason: phaseStatus === 'user-deferred'
      ? userDeferredReason(catalogEntry)
      : entry.classificationReason,
    phaseStatus,
    phaseReason: gem.phaseReason,
    completionEligible: gem.completionEligible,
    sourceContractStatus: phaseStatus === 'user-deferred'
      ? 'user-deferred'
      : phaseStatus === 'deferred'
        ? 'phase-deferred'
        : runtimeStatus === 'implemented' && sourceContract.runtimeConsumerConnected
          ? 'consumed'
          : 'not-consumed',
    runtimeStatus,
    runtimeReason: reason,
    runtime,
    projectRuntimeMapping: runtime,
    runtimeGapOrAdaptationReason: reason,
  };
}

function verifyRegistryAndEntries(entries) {
  assert.equal(entries.length, 43, 'Persistent audit must contain 43 rows.');
  assert.equal(registry.size, entries.length, 'Persistent runtime registry must cover every audit row.');
  assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length, 'Persistent IDs must be unique.');
  assert.equal(new Set(entries.map(entry => entry.effectId)).size, entries.length, 'Persistent effect IDs must be unique.');
  assert.equal(new Set(entries.map(entry => entry.metadataId)).size, entries.length, 'Persistent metadata IDs must be unique.');
  assert.deepEqual(
    entries.filter(entry => entry.phaseStatus === 'user-deferred').map(entry => entry.id).sort(),
    [...userDeferredIds].sort(),
    'The four user-deferred persistent gems changed.',
  );

  const persistentPhaseCounts = countBy(
    entries,
    'phaseStatus',
    ['in-scope', 'deferred', 'user-deferred'],
  );
  assert.deepEqual(persistentPhaseCounts, {
    'in-scope': 39,
    deferred: 0,
    'user-deferred': 4,
  }, 'Persistent candidate phase counts changed.');

  const implementedCurrentPhase = count(
    entries,
    entry => entry.completionEligible && entry.runtimeStatus === 'implemented',
  );
  const currentPhaseEligible = count(entries, entry => entry.completionEligible);
  const sourceContractIntegrated = count(
    entries,
    entry => entry.completionEligible && entry.sourceContractStatus === 'consumed',
  );
  assert.equal(implementedCurrentPhase, 39, 'All 39 current persistent effect candidates must have an implemented runtime profile.');
  assert.equal(currentPhaseEligible, 39, 'Current persistent completion denominator must be 39.');
  assert.equal(
    sourceContractIntegrated,
    sourceContract.runtimeConsumerConnected ? implementedCurrentPhase : 0,
    'Persistent source integration count must match the runtime consumer path.',
  );

  const classificationCounts = countBy(entries, 'classification', [
    'true_continuous_reservation',
    'active_reserve_mine_hybrid',
    'automation',
    'user-deferred',
  ]);
  assert.deepEqual(classificationCounts, {
    true_continuous_reservation: 29,
    active_reserve_mine_hybrid: 7,
    automation: 3,
    'user-deferred': 4,
  });

  return {
    persistentPhaseCounts,
    currentPhaseEligible,
    implementedCurrentPhase,
    effectAdapterRatePercent: Number((implementedCurrentPhase / currentPhaseEligible * 100).toFixed(2)),
    sourceContractIntegrated,
    endToEndRatePercent: Number((sourceContractIntegrated / currentPhaseEligible * 100).toFixed(2)),
    deferredIds: entries.filter(entry => entry.phaseStatus === 'deferred').map(entry => entry.id),
    userDeferredIds: entries.filter(entry => entry.phaseStatus === 'user-deferred').map(entry => entry.id),
    classificationCounts,
  };
}

const coverageBaseline = verifyCoverageBaseline();
const sourceContract = verifyGemInstanceSourceContract();
const entries = audit.entries.map(makeEntry);
const phaseCoverage = verifyRegistryAndEntries(entries);
const refreshed = structuredClone(audit);

refreshed.scope.requiredRows = persistentDefinitions.length;
refreshed.scope.classificationValues = [
  'true_continuous_reservation',
  'active_reserve_mine_hybrid',
  'automation',
  'user-deferred',
];
refreshed.scope.sourceContract = 'equipped gem instance SourceRecord with role=active and activation=persistent';
refreshed.coverageBaseline = coverageBaseline;
refreshed.sourceContract = sourceContract;
refreshed.phaseCoverage = phaseCoverage;
refreshed.categoryCounts = phaseCoverage.classificationCounts;
refreshed.validation = {
  ...refreshed.validation,
  expectedPersistentRows: persistentDefinitions.length,
  actualPersistentRows: entries.length,
  uniqueCatalogIds: new Set(entries.map(entry => entry.id)).size,
  uniqueEffectIds: new Set(entries.map(entry => entry.effectId)).size,
  uniqueMetadataIds: new Set(entries.map(entry => entry.metadataId)).size,
  classificationCounts: phaseCoverage.classificationCounts,
  directRuntimeMappings: phaseCoverage.implementedCurrentPhase,
  directRuntimeMappingIds: entries
    .filter(entry => entry.completionEligible && entry.runtimeStatus === 'implemented')
    .map(entry => entry.id),
  persistentPhaseCounts: phaseCoverage.persistentPhaseCounts,
  currentPhaseEligiblePersistentRows: phaseCoverage.currentPhaseEligible,
  implementedPersistentEffectAdapters: phaseCoverage.implementedCurrentPhase,
  persistentEffectAdapterRatePercent: phaseCoverage.effectAdapterRatePercent,
  integratedGemInstanceSources: phaseCoverage.sourceContractIntegrated,
  persistentEndToEndRatePercent: phaseCoverage.endToEndRatePercent,
  userDeferredIds: phaseCoverage.userDeferredIds,
  deferredVariantIds: phaseCoverage.deferredIds,
  uniqueIds: new Set(entries.map(entry => entry.id)).size === entries.length,
  complete: true,
};
refreshed.entries = entries;

refreshed.hashMetadata.catalogFileSha256 = sha256('src/data/pob-active-gem-catalog.mjs');
refreshed.hashMetadata.projectRuntimeAndTestSha256 = Object.fromEntries(
  projectEvidencePaths.map(path => [path, sha256(path)]),
);

const serialized = JSON.stringify(refreshed, null, 2) + '\n';
assert.equal(/现有\s*7\s*个\s*AURAS|独立持续技能石开关|独立技能开关/.test(serialized), false,
  'Persistent audit contains outdated aura or toggle wording.');

if (checkOnly) {
  if (JSON.stringify(audit) !== JSON.stringify(refreshed)) {
    throw new Error('Persistent runtime audit is stale. Run node tools/refresh-pob-persistent-runtime-audit.mjs.');
  }
  console.log(
    'Persistent runtime audit is current: 43 rows, ' +
    phaseCoverage.implementedCurrentPhase + '/' + phaseCoverage.currentPhaseEligible +
    ' effect adapters (' + phaseCoverage.effectAdapterRatePercent + '%), ' +
    phaseCoverage.sourceContractIntegrated + '/' + phaseCoverage.currentPhaseEligible +
    ' gem-instance sources connected.',
  );
} else {
  writeFileSync(auditPath, serialized);
  console.log(
    'Refreshed persistent runtime audit: 43 rows, ' +
    phaseCoverage.implementedCurrentPhase + '/' + phaseCoverage.currentPhaseEligible +
    ' effect adapters, ' + phaseCoverage.sourceContractIntegrated +
    ' gem-instance sources connected.',
  );
}
