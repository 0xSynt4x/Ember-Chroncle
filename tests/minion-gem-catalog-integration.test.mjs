import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {MINION_GEM_DATA, MINION_GEM_EXCLUSIONS} from '../src/data/minion-gem-data.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {SKILLS, skillWeaponReason} from '../src/skills/skill-data.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance, gemDefinition, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gainVaalSouls, gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const runtimeSkillId = gemId => gemId === 'summon-skeletons' ? 'summon' : gemId;
// Blink/Mirror Arrow are movement skills: discarded as a class on 2026-12-25,
// so their catalog rows stay for source completeness but cannot be equipped.
const discardedIds = new Set([
  'blink-arrow','blink-arrow-bombarding-clones','blink-arrow-prismatic-clones',
  'mirror-arrow','mirror-arrow-bombarding-clones','mirror-arrow-prismatic-clones',
  // Holy Strike deleted by user decision 2026-12-26 (skill-data/gem-instances).
  'holy-strike',
]);

function character(skillId, seed = 9127) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  const skill = SKILLS.find(value => value.id === skillId);
  assert.ok(skill, 'missing runtime skill ' + skillId);
  equipSkillWeapon(state, skill);
  socketSkill(state, skillId, {level:20});
  return state;
}

function ensureSocketCapacity(state, count) {
  const item = state.equipment.weapon;
  if (item.sockets?.colors?.length >= count) return;
  const existing = [...(item.sockets?.gemIds ?? [])];
  item.sockets = createSocketLayout(Array(count).fill('白'), [
    Array.from({length:count}, (_, index) => index),
  ]);
  for (let index = 0; index < existing.length; index++) {
    if (existing[index] === null) continue;
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:existing[index]});
    assert.ok(result.ok, result.message);
  }
}

function socketSkill(state, skillId, {level = 20, quality = 0, index = 0} = {}) {
  ensureSocketCapacity(state, index + 1);
  const instance = createGemInstance(state, skillId, {level, quality});
  const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
  assert.ok(result.ok, skillId + ': ' + result.message);
  if (SKILLS.find(skill => skill.id === skillId)?.effects?.minion) {
    state.allies.mode = 'minion';
    state.allies.sourceSkillId = skillId;
    state.allies.targetAt = state.enemy?.startedAt ?? null;
    state.allies.ready = state.elapsed;
    state.allies.castReadyAt = state.elapsed;
  }
  return instance;
}

function equippedGem(state, index = 0) {
  const instanceId = state.equipment.weapon.sockets.gemIds[index];
  return instanceId ? state.gemInstances[instanceId] : null;
}

function equipSkillWeapon(state, skill) {
  if (skill.weapons.includes(state.equipment.weapon.weaponType)) return;
  const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
  state.inventory.push(weapon);
  const result = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
  assert.ok(result.ok, result.message);
}

function selectSkill(state, skillId) {
  const skill = SKILLS.find(value => value.id === skillId);
  assert.ok(skill, 'missing runtime skill ' + skillId);
  equipSkillWeapon(state, skill);
  socketSkill(state, skillId);
  assert.equal(equippedGem(state).definitionId, skillId);
  assert.equal(getStats(state).gemLayout.mainActive, true, skillId + ' should be active in a normal character');
}

function startIdleEncounter(state, hp = 900_000_000) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  assert.ok(state.enemy, 'idle simulation should create an enemy');
  Object.assign(state.enemy, {hp, maxHp:hp, damage:0, interval:10});
}

function advanceAgainstKillableTargets(state, seconds) {
  const steps = Math.ceil(seconds * 4);
  for (let index = 0; index < steps; index++) {
    if (!state.enemy) {
      advanceGame(state, .25);
      continue;
    }
    Object.assign(state.enemy, {hp:1, maxHp:1, damage:0, interval:10, rarity:'rare'});
    advanceGame(state, .25);
  }
}

