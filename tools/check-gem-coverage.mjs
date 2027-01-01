import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {gem319Rows,gem319Summary} from './gem-319-audit.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const snapshot = spawnSync(process.execPath, [resolve(root, 'tools/build-gem-coverage-matrix.mjs'), '--verify-snapshot'], {
  cwd: root, stdio: 'inherit', windowsHide: true,
});
if (snapshot.error) throw snapshot.error;
if (snapshot.status !== 0) process.exit(snapshot.status ?? 1);

const matrixPath = resolve(root, 'work/skill-gem-coverage-matrix.json');
const baselinePath = resolve(root, 'work/skill-gem-coverage-baseline.json');
const matrix = JSON.parse(await readFile(matrixPath, 'utf8'));
const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
// The newer baseline is retained as a source inventory. Completion is
// checked against individual gems from the locked 3.19 inventory.
const restoredIds=['pob-ancestral-protector','pob-ancestral-warchief',
  'pob-vaal-ancestral-warchief','pob-support-onslaught'];
const inventoryCount=baseline.rows.length+restoredIds.length;
const errors = [];

if (matrix.schemaVersion !== 3) errors.push('expected source-field evidence schema version 3');
if (matrix.rows.length !== inventoryCount) errors.push('expected '+inventoryCount+' inventory rows, found ' + matrix.rows.length);
if (new Set(matrix.rows.map(row => row.projectId)).size !== inventoryCount) errors.push('project IDs are not unique');
if (!restoredIds.every(id=>matrix.rows.some(row=>row.projectId===id))) errors.push('a restored 3.19 gem is missing');
for(const [status,count] of Object.entries(matrix.scope.counts))
  if(matrix.rows.filter(row=>row.completionStatus===status).length!==count)errors.push('phase count disagrees with rows: '+status);
if (JSON.stringify(matrix.source.sourceFilesSha256) !== JSON.stringify(baseline.sourceFilesSha256)) errors.push('source hashes differ from the locked baseline');
if(JSON.stringify(matrix.edition319)!==JSON.stringify(gem319Summary)) errors.push('3.19 inventory/acquisition summary is stale');
if(matrix.edition319?.source.total!==495) errors.push('expected the 495 original 3.19 gems');
if(gem319Summary.missing.length) errors.push('in-boundary acquisition gaps: '+gem319Summary.missing.join(', '));
if(gem319Summary.outsideBoundary.length) errors.push('out-of-boundary gems are acquirable: '+gem319Summary.outsideBoundary.join(', '));
if(gem319Summary.unmappedAcquirable.length) errors.push('acquirable gems missing from original inventory: '
  +gem319Summary.unmappedAcquirable.map(gem=>gem.id).join(', '));
if (matrix.validation.mixedActiveSupportRows !== 19) errors.push('mixed active/support source record count is not 19');
const levelCoverageGaps = matrix.rows.filter(row => !row.levelData.sourceHasLevelTable
  || !row.levelData.imported
  || row.levelData.sourceLevelCount !== row.levelData.importedLevelCount);
if (levelCoverageGaps.length) errors.push(levelCoverageGaps.length + ' source/project level-table records are incomplete or mismatched');

const userDeferred = matrix.rows.filter(row => row.completionStatus === 'user-deferred').map(row => row.name).sort();
if (JSON.stringify(userDeferred) !== JSON.stringify(['Temporal Rift'])) {
  errors.push('the frozen user-deferred rows do not match');
}

const inScope = matrix.rows.filter(row => row.completionStatus === 'in-scope');
const expected319Ids=gem319Rows.filter(row=>row.inBoundary).map(row=>row.metadataId).sort();
const actual319Ids=inScope.map(row=>row.original319?.metadataId).sort();
if(JSON.stringify(actual319Ids)!==JSON.stringify(expected319Ids))errors.push('completion rows do not match the individual 3.19 boundary gems');
const incompleteRows = inScope.flatMap(row => {
  const {runtimeProfile: profile, singleEncounterAdaptation: adaptation} = row;
  const reasons = [...row.unresolved];
  if (!reasons.length) {
    const identity = profile?.sourceIdentity;
    if (profile?.status !== 'implemented' || identity?.projectId !== row.projectId
        || identity?.effectId !== row.effectId || identity?.metadataId !== row.metadataId
        || !profile.sourceFieldConsumers?.length || !profile.sourceFieldConsumers.every(field =>
          field.sourceField && field.sourcePath && field.target && field.consumer?.startsWith('src/'))) {
      reasons.push('missing row-specific source-field runtime consumer');
    }
    if (!row.behaviorTests?.length || !row.behaviorTests.every(test =>
      test.path?.startsWith('tests/') && test.testName && test.assertionType && test.caseId === row.projectId)) {
      reasons.push('missing row-specific behavior assertion');
    }
    if (adaptation?.status !== 'resolved' || !adaptation.projectSettlement || !adaptation.observableResult?.length) {
      reasons.push('missing resolved single-encounter behavior');
    }
  }
  return reasons.length ? [{projectId: row.projectId, reasons}] : [];
});
const reasonCounts = {};
for (const row of incompleteRows) {
  for (const reason of row.reasons) reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
}
if (matrix.validation.inScopeRowsWithUnresolvedEvidence !== incompleteRows.length
    || matrix.validation.inScopeRowsWithResolvedEvidence !== inScope.length - incompleteRows.length
    || matrix.validation.complete !== (incompleteRows.length === 0
      && !gem319Summary.missing.length && !gem319Summary.outsideBoundary.length
      && !gem319Summary.unmappedAcquirable.length)) errors.push('matrix summary disagrees with row evidence');

if (errors.length || incompleteRows.length) {
  console.error('Gem coverage check failed.');
  for (const error of errors) console.error('Structural error: ' + error);
  console.error('Matrix rows with unresolved evidence: ' + incompleteRows.length + '/' + inScope.length);
  console.error('Runtime profiles: ' + JSON.stringify(matrix.scope.runtimeCounts));
  console.error('Unresolved evidence categories: ' + JSON.stringify(reasonCounts));
  for (const row of incompleteRows.slice(0, 20)) console.error(' - ' + row.projectId + ': ' + row.reasons.join(', '));
  if (incompleteRows.length > 20) console.error(' - and ' + (incompleteRows.length - 20) + ' further incomplete rows');
  process.exitCode = 1;
} else {
  console.log('Gem coverage complete: '+inventoryCount+' inventory rows; 3.19 source '+gem319Summary.source.total
    +', boundary '+gem319Summary.computedBoundary+', acquirable '+gem319Summary.actualAcquirable
    +', shop '+gem319Summary.actualShop+'; no unresolved evidence.');
}
