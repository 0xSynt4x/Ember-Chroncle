import test from 'node:test';
import assert from 'node:assert/strict';
import { POB_ACTIVE_GEMS } from '../src/data/pob-active-gem-catalog.mjs';
import { GEM_LEVEL_DATA } from '../src/data/gem-level-data.mjs';
import { MINION_GEM_DATA } from '../src/data/minion-gem-data.mjs';
import { SKILLS } from '../src/skills/skill-data.mjs';
import { POB_PERSISTENT_EFFECT_GEMS } from '../src/skills/pob-persistent-effect-rules.mjs';
import {
  POB_PERSISTENT_ADAPTERS,
  POB_PERSISTENT_ADAPTER_BY_ID,
  POB_PERSISTENT_RUNTIME_STATUS,
} from '../src/skills/pob-persistent-adapters.mjs';

const persistentCatalog = POB_ACTIVE_GEMS.filter(gem => gem.category === 'persistent');
const implementedIds = new Set(['herald-of-agony', 'herald-of-purity', 'summon-skitterbots']);
const persistentEffectIds = new Set(POB_PERSISTENT_EFFECT_GEMS.map(gem => gem.id));
const noReservationIds = new Set(['pob-spellslinger', 'pob-automation', 'pob-autoexertion']);

test('persistent adapter registry covers all 43 PoB catalog rows exactly once', () => {
  const catalogIds = persistentCatalog.map(gem => gem.id);
  const statusIds = POB_PERSISTENT_RUNTIME_STATUS.map(status => status.id);
  const adapterIds = POB_PERSISTENT_ADAPTERS.map(adapter => adapter.id);

  assert.equal(persistentCatalog.length, 43);
  assert.equal(new Set(catalogIds).size, 43, 'catalog persistent IDs must be unique');
  assert.equal(new Set(statusIds).size, 43, 'runtime status IDs must be unique');
  assert.equal(new Set(adapterIds).size, 43, 'adapter IDs must be unique');
  assert.deepEqual(new Set(statusIds), new Set(catalogIds));
  assert.deepEqual(new Set(adapterIds), new Set(catalogIds));
  assert.equal(Object.keys(POB_PERSISTENT_ADAPTER_BY_ID).length, 43);
});

test('registry rows retain catalog source and match source-backed level and reservation data', () => {
  for (const gem of persistentCatalog) {
    const adapter = POB_PERSISTENT_ADAPTER_BY_ID[gem.id];
    const levelData = GEM_LEVEL_DATA[gem.id];
    assert.ok(adapter, `${gem.id} has a registry row`);
    assert.ok(levelData, `${gem.id} has source level data`);
    assert.equal(adapter.source, gem.source, `${gem.id} source matches catalog`);
    assert.equal(levelData.source, gem.source, `${gem.id} level data source matches catalog`);
    assert.equal(levelData.effect, gem.effectId, `${gem.id} effect matches source data`);
    assert.equal(levelData.sourceGem.metadataId, gem.metadataId, `${gem.id} metadata matches source data`);
    assert.equal(levelData.sourceGem.definitionCategory, gem.category, `${gem.id} category matches source data`);
    assert.equal(adapter.levelDataId, gem.id);
    assert.equal(adapter.reservationByLevel.length, levelData.levelRows.length);
    assert.deepEqual(adapter.reservationByLevel, levelData.levelRows.map(level => ({
      level: level.level,
      manaPercent: level.manaReservationPercent,
      lifePercent: level.lifeReservationPercent,
      manaFlat: level.manaReservationFlat ?? null,
      lifeFlat: level.lifeReservationFlat ?? null,
    })));
  }
});

test('persistent effect and minion runtime mappings align', () => {
  const implemented = POB_PERSISTENT_ADAPTERS.filter(adapter => adapter.status === 'implemented');
  assert.deepEqual(new Set(implemented.map(adapter => adapter.id)),
    new Set([...implementedIds, ...persistentEffectIds]));

  for (const adapter of implemented) {
    const runtime = adapter.runtime;
    assert.equal(runtime.projectSkillId, adapter.id);
    assert.equal(runtime.levelDataId, adapter.id);
    if (persistentEffectIds.has(adapter.id)) {
      assert.equal(runtime.runtimeTrigger, 'persistent-toggle');
      assert.ok(runtime.implementedMechanisms.some(mechanism =>
        mechanism.startsWith('逐级') || mechanism.includes('PoB')));
      assert.equal(adapter.minionGemId, null);
      assert.equal(adapter.minionSourceFamily, null);
    } else {
      assert.equal(adapter.minionGemId, runtime.minionGemDataId);
      assert.equal(adapter.minionSourceFamily, runtime.minionSourceFamily);
      assert.ok(SKILLS.some(skill => skill.id === runtime.projectSkillId));
      assert.ok(MINION_GEM_DATA.some(gem => gem.id === runtime.minionGemDataId));
    }
    assert.ok(Array.isArray(runtime.implementedMechanisms) && runtime.implementedMechanisms.length > 0);
    assert.ok(Array.isArray(runtime.evidence) && runtime.evidence.length > 0);
    if (!noReservationIds.has(adapter.id)) {
      assert.ok(adapter.reservationByLevel.some(level => level.manaPercent > 0 || level.lifePercent > 0 || (level.manaFlat || 0) > 0 || (level.lifeFlat || 0) > 0));
    }
  }
});

test('every non-implemented entry has an explicit per-gem reason and source mechanism evidence', () => {
  const nonImplemented = POB_PERSISTENT_ADAPTERS.filter(adapter => adapter.status !== 'implemented');
  // Four user-deferred banner/rift gems plus Smoke Mine, discarded with the
  // movement gems on 2026-12-25.
  assert.equal(nonImplemented.length, 5);
  assert.equal(nonImplemented.filter(adapter => adapter.status === 'excluded').length, 4);
  assert.equal(nonImplemented.filter(adapter => adapter.status === 'discarded').length, 1);
  assert.equal(nonImplemented.filter(adapter => adapter.status === 'missing-mechanics').length, 0);

  for (const adapter of nonImplemented) {
    assert.ok(['excluded', 'discarded', 'missing-mechanics'].includes(adapter.status), `${adapter.id} has a final state`);
    assert.ok(adapter.reason.includes(adapter.name), `${adapter.id} reason names the gem`);
    assert.ok(adapter.reason.includes(adapter.effectId), `${adapter.id} reason names the effect`);
    assert.ok(adapter.reason.length > 100, `${adapter.id} reason is specific`);
    assert.equal(adapter.runtime, null, `${adapter.id} must not claim a runtime mapping`);
  }
});