test('55 条 PoB 召唤宝石都有独立来源和完整等级表，位移类已抛弃、其余有可运行主技能映射', () => {
  assert.equal(MINION_GEM_DATA.length, 55);
  assert.equal(new Set(MINION_GEM_DATA.map(gem => gem.id)).size, 55);
  assert.equal(new Set(MINION_GEM_DATA.map(gem => gem.grantedEffect)).size, 55, 'each creating effect has one runtime definition');
  assert.equal(new Set(MINION_GEM_DATA.map(gem => gem.pob.gemMetadataId)).size, 55, 'each PoB gem variant has its own source metadata entry');

  const pobWeaponTypes = {
    'One Handed Axe':'axe', 'Two Handed Axe':'axe',
    'One Handed Mace':'mace', 'Two Handed Mace':'mace',
    'One Handed Sword':'sword', 'Two Handed Sword':'sword', 'Thrusting One Handed Sword':'sword',
    Claw:'claw', Dagger:'dagger', Bow:'bow', Wand:'wand', Staff:'staff', Sceptre:'sceptre',
  };

  for (const source of MINION_GEM_DATA) {
    const skillId = runtimeSkillId(source.id);
    if (source.id === 'holy-strike') {
      assert.equal(SKILLS.find(value => value.id === skillId), undefined, source.id + ' is deleted from the skill catalog');
      assert.equal(isGemAvailable(skillId), false, source.id);
      continue;
    }
    const skill = SKILLS.find(value => value.id === skillId);
    assert.ok(skill, source.id + ' has a normal main skill entry');
    assert.equal(skill.name, source.name, source.id + ' display name should match the PoB gem catalog');
    assert.equal(skill.effects.minion.sourceId, source.id);
    assert.ok(source.pob.skillTypes.includes('CreatesMinion') || source.pob.skillTypes.includes('CreatesSentinelMinion'),
      source.id + ' should be classified as creating a minion by PoB');

    const levelTable = GEM_LEVEL_DATA[skillId];
    assert.ok(levelTable, source.id + ' has a PoB-derived gem level table');
    assert.equal(levelTable.minionGemId, source.id);
    assert.equal(levelTable.minionSource, 'minion-gem-data');
    assert.equal(levelTable.effect, source.grantedEffect);
    assert.equal(levelTable.cap, source.pob.levelRows.length);
    assert.equal(levelTable.cap, 40);

    const expectedWeapons = source.pob.allowedWeaponTypes.length
      ? [...new Set(source.pob.allowedWeaponTypes.map(name => pobWeaponTypes[name]).filter(Boolean))].sort()
      : Object.keys(WEAPON_TYPES).sort();
    if (source.idleSimulation.requirements.includes('ranged-weapon-item-or-lingering-blade')) {
      expectedWeapons.splice(0, expectedWeapons.length, 'bow', 'wand');
      expectedWeapons.sort();
    }
    assert.deepEqual([...skill.weapons].sort(), expectedWeapons, source.id + ' weapon restrictions should follow PoB');

    if (discardedIds.has(source.id)) {
      assert.equal(gemDefinition(skillId)?.phaseStatus, 'deferred', source.id);
      assert.equal(gemDefinition(skillId)?.completionStatus, 'discarded', source.id);
      assert.equal(isGemAvailable(skillId), false, source.id);
      continue;
    }
    assert.equal(gemDefinition(skillId)?.phaseStatus, 'in-scope', source.id);
    assert.ok(isGemAvailable(skillId), source.id);

    const state = character(skillId);
    const config = getStats(state).minionSpec;
    const row = source.pob.levelRows[19];
    assert.equal(config.sourceId, source.id);
    assert.equal(config.level, 20);
    assert.equal(config.trigger, source.idleSimulation.trigger);
    const expectedSourceStats = {...source.pob.constantStats};
    for (const [stat, value] of Object.entries(row.statValues)) {
      expectedSourceStats[stat] = (expectedSourceStats[stat] || 0) + value;
    }
    // Effective quality includes the matching-socket-colour +10 bonus
    // (gemQuality projection), which is what minionConfigFor consumes.
    const gemQuality = state.gemQuality[skillId] ?? equippedGem(state).quality;
    for (const [stat, perQuality] of Object.entries(source.pob.qualityStats || {})) {
      expectedSourceStats[stat] = (expectedSourceStats[stat] || 0) + Math.trunc(perQuality * gemQuality);
    }
    assert.deepEqual(config.sourceStats, expectedSourceStats);
    const baseCooldown = row.cooldown ?? skill.effects.minion.cooldown;
    const recovery = (expectedSourceStats['base_cooldown_speed_+%'] || 0) / 100 + getStats(state).globalCooldownRecovery;
    assert.equal(config.cooldown, baseCooldown ? baseCooldown / (1 + recovery) : baseCooldown);
    assert.equal(config.soulCost, row.cost?.Soul ?? skill.effects.minion.soulCost);
    assert.equal(config.soulCooldown, row.soulPreventionDuration ?? skill.effects.minion.soulCooldown);
  }
});

