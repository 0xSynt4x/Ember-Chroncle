import test from 'node:test';
import assert from 'node:assert/strict';
import {DAMAGE_BASE, DAMAGE_INCREMENT, GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {pobActiveEncounter} from '../src/skills/pob-active-damage.mjs';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gainVaalSouls, gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const id = 'pob-vaal-lightning-strike';
const weapon = {physical:{min:80, max:120}};

test('3.19 瓦尔闪电打击缺省等级列按 PoB 的 1 解析，原始行不变', () => {
  const original = structuredClone(GEM_LEVEL_DATA[id].sourceLevelRows[0]);
  assert.deepEqual(original.values, [], 'PoB v2.21.1 的 1 级行没有位置列');
  const profile = pobGemRuntimeProfile(id);
  for (const stat of ['attack_minimum_added_lightning_damage',
    'attack_maximum_added_lightning_damage', 'number_of_additional_projectiles']) {
    assert.equal(profile.stats.merged[stat], 1, stat);
    assert.equal(profile.stats.statResolutions[stat].method, 'pob-default-stat-value');
  }
  assert.equal(profile.damage.hitRanges[0].status, 'present');
  assert.deepEqual(GEM_LEVEL_DATA[id].sourceLevelRows[0], original);
  const melee = pobActiveEncounter(id, {weapon, weaponIntervalSeconds:1});
  assert.deepEqual(melee.segments[0].hitParts,
    {physical:50, fire:0, cold:0, lightning:51, chaos:0});
  assert.equal(melee.events[0].projectiles, 2);
  const pulse = pobActiveEncounter(id, {weapon, weaponIntervalSeconds:1, activation:true});
  assert.equal(pulse.segments.length, 2);
  assert.ok(pulse.segments.every(segment => segment.hit === 101));
  assert.deepEqual(pulse.segments.map(segment => segment.targetScope), ['leader', 'distinct']);
  const extra = pobActiveEncounter(id,
    {weapon, weaponIntervalSeconds:1, activation:true, additionalProjectiles:4});
  assert.deepEqual(extra.segments.map(segment => segment.targetScope),
    ['leader', ...Array(5).fill('distinct')]);
});

test('3.19 瓦尔闪电打击 2 级显式伤害列保留 PoB 效能插值', () => {
  const data = GEM_LEVEL_DATA[id];
  const row = data.sourceLevelRows[1];
  const definition = data.sourceSkillDefinition;
  const steps = row.levelRequirement - 1;
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * steps)
    * definition.baseEffectiveness.value * (1 + definition.incrementalEffectiveness.value) ** steps;
  const minimum = Math.floor(effectiveness * row.values[0] + .5);
  const maximum = Math.floor(effectiveness * row.values[1] + .5);
  const profile = pobGemRuntimeProfile(id, {level:2});
  assert.equal(profile.damage.hitRanges[0].minimum, minimum);
  assert.equal(profile.damage.hitRanges[0].maximum, maximum);
  const action = pobActiveEncounter(id, {level:2, weapon, weaponIntervalSeconds:1});
  assert.equal(action.segments[0].hit,
    100 * row.sourceFields.baseMultiplier + (minimum + maximum) / 2 * row.sourceFields.damageEffectiveness);
  assert.equal(action.events[0].projectiles, 1 + row.values[2]);
});

test('1 级瓦尔闪电打击满魂后真实释放并创建持续球体', () => {
  const state = createGame('shadow', 918);
  state.level = 100;
  equipGemAttributes(state);
  assert.ok(perform(state, 'gem-unsocket', {slot:'weapon', index:0}).ok);
  const gem = createGemInstance(state, id);
  assert.ok(perform(state, 'gem-socket', {slot:'weapon', index:0, id:gem.id}).ok);
  const stats = getStats(state);
  state.playerHp = stats.maxHp;
  state.mana = stats.manaCap;
  state.running = true;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  state.enemy.pack.lastHp = 1e9;
  gainVaalSouls(state, gem.id, 1000);
  const runtime = gemRuntimeFor(state, gem.id);
  assert.equal(runtime.storedUses, 2);
  const previousCasts = runtime.castCount;
  runtime.actionTimer = 100;
  advanceGame(state, .25);
  assert.equal(runtime.storedUses, 1);
  assert.equal(runtime.castCount, previousCasts + 1);
  const timer = state.enemy.activeTimers.find(timer => timer.kind === 'lightning-orb'
    && timer.instanceId === gem.id);
  assert.ok(timer);
  const previousPulses = timer.remaining;
  const afterMelee = state.enemy.hp;
  runtime.actionTimer = 0;
  runtime.cooldownRemaining = 10;
  advanceGame(state, .5);
  assert.equal(timer.remaining, previousPulses - 1, '不再次施放技能时球体按时激活');
  assert.ok(state.enemy.hp < afterMelee, '球体周期命中附着目标');
});
