import test from 'node:test';
import assert from 'node:assert/strict';
import { POB_ACTIVE_GEMS } from '../src/data/pob-active-gem-catalog.mjs';
import { GEM_LEVEL_DATA } from '../src/data/gem-level-data.mjs';
import {
  POB_PERSISTENT_AURA_GEMS,
  POB_PERSISTENT_EFFECT_GEMS,
  readPobPersistentSourceValue,
  resolvePersistentDeployment,
  resolvePobPersistentAuraGem,
} from '../src/skills/pob-persistent-effect-rules.mjs';

// Aura skills by aura tag: Pride and Flesh and Stone in, heralds out.
const expectedIds = [
  'pob-haste', 'pob-purity-of-elements', 'pob-vitality', 'pob-discipline', 'pob-grace',
  'pob-determination', 'pob-anger', 'pob-hatred', 'pob-wrath', 'pob-clarity',
  'pob-purity-of-fire', 'pob-purity-of-ice', 'pob-purity-of-lightning', 'pob-precision',
  'pob-malevolence', 'pob-zealotry', 'pob-flesh-and-stone', 'pob-pride',
];
const effectIds = POB_PERSISTENT_EFFECT_GEMS.map(gem => gem.id);

test('aura API contains the 18 aura-tag gems with Chinese panel-ready fields', () => {
  assert.deepEqual(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id), expectedIds);
  assert.equal(new Set(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id)).size, 18);
  for (const gem of POB_PERSISTENT_AURA_GEMS) {
    assert.ok(gem.name && /[\u3400-\u9fff]/u.test(gem.name), gem.id + ' has a Chinese name');
    assert.ok(gem.description && /[\u3400-\u9fff]/u.test(gem.description), gem.id + ' has a Chinese description');
    assert.ok(Array.isArray(gem.supportedEffectRules));
    assert.ok(Array.isArray(gem.qualityEffectRules));
    assert.ok(Array.isArray(gem.unsupportedQualityMechanics));
    assert.ok(Array.isArray(gem.unsupportedMechanics) && gem.unsupportedMechanics.length > 0);
    assert.equal(gem.reservationSource.mana.sourcePath, 'levelRows[level - 1].manaReservationPercent');
    assert.equal(gem.reservationSource.life.sourcePath, 'levelRows[level - 1].lifeReservationPercent');
    assert.equal(gem.reservationSource.manaFlat.sourcePath, 'levelRows[level - 1].manaReservationFlat');
    assert.equal(gem.reservationSource.lifeFlat.sourcePath, 'levelRows[level - 1].lifeReservationFlat');
  }
});

test('persistent effect directory contains 35 source-backed entries with unique IDs', () => {
  assert.equal(POB_PERSISTENT_EFFECT_GEMS.length, 35);
  assert.equal(new Set(effectIds).size, 35);
  assert.equal(effectIds.includes('pob-smoke-mine'), false, 'movement gems are discarded');
  for (const gem of POB_PERSISTENT_EFFECT_GEMS) {
    assert.ok(gem.name && /[\u3400-\u9fff]/u.test(gem.name), gem.id + ' has a Chinese name');
    assert.ok(gem.description && /[\u3400-\u9fff]/u.test(gem.description), gem.id + ' has a Chinese description');
    assert.ok(gem.effectId && gem.source && gem.levelDataId === gem.id);
    assert.ok(Array.isArray(gem.supportedEffectRules));
    assert.ok(Array.isArray(gem.reservationEffectRules));
    assert.ok(Array.isArray(gem.unsupportedMechanics));
    assert.ok(gem.unsupportedMechanics.every(rule => rule.statId && rule.sourcePath && rule.reason));
    assert.ok(Array.isArray(gem.sourceMissingMechanics));
  }
});