test('六个带 minion 标签但不创建召唤物的主动宝石都有明确排除原因', () => {
  assert.deepEqual(Object.keys(MINION_GEM_EXCLUSIONS).sort(), [
    'BodyswapAltX', 'BoneOffering', 'Convocation', 'DarkPact', 'FleshOffering', 'SpiritOffering',
  ]);
  for (const [effect, exclusion] of Object.entries(MINION_GEM_EXCLUSIONS)) {
    assert.ok(exclusion.gemName.trim(), effect + ' should retain its PoB gem name');
    assert.ok(exclusion.reason.trim(), effect + ' should explain why it is outside the summon catalog');
    assert.ok(!MINION_GEM_DATA.some(gem => gem.grantedEffect === effect), effect + ' must stay outside the summon runtime catalog');
  }
});

test('55 种召唤宝石按阶段限制装备，当前开放项可保存读取', async context => {
  for (const source of MINION_GEM_DATA) {
    await context.test(source.id, () => {
      const skillId = runtimeSkillId(source.id);
      if (discardedIds.has(source.id)) {
        assert.equal(isGemAvailable(skillId), false, source.id);
        const state = createGame('scion', 12001);
        assert.throws(() => createGemInstance(state, skillId), /暂不开放/, source.id);
        return;
      }
      assert.ok(isGemAvailable(skillId), source.id);
      const state = character(skillId, 12001);
      const skill = SKILLS.find(value => value.id === skillId);
      equipSkillWeapon(state, skill);
      assert.equal(skillWeaponReason(skill, state.equipment), '');
      selectSkill(state, skillId);

      const restored = deserializeGame(serializeGame(state));
      assert.equal(equippedGem(restored).definitionId, skillId);
      assert.equal(restored.allies.mode, 'minion');
      assert.equal(restored.allies.sourceSkillId, skillId);
      assert.equal(getStats(restored).gemLayout.mainActive, true);
    });
  }
});

