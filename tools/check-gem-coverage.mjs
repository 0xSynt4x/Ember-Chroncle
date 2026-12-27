import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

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
// 2026-12-26: trap/mine discarded (487->470); automation/blessings/link wired,
// portal+holy-strike discarded (470->480, discarded 80->82).
// 2026-12-26: banners discarded (480->479, user-deferred 4->1, discarded 82->86).
// 2026-12-26: 19 trigger/deployment/reservation supports wired (479->498).
// 2026-12-26: retaliation gems discarded (498->491, discarded 86->93).
// 2026-12-27: trap/mine/banner wired (491->524, deferred 237->255
// transfigured variants, discarded 93->42).
// 2026-12-28: Ancestral Warchief/Protector restored from 3.19
// (524->526, source rows 822->824).
const expectedCounts = {'in-scope': 526, deferred: 255, 'user-deferred': 1, discarded: 42};
const errors = [];

if (matrix.schemaVersion !== 3) errors.push('expected source-field evidence schema version 3');
if (matrix.rows.length !== 824) errors.push('expected 824 source rows, found ' + matrix.rows.length);
if (new Set(matrix.rows.map(row => row.projectId)).size !== 824) errors.push('project IDs are not unique');
if (JSON.stringify(matrix.scope.counts) !== JSON.stringify(expectedCounts)) errors.push('phase counts differ from the frozen scope');
if (JSON.stringify(matrix.source.sourceFilesSha256) !== JSON.stringify(baseline.sourceFilesSha256)) errors.push('source hashes differ from the locked baseline');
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
    || matrix.validation.complete !== (incompleteRows.length === 0)) errors.push('matrix summary disagrees with row evidence');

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
  console.log('Gem coverage complete: 824 source rows, 526 completion-scope rows, no unresolved evidence.');
}
