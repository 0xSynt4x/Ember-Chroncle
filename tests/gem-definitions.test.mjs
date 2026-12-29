import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { POB_ACTIVE_GEM_SOURCE_SHA256 } from '../src/data/pob-active-gem-catalog.mjs';
import {
  POB_GEM_DEFINITION_COUNTS,
  POB_GEM_DEFINITION_SOURCE_SHA256,
  POB_GEM_DEFINITION_UNIQUENESS,
  POB_GEM_DEFINITIONS,
} from '../src/data/pob-gem-definitions.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const baseline = JSON.parse(await readFile(new URL('../work/skill-gem-coverage-baseline.json', import.meta.url), 'utf8'));
const definitionsByEffect = new Map(POB_GEM_DEFINITIONS.map(row => [row.effectId, row]));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const colorBySourceValue = {1: 'red', 2: 'green', 3: 'blue', 4: null};

test('emits one unique definition for every baseline source row', () => {
  assert.equal(POB_GEM_DEFINITIONS.length, 822);
  assert.equal(baseline.rows.length, POB_GEM_DEFINITIONS.length);
  assert.deepEqual(POB_GEM_DEFINITION_UNIQUENESS, {
    rowCount: 822,
    uniqueIdCount: 822,
    uniqueMetadataIdCount: 822,
    uniqueEffectIdCount: 822,
    allUnique: true,
  });
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(row => row.id)).size, 822);
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(row => row.metadataId)).size, 822);
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(row => row.effectId)).size, 822);

  for (const row of baseline.rows) {
    const definition = definitionsByEffect.get(row.effect);
    assert.ok(definition, `Missing definition ${row.effect}`);
    assert.equal(definition.id, row.id);
    assert.equal(definition.metadataId, row.metadataId);
    assert.equal(definition.name, row.name);
    assert.deepEqual(definition.tags, row.tags);
    assert.deepEqual(definition.roles, row.roles);
    assert.deepEqual(definition.variantTypes, row.variantTypes);
    if (row.effect === 'SupportVoidstorm') {
      // Voidstorm deferred 2026-12-25; baseline predates it.
      assert.notEqual(definition.phaseReason, row.phaseReason);
    } else if (row.phaseReason === 'link-deferred') {
      // The 7 link gems were hand-marked in-scope when link gems were wired
      // (2026-12-26 user decision); baseline predates it.
      assert.equal(definition.phaseStatus, 'in-scope');
      assert.equal(definition.phaseReason, 'current-phase');
    } else if (row.effect === 'BodyswapAltX') {
      // Baseline predates the gem-scope exception for this already-built
      // transfigured gem (usable, completion-deferred despite Movement);
      // regenerating the baseline needs the local PoB snapshot.
      assert.equal(definition.phaseStatus, 'deferred');
      assert.equal(definition.phaseReason, 'user-deferred-mechanic');
      assert.equal(definition.completionStatus, 'deferred');
    } else {
      assert.equal(definition.phaseStatus, row.phaseStatus);
      assert.equal(definition.phaseReason, row.phaseReason);
    }
    assert.equal(definition.definitionCategory, row.category);
  }
});