test('所有装备主动组自动释放，卸下召唤宝石后停止施放并清理召唤物', () => {
  const state = createGame('scion', 12002);
  state.level = 100;
  equipGemAttributes(state);
  ensureSocketCapacity(state, 2);

  const weapon = state.equipment.weapon;
  weapon.sockets.linkGroups = weapon.sockets.colors.map((_, index) => [index]);
  const primaryGem = equippedGem(state);
  assert.ok(primaryGem, 'the new character should have its initial active gem equipped');
  const summonGem = createGemInstance(state, 'summon', {level:20});
  const socketed = perform(state, 'gem-socket', {slot:'weapon', index:1, id:summonGem.id});
  assert.ok(socketed.ok, socketed.message);

  startIdleEncounter(state);
  advanceGame(state, 5);
  assert.ok(state.gemRuntime[primaryGem.id]?.castCount > 0, 'the initial active group should release automatically');
  assert.ok(state.gemRuntime[summonGem.id]?.castCount > 0, 'the second active group should release automatically');
  assert.ok(state.allies.units.length > 0, 'the equipped summon group should create skeletons');
  assert.ok(state.allies.units.every(unit => unit.family === 'summon-skeletons'));

  const summonCastCount = state.gemRuntime[summonGem.id].castCount;
  const primaryCastCount = state.gemRuntime[primaryGem.id].castCount;
  const unsocketed = perform(state, 'gem-unsocket', {slot:'weapon', index:1});
  assert.ok(unsocketed.ok, unsocketed.message);
  assert.equal(weapon.sockets.gemIds[1], null);

  advanceGame(state, .25);
  assert.equal(state.gemRuntime[summonGem.id].castCount, summonCastCount, 'the removed summon gem should no longer cast');
  assert.equal(state.allies.mode, 'off');
  assert.equal(state.allies.sourceSkillId, null);
  assert.deepEqual(state.allies.units, []);

  advanceGame(state, 1.5);
  assert.ok(state.gemRuntime[primaryGem.id].castCount > primaryCastCount,
    'the remaining equipped active group should continue releasing automatically');
});

test('PoB 等级行控制骷髅数量、上限、持续时间与角色等级', () => {
  for (const [gemLevel, expected] of [[1, {count:2, limit:5, actorLevel:10}], [20, {count:3, limit:7, actorLevel:70}]]) {
    const state = character('summon', 12003);
    socketSkill(state, 'summon', {level:gemLevel});
    const config = getStats(state).minionSpec;
    assert.equal(config.count, expected.count);
    assert.equal(config.limit, expected.limit);
    assert.equal(config.duration, 20);
    assert.equal(config.actorLevel, expected.actorLevel);
  }

  const state = character('summon', 12004);
  selectSkill(state, 'summon');
  startIdleEncounter(state);
  advanceGame(state, 5);
  assert.equal(state.allies.sourceSkillId, 'summon');
  assert.ok(state.allies.units.length > 0);
  assert.ok(state.allies.units.length <= getStats(state).minionSpec.limit);
  assert.ok(state.allies.units.every(unit => unit.actor === 'RaisedSkeleton'));
  assert.ok(state.allies.hits > 0, 'the army should attack automatically during idle combat');
  assert.equal(state.allies.lastAllyHit?.family, 'summon-skeletons');
});

