import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  POB_ACTIVE_GEM_CATALOG_COUNTS,
  POB_ACTIVE_GEM_SOURCE_SHA256,
  POB_ACTIVE_GEMS,
} from '../src/data/pob-active-gem-catalog.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const baseline = JSON.parse(await readFile(new URL('../work/skill-gem-coverage-baseline.json', import.meta.url), 'utf8'));
const rowsByEffectId = new Map(POB_ACTIVE_GEMS.map(row => [row.effectId, row]));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('catalog and coverage baseline register all PoB rows with both roles on the same hybrid record', () => {
  assert.equal(baseline.rows.length, 822);
  assert.equal(POB_ACTIVE_GEMS.length, 578);
  assert.equal(baseline.counts.activePersistentCandidates, 559);
  assert.equal(baseline.counts.supportCandidates, 263);
  assert.equal(baseline.counts.dualMarkedRows, 19);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.activePersistentCandidates, 559);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.supportCandidates, 263);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.dualMarkedRows, 19);

  const hybrids = baseline.rows.filter(row => row.roles.includes('active') && row.roles.includes('support'));
  assert.equal(hybrids.length, 19);
  for (const row of hybrids) {
    assert.equal(row.category, 'support-hybrid');
    assert.equal(rowsByEffectId.get(row.effect).id, row.id);
    assert.deepEqual(row.roles, ['active', 'support']);
  }
});

test('phaseStatus and completion eligibility implement the frozen current-phase scope', () => {
  assert.deepEqual(POB_ACTIVE_GEM_CATALOG_COUNTS.phaseStatusCounts, {
    'in-scope': 675,
    deferred: 143,
    'user-deferred': 4,
  });
  assert.deepEqual(POB_ACTIVE_GEM_CATALOG_COUNTS.completionStatusCounts, {
    'in-scope': 470,
    deferred: 268,
    'user-deferred': 4,
    discarded: 80,
  });
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.completionDenominator, 470);
  assert.equal(baseline.counts.currentPhaseCompletionDenominator, 470);
  assert.deepEqual(baseline.phaseStatusCounts, {
    'in-scope': 675,
    deferred: 143,
    'user-deferred': 4,
  });
  assert.equal(baseline.rows.filter(row => row.completionEligible).length, 470);

  for (const effectId of ['WarBanner', 'DreadBanner', 'DefianceBanner', 'TemporalRift']) {
    const row = rowsByEffectId.get(effectId);
    assert.ok(row, `Expected catalog row ${effectId}`);
    assert.equal(row.phaseStatus, 'user-deferred');
    assert.equal(row.completionEligible, false);
    assert.equal(row.phaseReason, 'user-requested-deferment');
  }

  assert.ok(POB_ACTIVE_GEMS.some(row => row.vaalGem && row.phaseStatus === 'in-scope'));
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.variantCounts.vaal, 54);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.variantCounts.transfigured, 213);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.variantCounts['alternate-quality'], 0);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.variantCounts.awakened, 38);
  assert.equal(POB_ACTIVE_GEM_CATALOG_COUNTS.variantCounts['other-alternative'], 0);

  for (const row of baseline.rows.filter(candidate => candidate.completionStatus !== 'in-scope')) {
    assert.equal(row.completionEligible, false, row.effect);
  }
  // Transfigured gems stay usable when already built but leave the denominator.
  const transfigured = baseline.rows.filter(row => row.variantTypes.includes('transfigured'));
  assert.equal(transfigured.length, 213);
  assert.ok(transfigured.every(row => row.completionEligible === false));
  assert.equal(baseline.rows.filter(row => row.completionStatus === 'discarded').length, 80);
});

test('catalog and baseline source hashes match every local PoB input file', async (t) => {
  assert.equal(Object.keys(POB_ACTIVE_GEM_SOURCE_SHA256).length, 11);
  assert.equal(Object.keys(baseline.sourceFilesSha256).length, 11);
  for (const [relativePath, expectedHash] of Object.entries(POB_ACTIVE_GEM_SOURCE_SHA256)) {
    assert.match(expectedHash, /^[a-f0-9]{64}$/);
    let bytes;
    try {
      bytes = await readFile(new URL(`../${relativePath}`, import.meta.url));
    } catch (error) {
      if (error.code === 'ENOENT') { t.skip('local PoB source snapshot not present'); return; }
      throw error;
    }
    assert.equal(hash(bytes), expectedHash, relativePath);
    const baselineRelativePath = relativePath.replace('PathOfBuilding-dev/src/Data/', '');
    assert.equal(baseline.sourceFilesSha256[baselineRelativePath], expectedHash, baselineRelativePath);
  }
});

test('catalog and definitions are current while the frozen baseline remains explicitly stale', () => {
  const result = spawnSync(process.execPath, ['tools/import-pob-active-gem-catalog.mjs', '--check'], {
    cwd: projectRoot,
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.ok([
    'work/skill-gem-coverage-baseline.json is stale; run node tools/import-pob-active-gem-catalog.mjs',
    'Local PoB source snapshot missing: PathOfBuilding-dev/src/Data/Gems.lua (not in repo; restore the locked snapshot to regenerate).',
  ].includes(result.stderr.trim()), result.stderr);
});