test('preserves role overlap and frozen phase coverage across all definitions', () => {
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.candidateCounts, {
    activePersistent: 559,
    support: 263,
    dualMarked: 19,
  });
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.roleCounts, { active: 578, persistent: 43, support: 263 });
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.definitionCategoryCounts, {
    active: 516,
    persistent: 43,
    support: 244,
    'support-hybrid': 19,
  });
  // Counts synced to the rows as they stand: the 7 link gems hand-marked
  // in-scope when link gems were wired (2026-12-26 user decision) moved
  // phase 675/143 -> 682/136 and completion 470/268 -> 477/261, pending
  // regeneration from the locked PoB snapshot.
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.phaseStatusCounts, {
    'in-scope': 682,
    deferred: 136,
    'user-deferred': 4,
  });
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.completionStatusCounts, {
    'in-scope': 477,
    deferred: 261,
    'user-deferred': 4,
    discarded: 80,
  });
  assert.equal(POB_GEM_DEFINITION_COUNTS.completionDenominator, 477);

  const hybrids = POB_GEM_DEFINITIONS.filter(row => row.roles.includes('active') && row.roles.includes('support'));
  assert.equal(hybrids.length, 19);
  for (const hybrid of hybrids) {
    assert.equal(hybrid.definitionCategory, 'support-hybrid');
    assert.deepEqual(hybrid.roles, ['active', 'support']);
    assert.equal(POB_GEM_DEFINITIONS.filter(row => row.id === hybrid.id).length, 1);
  }

  for (const effectId of ['WarBanner', 'DreadBanner', 'DefianceBanner', 'TemporalRift']) {
    const row = definitionsByEffect.get(effectId);
    assert.ok(row, `Missing user-deferred definition ${effectId}`);
    assert.equal(row.phaseStatus, 'user-deferred');
    assert.equal(row.phaseReason, 'user-requested-deferment');
    assert.equal(row.completionEligible, false);
  }
  // 2026-12-25 decision: the two Vaal supports and Vaal Breach are deferred
  // (src/skills/gem-scope.mjs DEFERRED_EFFECTS); every other base support and
  // non-discarded Vaal gem stays in scope.
  const deferredVaal = new Set(['VaalBreach', 'SupportVaalSacrifice', 'SupportVaalTemptation', 'SupportVoidstorm']);
  for (const effectId of deferredVaal) {
    const row = definitionsByEffect.get(effectId);
    assert.ok(row, `Missing deferred definition ${effectId}`);
    assert.equal(row.phaseStatus, 'deferred', `${effectId} deferred scope`);
    assert.equal(row.phaseReason, 'user-deferred-mechanic', `${effectId} deferred reason`);
    assert.equal(row.completionEligible, false, `${effectId} completion eligibility`);
  }
  for (const row of POB_GEM_DEFINITIONS.filter(definition => definition.roles.includes('support') && !definition.variantTypes.includes('awakened') && !definition.tags.includes('link') && !definition.tags.includes('trap') && !definition.tags.includes('mine') && !deferredVaal.has(definition.effectId))) {
    assert.equal(row.phaseStatus, 'in-scope', `${row.effectId} base support scope`);
  }
  for (const row of POB_GEM_DEFINITIONS.filter(definition => definition.variantTypes.includes('vaal') && definition.completionStatus !== 'discarded' && !deferredVaal.has(definition.effectId))) {
    assert.equal(row.phaseStatus, 'in-scope', `${row.effectId} Vaal scope`);
  }
});

test('maps PoE attribute colors only from the source attribute tags', () => {
  assert.deepEqual(POB_GEM_DEFINITION_COUNTS.attributeColorCounts, {
    red: 218,
    green: 271,
    blue: 323,
    white: 10,
    sourceMissing: 0,
  });
  assert.deepEqual(POB_GEM_DEFINITIONS.filter(row => row.sourceColor === 4).map(row => row.id).sort(), [
    'pob-convocation', 'pob-gem-detonate-mines', 'pob-pact-of-beidat', 'pob-pact-of-ghorr',
    'pob-pact-of-ktash', 'pob-pact-of-lycia', 'pob-portal', 'pob-quickstep-hard-mode',
    'pob-support-eclipse', 'pob-vaal-breach',
  ].sort());
  for (const row of POB_GEM_DEFINITIONS) {
    const expectedColor = colorBySourceValue[row.sourceColor];
    const expectedColors = expectedColor ? [expectedColor] : [];
    assert.ok(Object.hasOwn(colorBySourceValue, row.sourceColor), `${row.effectId} PoB color code`);
    assert.deepEqual(row.attributeColors, expectedColors, `${row.effectId} attribute color tags`);
    assert.equal(row.attributeColorSourceStatus, 'source');
  }
});

test('generated definitions are current even while the baseline output is stale', async t => {
  assert.deepEqual(POB_GEM_DEFINITION_SOURCE_SHA256, POB_ACTIVE_GEM_SOURCE_SHA256);
  assert.equal(POB_GEM_DEFINITION_COUNTS.sourceFileCount, 11);
  for (const [relativePath, expectedHash] of Object.entries(POB_GEM_DEFINITION_SOURCE_SHA256)) {
    let bytes;
    try {
      bytes = await readFile(new URL(`../${relativePath}`, import.meta.url));
    } catch (error) {
      if (error.code === 'ENOENT') { t.skip('local PoB source snapshot not present'); return; }
      throw error;
    }
    assert.equal(hash(bytes), expectedHash, relativePath);
  }

  const result = spawnSync(process.execPath, ['tools/import-pob-active-gem-catalog.mjs', '--check'], {
    cwd: projectRoot,
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(),
    'work/skill-gem-coverage-baseline.json is stale; run node tools/import-pob-active-gem-catalog.mjs');
});