test('瓦尔骷髅在灵魂蓄满前使用普通骷髅，蓄满后召唤瓦尔骷髅并遵守灵魂冷却', () => {
  const state = character('vaal-summon-skeletons', 12005);
  selectSkill(state, 'vaal-summon-skeletons');
  assert.equal(state.allies.soulCharges, 0, 'selecting a Vaal skill must not grant souls');
  startIdleEncounter(state);
  advanceGame(state, 5);

  const baseUnits = state.allies.units.filter(unit => unit.family === 'summon-skeletons');
  assert.ok(baseUnits.length > 0, 'the Vaal skill should use its ordinary skeleton summon while souls are unfilled');
  assert.ok(baseUnits.every(unit => unit.variant === 'base' && unit.actor === 'RaisedSkeleton'));
  assert.ok(state.allies.hits > 0, 'ordinary skeletons should attack during idle combat');
  assert.ok(!state.allies.units.some(unit => unit.variant === 'vaal'));
  assert.equal(state.allies.soulCharges, 0, 'an unkillable target should not produce souls');

  const deadline = state.elapsed + 30;
  while (!state.allies.units.some(unit => unit.family === 'summon-skeletons' && unit.variant === 'vaal') &&
      state.elapsed < deadline) {
    if (!state.enemy) advanceGame(state, .25);
    if (state.enemy) Object.assign(state.enemy, {hp:1, maxHp:1, damage:0, interval:10, rarity:'rare'});
    advanceGame(state, .25);
  }
  assert.ok(state.allies.units.some(unit => unit.family === 'summon-skeletons' && unit.variant === 'vaal'),
    'kills should build enough souls for the Vaal cast');

  const source = MINION_GEM_DATA.find(value => value.id === 'vaal-summon-skeletons');
  const row = source.pob.levelRows[19];
  const actorLevel = getStats(state).minionSpec.actorLevel;
  assert.equal(actorLevel, row.statValues.base_display_minion_actor_level);
  const expected = {
    RaisedSkeleton:source.pob.constantStats.number_of_leader_skeletons_to_summon,
    RaisedSkeletonMeleeVaal:row.statValues.number_of_melee_skeletons_to_summon,
    RaisedSkeletonArcherVaal:row.statValues.number_of_archer_skeletons_to_summon,
    RaisedSkeletonCaster:row.statValues.number_of_mage_skeletons_to_summon,
  };
  const vaalUnits = state.allies.units.filter(unit => unit.family === 'summon-skeletons' && unit.variant === 'vaal');
  const actual = Object.fromEntries(Object.entries(expected).map(([actor]) => [
    actor, vaalUnits.filter(unit => unit.actor === actor).length,
  ]));
  let vaalRoom = Math.max(0, getStats(state).minionSpec.limit -
    state.allies.units.filter(unit => unit.family === 'summon-skeletons' && unit.variant === 'base').length);
  const expectedWithinLimit = Object.fromEntries(Object.entries(expected).map(([actor, count]) => {
    const spawned = Math.min(count, vaalRoom);
    vaalRoom -= spawned;
    return [actor, spawned];
  }));
  assert.deepEqual(actual, expectedWithinLimit);
  assert.ok(state.allies.soulCharges < row.cost.Soul, 'the Vaal cast should spend its Soul cost');
  assert.equal(state.allies.soulReadyAt, vaalUnits[0].spawnedAt + row.soulPreventionDuration);
  for (const unit of vaalUnits) {
    const actor = source.pob.actors[unit.actor];
    assert.equal(unit.baseLife, actor.life);
    assert.ok(unit.damageScale > 0);
    if (actorLevel < state.level) {
      assert.ok(unit.damageScale < actor.damage / 2.45,
        'PoB monster damage scaling should reduce actors below their configured actor level');
    }
    assert.equal(unit.interval, actor.attackTime);
  }
  assert.ok(state.allies.hits > 0);
  assert.ok(state.allies.lastAllyHit?.actor);
});

test('瓦尔生成型召唤技能在灵魂不足时回退到基础召唤', () => {
  const state = character('vaal-animate-weapon', 12025);
  selectSkill(state, 'vaal-animate-weapon');
  assert.equal(state.allies.soulCharges, 0, 'selecting a Vaal skill must not grant souls');
  startIdleEncounter(state);
  advanceGame(state, 5);

  const baseUnits = state.allies.units.filter(unit => unit.family === 'animate-weapon');
  assert.ok(baseUnits.length > 0, 'the Vaal skill should use its ordinary summon while souls are unfilled');
  assert.ok(baseUnits.every(unit => unit.variant === 'base'));
  assert.ok(state.allies.hits > 0, 'ordinary summoned weapons should attack during idle combat');
  assert.equal(state.allies.soulCharges, 0, 'an unkillable target should not produce souls');
});

