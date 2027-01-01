import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {gem319Rows,gem319Summary} from '../tools/gem-319-audit.mjs';

const matrix = JSON.parse(await readFile(new URL('../work/skill-gem-coverage-matrix.json', import.meta.url), 'utf8'));
const baseline = JSON.parse(await readFile(new URL('../work/skill-gem-coverage-baseline.json', import.meta.url), 'utf8'));
const inScope = matrix.rows.filter(row => row.completionStatus === 'in-scope');

test('coverage matrix separates retained source inventory from the individual 3.19 boundary gems', () => {
  const restored=['pob-ancestral-protector','pob-ancestral-warchief',
    'pob-vaal-ancestral-warchief','pob-support-onslaught'];
  assert.equal(matrix.rows.length,baseline.rows.length+restored.length);
  assert.equal(new Set(matrix.rows.map(row => row.projectId)).size,matrix.rows.length);
  for(const id of restored)assert.ok(matrix.rows.some(row=>row.projectId===id),id);
  assert.deepEqual(matrix.edition319,gem319Summary);
  assert.equal(matrix.edition319.source.total,495);
  assert.equal(matrix.edition319.computedBoundary,429);
  assert.equal(matrix.edition319.actualAcquirable,429);
  assert.equal(matrix.edition319.actualShop,393);
  assert.deepEqual(matrix.edition319.missing,[]);
  assert.deepEqual(matrix.edition319.outsideBoundary,[]);
  assert.deepEqual(matrix.edition319.unmappedAcquirable,[]);
  assert.deepEqual(inScope.map(row=>row.original319?.metadataId).sort(),
    gem319Rows.filter(row=>row.inBoundary).map(row=>row.metadataId).sort());
  for(const [status,count] of Object.entries(matrix.scope.counts)){
    assert.equal(matrix.rows.filter(row=>row.completionStatus===status).length,count,status);
  }
  assert.equal(matrix.validation.mixedActiveSupportRows, 19);
  assert.deepEqual(matrix.validation.userDeferredEffects, ['Temporal Rift']);
});

test('runtime and behavior evidence comes from explicit profiles with named assertions', () => {
  for (const row of inScope) {
    const {runtimeProfile: profile, singleEncounterAdaptation: adaptation} = row;
    if (profile) {
      assert.deepEqual(profile.sourceIdentity, {
        projectId: row.projectId,
        effectId: row.effectId,
        metadataId: row.metadataId,
      }, row.name + ' runtime source identity');
      assert.ok(profile.consumer.length, row.name + ' consumer path');
      assert.ok(profile.sourceFieldConsumers.length, row.name + ' source field consumers');
      for (const field of profile.sourceFieldConsumers) {
        assert.ok(field.sourceField && field.sourcePath && field.target && field.consumer?.startsWith('src/'),
          row.name + ' source-to-runtime field evidence');
      }
    }
    for (const evidence of row.behaviorTests) {
      assert.ok(evidence.path?.startsWith('tests/'), row.name + ' test path');
      assert.ok(evidence.testName, row.name + ' named assertion');
      assert.ok(evidence.assertionType, row.name + ' assertion type');
      assert.equal(evidence.caseId, row.projectId, row.name + ' row-specific behavior case');
    }
    if (profile?.status === 'partial') {
      assert.ok(profile.gap && row.unresolved.includes(profile.gap), row.name + ' partial profile gap');
    }
    if (row.unresolved.length === 0) {
      assert.equal(profile?.status, 'implemented', row.name + ' runtime profile');
      assert.ok(row.behaviorTests.length, row.name + ' behavior tests');
      assert.equal(adaptation.status, 'resolved', row.name + ' adaptation');
      assert.ok(adaptation.projectSettlement && adaptation.observableResult.length,
        row.name + ' encounter settlement and observable result');
    }
  }
});

test('PoB source level coverage and imported project level coverage remain distinct', () => {
  for (const row of matrix.rows) {
    assert.equal(row.levelData.sourceHasLevelTable, true, row.name + ' PoB source level table');
    assert.ok(row.levelData.sourceLevelCount > 0, row.name + ' PoB source level count');
    assert.equal(row.levelData.imported, true, row.name + ' project level import');
    assert.equal(row.levelData.importedLevelCount, row.levelData.sourceLevelCount,
      row.name + ' imported rows must match the locked source table');
    assert.equal(row.levelData.sourceMissingReason, null, row.name + ' source level explanation');
    assert.equal(row.levelData.projectMissingReason, null, row.name + ' project level explanation');
  }
});

test('mapped PoB supports retain source identity and require verified effect consumers for completion', () => {
  for (const gem of POB_SUPPORT_GEMS.filter(gem => gem.projectSupportId)) {
    const row = matrix.rows.find(entry => entry.metadataId === gem.metadataId);
    assert.ok(row, gem.effectId + ' matrix row');
    assert.equal(row.effectId, gem.effectId, gem.metadataId + ' source effect');
    assert.equal(row.projectId, gem.projectSupportId, gem.effectId + ' support mapping');
    assert.ok(row.supportFieldCoverage, gem.effectId + ' source field audit');
  }

  for (const row of inScope.filter(entry => entry.supportFieldCoverage)) {
    const {fields, unresolved: unverifiedFields} = row.supportFieldCoverage;
    const consumers = row.runtimeProfile?.sourceFieldConsumers ?? [];
    for (const consumer of consumers.filter(field => field.sourceKind)) {
      assert.ok(fields.some(field => field.sourceKind === consumer.sourceKind && field.statId === consumer.sourceField),
        row.name + ' audited source field ' + consumer.sourceField);
    }
    const hasVerifiedEffect = fields.some(field => field.sourceKind !== 'manaMultiplier'
      && field.disposition.status === 'mapped'
      && consumers.some(consumer => consumer.sourceKind === field.sourceKind
        && consumer.sourceField === field.statId && consumer.target === field.disposition.target));
    if (!hasVerifiedEffect || unverifiedFields.length) {
      assert.ok(row.unresolved.length, row.name + ' support evidence gap');
    }
  }
});

test('every current-phase gap remains attached to its source row and blocks completion', () => {
  const unresolved = inScope.filter(row => row.unresolved.length > 0);
  assert.equal(matrix.validation.inScopeRowsWithUnresolvedEvidence, unresolved.length);
  assert.equal(matrix.validation.inScopeRowsWithResolvedEvidence, inScope.length - unresolved.length);
  assert.equal(matrix.validation.complete, unresolved.length === 0);
  for (const row of unresolved) {
    assert.ok(row.effectId && row.metadataId && row.source, row.name + ' source identity');
    assert.ok(row.unresolved.every(reason => reason.trim()), row.name + ' unresolved reasons');
  }

  const checker = fileURLToPath(new URL('../tools/check-gem-coverage.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [checker], {encoding: 'utf8', windowsHide: true});
  assert.ifError(result.error);
  assert.equal(result.status, unresolved.length ? 1 : 0, result.stdout + result.stderr);
  if (unresolved.length) {
    assert.doesNotMatch(result.stderr, /^Structural error:/m);
    assert.match(result.stderr, new RegExp('^Matrix rows with unresolved evidence: '
      + unresolved.length + '/' + inScope.length + '$', 'm'));
  }
});

test('user-deferred gems remain individually recorded with a reason and next phase', () => {
  const userDeferred = matrix.rows.filter(row => row.phaseStatus === 'user-deferred');
  assert.deepEqual(userDeferred.map(row => row.name).sort(), ['Temporal Rift']);
  for (const row of userDeferred) {
    assert.ok(row.phaseReason);
    assert.ok(row.nextPhase);
  }
});