test('every persistent effect source stat is classified, and numeric source paths resolve at levels 1 and 20', () => {
  for (const id of effectIds) {
    const gem = POB_PERSISTENT_EFFECT_GEMS.find(entry => entry.id === id);
    const catalog = POB_ACTIVE_GEMS.find(entry => entry.id === id);
    const data = GEM_LEVEL_DATA[id];
    assert.equal(catalog.category, 'persistent');
    assert.equal(gem.effectId, catalog.effectId);
    assert.equal(gem.source, catalog.source);
    assert.equal(gem.levelDataId, id);
    assert.equal(data.source, catalog.source);

    const numericRules = [...gem.supportedEffectRules, ...gem.deploymentEffectRules, ...gem.hitEffectRules];
    const classified = new Set([
      ...numericRules.map(rule => rule.statId),
      ...gem.reservationEffectRules.map(rule => rule.statId),
      ...gem.unsupportedMechanics.map(item => item.statId),
    ]);
    for (const statId of gem.sourceStatIds) assert.ok(classified.has(statId), id + ' classifies ' + statId);
    for (const rule of numericRules) {
      const sourceIds = rule.qualityOnly ? Object.keys(data.qualityStats) : gem.sourceStatIds;
      assert.ok(sourceIds.includes(rule.statId), id + ' has source stat ' + rule.statId);
      for (const level of [1, 20]) {
        const value = readPobPersistentSourceValue(id, rule.sourcePath, level);
        assert.ok(Number.isFinite(value), id + ' resolves ' + rule.statId + ' at level ' + level);
      }
      assert.ok(Number.isFinite(rule.scale), id + ' declares a numeric unit scale');
      assert.ok(rule.targetStatsField, id + ' declares a target stats field');
    }
    for (const item of gem.unsupportedMechanics) {
      if (!gem.sourceStatIds.includes(item.statId)) continue;
      for (const level of [1, 20]) {
        const value = readPobPersistentSourceValue(id, item.sourcePath, level);
        assert.ok(Number.isFinite(value), id + ' resolves unsupported source ' + item.statId + ' at ' + level);
      }
    }
  }
});

test('persistent effect resolver scales supported stats and preserves per-level mana/life reservation', () => {
  for (const id of effectIds) {
    const data = GEM_LEVEL_DATA[id];
    for (const level of [1, 20]) {
      const resolved = resolvePobPersistentAuraGem(id, level);
      const row = data.levelRows[level - 1];
      assert.equal(resolved.id, id);
      assert.equal(resolved.level, level);
      assert.ok(Math.abs(resolved.reservation.manaPct - row.manaReservationPercent / 100) < 1e-12);
      assert.ok(Math.abs(resolved.reservation.lifePct - row.lifeReservationPercent / 100) < 1e-12);
      assert.equal(resolved.reservation.manaFlat, row.manaReservationFlat ?? null);
      assert.equal(resolved.reservation.lifeFlat, row.lifeReservationFlat ?? null);
      for (const rule of POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === id).supportedEffectRules) {
        const raw = readPobPersistentSourceValue(id, rule.sourcePath, level);
        // Type-3 coefficient stats scale by effectiveness, not raw*scale.
        const statIndex = (data.sourceSkillDefinition?.stats ?? []).indexOf(rule.statId);
        if (data.levelRows[level - 1]?.statInterpolation?.[statIndex] === 3) continue;
        assert.ok(Math.abs(resolved.stats[rule.targetStatsField] - raw * rule.scale) < 1e-12);
      }
    }
  }
  assert.ok(Math.abs(resolvePobPersistentAuraGem('pob-haste', 1).stats.attackSpeed - 0.15) < 1e-12);
  assert.equal(resolvePobPersistentAuraGem('pob-vitality', 1).stats.regen, 10);
  assert.equal(resolvePobPersistentAuraGem('pob-vitality', 20).stats.regen, 193.2);
  assert.equal(resolvePobPersistentAuraGem('pob-purity-of-fire', 20).stats.maxFireResistance, 0.04);
  assert.equal(resolvePobPersistentAuraGem('pob-hatred', 20).stats.extraPhysCold, 0.25);
  assert.equal(resolvePobPersistentAuraGem('pob-hatred', 20).stats.coldMorePct, 0.18);
  assert.equal(resolvePobPersistentAuraGem('pob-determination', 20).stats.armor, 2051);
  assert.equal(resolvePobPersistentAuraGem('pob-determination', 20).stats.armorMorePct, 0.49);
  assert.equal(resolvePobPersistentAuraGem('pob-purity-of-elements', 20, 20).stats.resistance, 0.34);
  assert.ok(Math.abs(resolvePobPersistentAuraGem('pob-purity-of-fire', 20, 20).stats.fireResistance - 0.41) < 1e-12);
});