test('尸体代理、稀有击杀触发和苦痛之捷层数会在挂机中驱动对应召唤物', () => {
  const zombie = character('summon-zombie', 12006);
  selectSkill(zombie, 'summon-zombie');
  startIdleEncounter(zombie);
  advanceGame(zombie, 4);
  assert.ok(zombie.allies.units.length > 0);
  assert.ok(zombie.allies.units.every(unit => unit.actor === 'RaisedZombie'));
  assert.equal(zombie.allies.corpses, 0);
  assert.ok(zombie.allies.corpseProfile);

  const spectre = character('raise-spectre', 12007);
  selectSkill(spectre, 'raise-spectre');
  startIdleEncounter(spectre);
  advanceGame(spectre, 3);
  assert.ok(spectre.allies.units.length > 0);
  const spectreProfile=SPECTRE_CATALOG.find(entry=>entry.id===spectre.allies.selectedSpectreId);
  assert.ok(spectreProfile);
  assert.ok(spectre.allies.units.every(unit => unit.actor===spectreProfile.id));
  assert.equal(spectre.allies.sourceSkillId, 'raise-spectre');

  const domination = character('dominating-blow', 12008);
  selectSkill(domination, 'dominating-blow');
  startIdleEncounter(domination);
  advanceAgainstKillableTargets(domination, 8);
  assert.ok(domination.allies.units.length > 0, 'a debuffed rare kill should summon a Sentinel of Dominance');
  assert.ok(domination.allies.units.every(unit => unit.actor === 'AxisEliteSoldierDominatingBlow'));
  assert.equal(domination.allies.sourceSkillId, 'dominating-blow');

  const agony = character('herald-of-agony', 12009);
  selectSkill(agony, 'herald-of-agony');
  startIdleEncounter(agony);
  // Virulence decays between poison procs, so sample the peak over the
  // window instead of asserting on the endpoint value.
  let peakVirulence = 0, sawCrawler = false;
  for (let tick = 0; tick < 80; tick++) {
    advanceGame(agony, .25);
    peakVirulence = Math.max(peakVirulence, agony.allies.virulence);
    sawCrawler ||= agony.allies.units.some(unit => unit.actor === 'HeraldOfAgonySpiderPlated');
  }
  assert.ok(peakVirulence > 0, 'automatic poison attempts should build virulence');
  assert.ok(sawCrawler, 'virulence should summon the crawler');
});

test('保留机兽维持冰缓与感电角色并自动应用对应状态', () => {
  const skitterbots = character('summon-skitterbots', 12010);
  selectSkill(skitterbots, 'summon-skitterbots');
  startIdleEncounter(skitterbots);
  advanceGame(skitterbots, 4);
  assert.equal(getStats(skitterbots).minionReservationActive, true);
  assert.deepEqual(skitterbots.allies.units.map(unit => unit.actor).sort(), ['SkitterbotCold', 'SkitterbotLightning']);
  assert.ok(skitterbots.allies.units.every(unit => unit.attackMode === 'none' && unit.conditions.invulnerable));
  assert.equal(skitterbots.allies.hits, 0, 'utility bots do not use the generic minion attack loop');
  assert.ok(skitterbots.enemy.chillTime > 0, 'the chilling bot should apply chill while the game runs');
  assert.ok(skitterbots.enemy.shockTime > 0, 'the shocking bot should apply shock while the game runs');
});

test('圣物在自动攻击命中后触发，受控期间等待攻击触发', () => {
  const relic = character('summon-holy-relic', 12011);
  selectSkill(relic, 'summon-holy-relic');
  startIdleEncounter(relic);
  advanceGame(relic, 8);
  assert.ok(relic.allies.units.some(unit => unit.actor === 'HolyLivingRelic'));
  assert.ok(relic.allies.units.every(unit => unit.conditions.attackHitTrigger));
  assert.ok(relic.allies.hits > 0, 'the relic should attack after automatic player hits');
  assert.equal(relic.allies.lastAllyHit?.actor, 'HolyLivingRelic');
  const before = relic.allies.hits;
  relic.stunTimer = 6;
  advanceGame(relic, 4);
  assert.equal(relic.allies.hits, before, 'the relic should wait for a new player attack hit');
});

