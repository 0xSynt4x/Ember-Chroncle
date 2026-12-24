import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {advanceGame,createGame,getStats,perform} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const gemId = 'pob-ice-nova-alt-y';
const adapter = POB_ACTIVE_ADAPTERS[gemId];
const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

function sourceBlock(sourcePath, effectId) {
  const source = readFileSync(resolve(projectRoot, 'PathOfBuilding-dev/src/Data', sourcePath), 'utf8');
  const marker = 'skills[\"' + effectId + '\"] = {';
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `PoB source record must exist for ${effectId}`);
  const next = source.indexOf('\nskills[\"', start + marker.length);
  return source.slice(start, next === -1 ? undefined : next);
}

function sourceAverageHit(level) {
  const profile = pobGemRuntimeProfile(gemId, {level, quality: 0});
  const ranges = profile.damage.hitRanges.filter(range => range.status === 'present');
  assert.equal(ranges.length, 1, 'the source profile has one cold hit range');
  return (ranges[0].minimum + ranges[0].maximum) / 2;
}

test('Deep Freeze adapter matches PoB skill types, cast timing, and complete cold damage rows', (t) => {
  const sourceData = GEM_LEVEL_DATA[gemId];
  const catalogGem = POB_ACTIVE_GEMS.find(gem => gem.id === gemId);
  const skill = SKILLS.find(entry => entry.id === gemId);
  assert.ok(sourceData, 'PoB level rows are imported');
  assert.ok(catalogGem, 'Deep Freeze is selectable in the active gem catalog');
  assert.ok(skill, 'Deep Freeze has a runtime skill');

  const hasSource = existsSync(resolve(projectRoot, 'PathOfBuilding-dev/src/Data', adapter.pob.source));
  if (hasSource) {
    const block = sourceBlock(adapter.pob.source, adapter.pob.effectId);
    const typesLine = block.match(/^\s*skillTypes\s*=\s*\{([^\n]*)/m)?.[1];
    const sourceTypes = [...(typesLine || '').matchAll(/SkillType\.([A-Za-z0-9_]+)\]\s*=\s*true/g)]
      .map(match => match[1]);
    const castTime = Number(block.match(/^\s*castTime\s*=\s*([\d.]+)/m)?.[1]);
    assert.deepEqual(adapter.pob.skillTypes, sourceTypes);
    assert.equal(adapter.actionInterval.seconds, castTime);
    assert.equal(skill.interval, castTime);
  }
  assert.equal(adapter.actionInterval.source, 'PoB castTime');
  assert.equal(adapter.mechanics.hit.damageType, 'cold');
  assert.equal(adapter.mechanics.hit.targetHitsPerCast, 1);
  assert.equal(skill.effects.damageBase, 'pob-gem-level-rows');
  assert.equal(skill.effects.damageType, 'cold');
  assert.ok(adapter.unsupportedMechanics.some(text => text.includes('冻结阈值强化')));
  assert.equal(sourceData.levelRows.length, sourceData.cap);
  assert.equal(sourceData.sourceLevelRows.length, sourceData.cap);
  assert.equal(sourceData.min.length, sourceData.cap);
  assert.equal(sourceData.max.length, sourceData.cap);
  assert.equal(sourceData.addedDamageEffectiveness.length, sourceData.cap);

  for (const level of [1, 20]) {
    const row = sourceData.levelRows[level - 1];
    assert.equal(sourceData.min[level - 1], row.statValues.spell_minimum_base_cold_damage);
    assert.equal(sourceData.max[level - 1], row.statValues.spell_maximum_base_cold_damage);
    assert.equal(sourceData.addedDamageEffectiveness[level - 1],
      sourceData.sourceLevelRows[level - 1].sourceFields.damageEffectiveness);
  }
  if (!hasSource) return t.skip('local PathOfBuilding-dev source snapshot not present');
});

test('equipped Deep Freeze deals source-level damage on its 0.7-second auto-combat cadence', () => {
  const state = createGame('scion', 9422);
  state.level = 100;
  equipGemAttributes(state);
  for (const member of equippedGemGroups(state).flatMap(group => group.active)) {
    if (member.instance) {
      const removed = perform(state, 'gem-unsocket', {slot: member.equipmentSlot, index: member.socketIndex});
      assert.equal(removed.ok, true, removed.message);
    }
  }

  state.equipment.weapon.sockets = createSocketLayout(['白'], [[0]]);
  const instance = createGemInstance(state, gemId, {level: 20});
  const installed = perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id});
  assert.equal(installed.ok, true, installed.message);

  const skill = SKILLS.find(entry => entry.id === gemId);
  const stats = getStats(state);
  assert.equal(nativeSkillDamage(state, skill, stats).hit, sourceAverageHit(20));
  const firstEnemy = state.enemy;
  const firstEnemyHp = firstEnemy?.hp ?? 0;
  state.running = true;

  advanceGame(state, 0.5);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 0, 'it does not fire before the source cast time');
  advanceGame(state, 0.25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1, 'the first cast occurs at 0.75 seconds');
  assert.ok(state.kills > 0 || (firstEnemy && state.enemy === firstEnemy && firstEnemy.hp < firstEnemyHp),
    'the ordinary auto-combat hit damages the target');

  advanceGame(state, 0.5);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1, 'the next cast waits for its full 0.7-second interval');
  advanceGame(state, 0.25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 2, 'the next cast occurs after three 0.25-second combat ticks');
});
