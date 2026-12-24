import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {advanceGame,createGame,getStats,perform} from '../src/core/engine.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';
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

const gemId = 'pob-unearth';
const adapter = POB_ACTIVE_ADAPTERS[gemId];
const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

function sourceBlock(sourcePath, effectId) {
  const source = readFileSync(resolve(projectRoot, 'PathOfBuilding-dev/src/Data', sourcePath), 'utf8');
  const marker = 'skills[\"' + effectId + '\"] = {';
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'PoB source record must exist for ' + effectId);
  const next = source.indexOf('\nskills[\"', start + marker.length);
  return source.slice(start, next === -1 ? undefined : next);
}

function averageSourceHit(level) {
  const profile = pobGemRuntimeProfile(gemId, {level, quality: 0});
  return profile.damage.hitRanges.reduce((total, range) =>
    total + (range.status === 'present' ? (range.minimum + range.maximum) / 2 : 0), 0);
}

test('Unearth source timing, skill types, damage rows, and weapon qualification match PoB', (t) => {
  const catalogGem = POB_ACTIVE_GEMS.find(gem => gem.id === gemId);
  const sourceData = GEM_LEVEL_DATA[gemId];
  const skill = SKILLS.find(entry => entry.id === gemId);
  assert.ok(catalogGem, 'Unearth is a selectable active gem definition');
  assert.ok(sourceData, 'Unearth has imported PoB level data');
  assert.ok(skill, 'Unearth is present in the runtime skill list');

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
    assert.doesNotMatch(block, /^\s*weaponTypes\s*=/m);
    assert.doesNotMatch(block, /SkillType\.(?:RequiresShield|DualWieldOnly|RequiresStaff|RequiresBow)/);
  }
  assert.equal(adapter.actionInterval.source, 'PoB castTime');
  assert.deepEqual(adapter.allowedWeaponTypes, Object.keys(WEAPON_TYPES));
  assert.equal(adapter.mechanics.hit.damageType, 'physical');
  assert.equal(adapter.mechanics.hit.targetHitsPerCast, 1);
  assert.equal(skill.effects.damageBase, 'pob-gem-level-rows');
  assert.equal(skill.effects.repeat, undefined);
  assert.equal(skill.effects.damageType, 'physical');
  const sourceDamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'].filter(type =>
    sourceData.sourceSkillDefinition.stats.includes(`spell_minimum_base_${type}_damage`) &&
    sourceData.sourceSkillDefinition.stats.includes(`spell_maximum_base_${type}_damage`));
  assert.deepEqual(sourceDamageTypes, ['physical']);
  assert.equal(sourceData.min.length, sourceData.cap);
  assert.equal(sourceData.max.length, sourceData.cap);
  assert.equal(sourceData.addedDamageEffectiveness.length, sourceData.cap);

  for (const level of [1, 20]) {
    const sourceRow = sourceData.levelRows[level - 1];
    assert.equal(sourceData.min[level - 1], sourceRow.statValues.spell_minimum_base_physical_damage);
    assert.equal(sourceData.max[level - 1], sourceRow.statValues.spell_maximum_base_physical_damage);
    assert.equal(sourceData.addedDamageEffectiveness[level - 1],
      sourceData.sourceLevelRows[level - 1].sourceFields.damageEffectiveness);
  }
  if (!hasSource) return t.skip('local PathOfBuilding-dev source snapshot not present');
});

test('an equipped Unearth gem performs its PoB-level physical hit in ordinary auto-combat', () => {
  const state = createGame('witch', 9421);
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
  const baseHit = nativeSkillDamage(state, skill, stats);
  assert.equal(baseHit.hit, averageSourceHit(20));
  assert.ok(stats.damageParts.physical > 0, 'PoB physical base hit reaches the combat damage calculation');

  const initialEnemy = state.enemy;
  const initialEnemyHp = initialEnemy?.hp ?? 0;
  const initialKills = state.kills;
  state.running = true;
  advanceGame(state, 2);
  assert.ok(gemRuntimeFor(state, instance.id).castCount > 0, 'automatic combat casts the equipped gem instance');
  assert.ok(state.kills > initialKills || (initialEnemy && state.enemy === initialEnemy && state.enemy.hp < initialEnemyHp),
    'automatic Unearth combat damages its target');
});