for (const {skillId, family, vaalActor} of [
  {skillId:'vaal-domination',family:'dominating-blow',vaalActor:'AxisEliteSoldierDominatingBlowVaal'},
  {skillId:'vaal-absolution',family:'absolution',vaalActor:'AbsolutionTemplarJudgeVaal'},
]) {
  test(`${skillId} 在蓄魂期间自动使用基础技能并在充能后升级哨兵`, () => {
    const state = character(skillId, 12012);
    selectSkill(state, skillId);
    // Sentinel-from-corpse needs Desecrate socketed (2026-12-31).
    const desecrate = socketSkill(state, 'pob-desecrate', {index: 1});
    gemRuntimeFor(state, desecrate.id).cooldownRemaining = 10000;
    assert.equal(state.allies.soulCharges, 0);
    startIdleEncounter(state);

    advanceAgainstKillableTargets(state, 2);
    assert.ok(state.actionCount > 0, 'the base skill should attack automatically while souls are insufficient');
    assert.ok(state.allies.soulCharges > 0, 'debuffed kills should earn Vaal souls');
    assert.ok(state.allies.units.some(unit => unit.family === family && unit.variant === 'base'),
      'the base skill should summon its sentinel from a debuffed kill');

    advanceAgainstKillableTargets(state, 13);
    assert.ok(state.allies.units.some(unit => unit.family === family && unit.variant === 'vaal'),
      'the Vaal skill should upgrade a base sentinel once its soul cost is ready');
    assert.ok(state.allies.units.some(unit => unit.actor === vaalActor));
    assert.equal(state.allies.sourceSkillId, skillId);
  });
}

test('瓦尔支配用灵魂升级现有统御哨兵并保留其所属技能家族', () => {
  const state = character('dominating-blow', 12012);
  selectSkill(state, 'dominating-blow');
  const desecrate = socketSkill(state, 'pob-desecrate', {index: 1});
  gemRuntimeFor(state, desecrate.id).cooldownRemaining = 10000;
  startIdleEncounter(state);
  advanceAgainstKillableTargets(state, 2);
  assert.ok(state.allies.units.some(unit => unit.variant === 'base'));

  const vaal = GEM_LEVEL_DATA['vaal-domination'].minionGemId;
  const vaalSource = MINION_GEM_DATA.find(gem => gem.id === vaal);
  const soulCost = vaalSource.pob.levelRows[19].cost.Soul;
  selectSkill(state, 'vaal-domination');
  gainVaalSouls(state,equippedGem(state).id,soulCost);
  advanceAgainstKillableTargets(state, 3);
  assert.ok(state.allies.units.some(unit => unit.variant === 'vaal'));
  assert.ok(state.allies.units.every(unit => unit.family === 'dominating-blow'));
  assert.ok(state.allies.units.some(unit => unit.actor === 'AxisEliteSoldierDominatingBlowVaal'));
  // Souls were spent on the upgrade; kills during the window re-earn some.
  assert.ok(state.allies.soulCharges < soulCost, 'vaal upgrade should spend its soul cost');
  assert.equal(state.allies.sourceSkillId, 'vaal-domination');
});

test('召唤军团的存档恢复、离线推进和在线挂机保持相同战斗状态', () => {
  const source = character('summon', 12013);
  selectSkill(source, 'summon');
  startIdleEncounter(source, 999_999_999);
  advanceGame(source, 5);

  const restored = deserializeGame(serializeGame(source));
  assert.deepEqual(restored.allies, JSON.parse(JSON.stringify(source.allies)));
  assert.equal(equippedGem(restored).definitionId, equippedGem(source).definitionId);
  assert.equal(getStats(restored).gemLayout.mainActive, true);

  const offline = deserializeGame(serializeGame(source));
  const online = deserializeGame(serializeGame(source));
  const report = claimOffline(offline, 40);
  advanceGame(online, 40);
  assert.equal(report.seconds, 40);
  assert.deepEqual(offline.allies, online.allies);
  assert.equal(offline.enemy?.hp, online.enemy?.hp);
  assert.equal(offline.actionCount, online.actionCount);
  assert.equal(offline.elapsed, online.elapsed);
});