test('unsupported immunity, conversion, duration, distance and conditional ground mechanics remain explicit', () => {
  const byId = new Map(POB_PERSISTENT_AURA_GEMS.map(gem => [gem.id, gem]));
  const hasUnsupported = (id, statId) => byId.get(id).unsupportedMechanics.some(item => item.statId === statId);
  assert.ok(hasUnsupported('pob-purity-of-elements', 'immune_to_status_ailments'));
  assert.equal(hasUnsupported('pob-hatred', 'physical_damage_%_to_add_as_cold'), false);
  assert.ok(hasUnsupported('pob-malevolence', 'delirium_skill_effect_duration_+%'));
  // Zealotry 奉献地面已在引擎命中入口实装(10%),按 hitEffectRules 分类,不再标 unsupported。
  assert.ok(byId.get('pob-zealotry').hitEffectRules.some(rule => rule.statId === 'create_consecrated_ground_on_hit_%_vs_rare_or_unique_enemy'));
  for (const id of expectedIds) {
    if (id === 'pob-flesh-and-stone') continue; // radius constant, classified below
    assert.ok(hasUnsupported(id, 'active_skill_base_radius_+'), id + ' records aura distance as unsupported');
  }
});

test('quality stats are source-backed and classified as supported or explicit area-only exclusions', () => {
  const expectedQualityTargets = new Map([
    ['pob-arctic-armour', ['arcticDurationPct']],
    ['pob-blood-and-sand', ['stanceCooldownRecovery']],
    ['pob-flesh-and-stone', ['stanceCooldownRecovery']],
    ['pob-petrified-blood', ['delayedLifeLossPct']],
    ['pob-herald-of-ash', ['firePct']],
    ['pob-herald-of-ice', ['coldPct']],
    ['pob-herald-of-thunder', ['lightningPct']],
  ]);
  for (const gem of POB_PERSISTENT_EFFECT_GEMS) {
    const deploymentQuality = gem.deploymentEffectRules.filter(rule => rule.qualityPath);
    for (const rule of deploymentQuality) {
      for (const level of [1, 20]) {
        const raw = rule.qualityOnly ? 0 : readPobPersistentSourceValue(gem.id, rule.sourcePath, level);
        const perQuality = readPobPersistentSourceValue(gem.id, rule.qualityPath, level);
        assert.equal(perQuality, GEM_LEVEL_DATA[gem.id].qualityStats[rule.statId]);
        for (const quality of [0, 20, 30]) {
          const effects = resolvePersistentDeployment(gem.id, level, quality);
          assert.equal(effects[rule.targetStatsField], (raw + Math.trunc(perQuality * quality)) * rule.scale);
          assert.ok(!Object.hasOwn(resolvePobPersistentAuraGem(gem.id, level, quality).stats, rule.targetStatsField));
        }
      }
    }
    const quality = new Set([
      ...gem.qualityEffectRules.map(rule => rule.statId),
      ...deploymentQuality.map(rule => rule.statId),
      ...gem.unsupportedQualityMechanics.map(item => item.statId),
    ]);
    for (const statId of Object.keys(GEM_LEVEL_DATA[gem.id].qualityStats ?? {})) assert.ok(quality.has(statId), gem.id + ' classifies quality ' + statId);
    assert.deepEqual(gem.qualityEffectRules.map(rule => rule.targetStatsField), expectedQualityTargets.get(gem.id) ?? []);
  }
});

test('resolver rejects invalid gem IDs and levels', () => {
  assert.throws(() => resolvePobPersistentAuraGem('unknown-gem'), RangeError);
  assert.throws(() => resolvePobPersistentAuraGem('pob-haste', 0), RangeError);
  assert.throws(() => resolvePobPersistentAuraGem('pob-haste', 41), RangeError);
});
