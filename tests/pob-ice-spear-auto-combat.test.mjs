import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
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
import {gemAddedDamageEffectiveness} from '../src/skills/gem-levels.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const gemId = 'pob-ice-spear';
const adapter = POB_ACTIVE_ADAPTERS[gemId];
const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

function sourceBlock(sourcePath, effectId) {
  const source = readFileSync(resolve(projectRoot, 'PathOfBuilding-dev/src/Data', sourcePath), 'utf8');
  const marker = 'skills["' + effectId + '"] = {';
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'PoB source record must exist for ' + effectId);
  const next = source.indexOf('\nskills["', start + marker.length);
  return source.slice(start, next === -1 ? undefined : next);
}

function averageSourceHit(level) {
  const profile = pobGemRuntimeProfile(gemId, {level, quality: 0});
  return profile.damage.hitRanges.reduce((total, range) =>
    total + (range.status === 'present' ? (range.minimum + range.maximum) / 2 : 0), 0);
}

test('Ice Spear adapter matches PoB skill types, timing, source rows, and equipment qualification', (t) => {
  if (!existsSync(resolve(projectRoot, 'PathOfBuilding-dev/src/Data', adapter.pob.source))) { t.skip('local PoB source snapshot not present'); return; }
  const catalogGem = POB_ACTIVE_GEMS.find(gem => gem.id === gemId);
  const sourceData = GEM_LEVEL_DATA[gemId];
  const skill = SKILLS.find(entry => entry.id === gemId);
  assert.ok(catalogGem, 'Ice Spear is a selectable active gem');
  assert.ok(sourceData, 'Ice Spear has imported PoB level data');
  assert.ok(skill, 'Ice Spear is present in the runtime skill list');
  assert.doesNotMatch(adapter.name, /[\p{Script=Latin}]/u);
  assert.doesNotMatch(adapter.description, /[\p{Script=Latin}]/u);

  const block = sourceBlock(adapter.pob.source, adapter.pob.effectId);
  const typesLine = block.match(/^\s*skillTypes\s*=\s*\{([^\n]*)/m)?.[1];
  const sourceTypes = [...(typesLine || '').matchAll(/SkillType\.([A-Za-z0-9_]+)\]\s*=\s*true/g)]
    .map(match => match[1]);
  const castTime = Number(block.match(/^\s*castTime\s*=\s*([\d.]+)/m)?.[1]);

  assert.deepEqual(adapter.pob.skillTypes, sourceTypes);
  assert.deepEqual(adapter.pob.skillTypes, catalogGem.skillTypes);
  assert.equal(sourceData.source, 'Skills/act_int.lua');
  assert.equal(adapter.actionInterval.seconds, castTime);
  assert.equal(adapter.actionInterval.source, 'PoB castTime');
  assert.equal(skill.interval, castTime);
  assert.deepEqual(adapter.allowedWeaponTypes, Object.keys(WEAPON_TYPES));
  assert.doesNotMatch(block, /^\s*weaponTypes\s*=/m);
  assert.doesNotMatch(block, /SkillType\.(?:RequiresShield|DualWieldOnly|RequiresStaff|RequiresBow)/);
  assert.equal(adapter.mechanics.hit.damageType, 'cold');
  assert.equal(adapter.mechanics.hit.targetHitsPerCast, 1);
  assert.equal(skill.effects.damageBase, 'pob-gem-level-rows');
  assert.equal(skill.effects.damageType, 'cold');
  assert.equal(skill.effects.critChance, undefined);

  const sourceDamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'].filter(type =>
    sourceData.sourceSkillDefinition.stats.includes('spell_minimum_base_' + type + '_damage') &&
    sourceData.sourceSkillDefinition.stats.includes('spell_maximum_base_' + type + '_damage'));
  assert.deepEqual(sourceDamageTypes, ['cold']);
  assert.equal(sourceData.levelRows.length, sourceData.cap);
  assert.equal(sourceData.sourceLevelRows.length, sourceData.cap);
  assert.equal(sourceData.min.length, sourceData.cap);
  assert.equal(sourceData.max.length, sourceData.cap);
  assert.equal(sourceData.addedDamageEffectiveness.length, sourceData.cap);
  assert.equal(sourceData.sourceLevelRows[0].sourceFields.critChance, 7.5);
  assert.equal(sourceData.sourceSkillDefinition.qualityStats.value['ice_spear_second_form_critical_strike_multiplier_+'], 2);

  for (const level of [1, 20]) {
    const row = sourceData.levelRows[level - 1];
    const sourceRow = sourceData.sourceLevelRows[level - 1];
    assert.equal(sourceData.min[level - 1], row.statValues.spell_minimum_base_cold_damage);
    assert.equal(sourceData.max[level - 1], row.statValues.spell_maximum_base_cold_damage);
    assert.equal(sourceData.addedDamageEffectiveness[level - 1], sourceRow.sourceFields.damageEffectiveness);
    assert.equal(gemAddedDamageEffectiveness(gemId, level), sourceRow.sourceFields.damageEffectiveness);
  }
  assert.deepEqual(adapter.unsupportedMechanics, [
    'PoB 每次施放的两个投射物数量、散射方向、飞行时间与穿透不模拟，每次施放只结算一次命中。',
    'PoB 基础 7.5% 暴击几率、第二形态的 +600% 暴击几率、逐级暴击伤害加成与每点品质 +2% 暴击伤害不模拟。',
    '第二形态的 +300% 投射物速度不模拟。',
  ]);
});

test('an equipped Ice Spear gem applies PoB-level damage in ordinary auto-combat', () => {
  const state = createGame('witch', 9451);
  state.level = 100;
  equipGemAttributes(state);
  for (const member of equippedGemGroups(state).flatMap(group => group.active)) {
    if (member.instance) {
      const removed = perform(state, 'gem-unsocket', {slot: member.equipmentSlot, index: member.socketIndex});
      assert.equal(removed.ok, true, removed.message);
    }
  }

  state.equipment.weapon.sockets = createSocketLayout(['白'], [[0]]);
  const instance = createGemInstance(state, gemId, {level: 1});
  const installed = perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id});
  assert.equal(installed.ok, true, installed.message);

  const skill = SKILLS.find(entry => entry.id === gemId);
  const levelOneStats = getStats(state);
  assert.equal(nativeSkillDamage(state, skill, levelOneStats).hit, averageSourceHit(1));
  assert.ok(levelOneStats.damageParts.cold > 0, 'PoB cold base hit reaches the combat calculation');

  instance.level = 20;
  const trained = perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id});
  assert.equal(trained.ok, true, trained.message);
  const levelTwentyStats = getStats(state);
  assert.equal(nativeSkillDamage(state, skill, levelTwentyStats).hit, averageSourceHit(20));

  const initialEnemy = state.enemy;
  const initialEnemyHp = initialEnemy?.hp ?? 0;
  const initialKills = state.kills;
  state.running = true;
  advanceGame(state, 2);
  assert.ok(gemRuntimeFor(state, instance.id).castCount > 0, 'ordinary combat casts the equipped Ice Spear instance');
  assert.ok(state.kills > initialKills || (initialEnemy && state.enemy === initialEnemy && initialEnemy.hp < initialEnemyHp),
    'ordinary Ice Spear combat damages its target');
});
