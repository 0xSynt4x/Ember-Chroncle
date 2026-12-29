import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {minionConfigFor} from '../src/combat/allies.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {gainVaalSouls, vaalSkillProfile, gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const STEP = .25;
const runtimeSkillId = sourceId => sourceId === 'summon-skeletons' ? 'summon' : sourceId;

function character(skillId, seed) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  equipWeaponFor(state, skillId);
  socketMainSkill(state, skillId);
  if (skillId === 'herald-of-agony') prepareAgonyConditions(state);
  return state;
}

function socketMainSkill(state, skillId) {
  const item=state.equipment.weapon;
  item.sockets=socketLayoutWithMainLink(['白','白']);
  const instance=createGemInstance(state,skillId,{level:20});
  const result=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,result.message);
  if(SKILLS.find(skill=>skill.id===skillId)?.effects?.minion){
    state.allies.mode='minion';
    state.allies.sourceSkillId=skillId;
    state.allies.targetAt=state.enemy?.startedAt??null;
    state.allies.ready=state.elapsed;
    state.allies.castReadyAt=state.elapsed;
  }
  return instance;
}

function prepareAgonyConditions(state) {
  prepareSupportSockets(state, 1);
  const instance=createGemInstance(state,'poison-support',{level:20});
  const result = perform(state, 'gem-socket', {slot:state.socketSlot,index:1,id:instance.id});
  assert.ok(result.ok, result.message);
}

function equipWeaponFor(state, skillId) {
  const skill = SKILLS.find(candidate => candidate.id === skillId);
  assert.ok(skill, 'missing main skill ' + skillId);
  const itemMinion = skill.effects?.minion;
  const requiresMeleeItem = ['animate-weapon', 'animate-guardian'].includes(itemMinion?.family) &&
    itemMinion.variant !== 'ranged-arms';
  const meleeWeapon = skill.weapons.find(type => !['bow', 'wand'].includes(type));
  const preferredWeapon = skillId === 'herald-of-agony' ? 'claw' : requiresMeleeItem ? meleeWeapon : skill.weapons[0];
  const weaponIsValid = skillId === 'herald-of-agony'
    ? state.equipment.weapon?.weaponType === preferredWeapon
    : requiresMeleeItem ? state.equipment.weapon?.weaponType === preferredWeapon :
      skill.weapons.includes(state.equipment.weapon?.weaponType);
  if (weaponIsValid) return;
  const weapon = generateItem(state, 1, 'normal', 'weapon', preferredWeapon);
  state.inventory.push(weapon);
  const result = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
  assert.ok(result.ok, result.message);
}

function selectSkill(state, skillId) {
  equipWeaponFor(state, skillId);
  socketMainSkill(state, skillId);
  assert.equal(state.skillId, skillId);
  assert.equal(getStats(state).gemLayout.mainActive, true, skillId + ' should be active');
}

function startEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  state.enemy.hp = 900_000_000;
  state.enemy.maxHp = 900_000_000;
  state.enemy.damage = 0;
  state.enemy.interval = 10;
}

function advanceUntil(state, predicate, label, seconds = 45) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), label + ' should occur through automatic combat');
}

function checkArmy(state, source) {
  const sourceId = runtimeSkillId(source.id);
  const units = state.allies.units.filter(unit => unit.family === source.sourceFamily);
  assert.ok(units.length > 0, source.id + ' should generate a unit in its PoB family');
  assert.equal(state.allies.sourceSkillId, sourceId);
  assert.ok(units.every(unit => unit.actor && unit.variant), source.id + ' units should identify PoB actor and variant');
  const actorIds = new Set(Object.keys(source.pob.actors || {}));
  const spectreIds=new Set(SPECTRE_CATALOG.map(actor=>actor.id));
  assert.ok(units.every(unit => actorIds.has(unit.actor) || spectreIds.has(unit.actor)),
    source.id + ' runtime actors should match a PoB minion or spectre actor');
  const vaalSpawnUsesBaseFallback = source.operation === 'spawn' &&
    source.id.startsWith('vaal-') && source.idleSimulation.trigger === 'vaal-cast';
  // Upgrade skills (e.g. Vaal Absolution, limit 1) ascend only some existing
  // units; the rest legitimately remain base variant.
  const expectedUnitVariants = source.id === 'summon-skitterbots'
    ? new Set(['chill', 'shock'])
    : source.operation === 'upgrade'
      ? new Set(['base', source.variant])
      : new Set([vaalSpawnUsesBaseFallback ? 'base' : source.variant]);
  if (source.operation === 'upgrade')
    assert.ok(units.some(unit => unit.variant === source.variant),
      source.id + ' should have at least one upgraded unit');
  assert.ok(units.every(unit => expectedUnitVariants.has(unit.variant)),
    source.id + ' runtime variants should match its PoB gem variant');
  return units;
}

function checkRuntimeFamily(state, source) {
  const familyRows = MINION_GEM_DATA.filter(candidate => candidate.sourceFamily === source.sourceFamily);
  const actorIds = new Set(familyRows.flatMap(row => Object.keys(row.pob.actors || {})));
  const variants = new Set(familyRows.map(row => row.variant));
  if (source.sourceFamily === 'summon-skitterbots') {
    variants.add('chill');
    variants.add('shock');
  }
  const spectreIds = new Set(SPECTRE_CATALOG.map(actor => actor.id));
  const units = state.allies.units.filter(unit => unit.family === source.sourceFamily);
  assert.ok(units.length > 0, source.id + ' should keep or restore a unit from its active family');
  assert.ok(units.every(unit => actorIds.has(unit.actor) || spectreIds.has(unit.actor)),
    source.id + ' should resume with a PoB actor from its current family');
  assert.ok(units.every(unit => variants.has(unit.variant)),
    source.id + ' should resume with a valid family variant');
  return units;
}

function checkActionState(units, sourceId, elapsed) {
  assert.ok(units.length, sourceId + ' should retain an actionable actor');
  for (const unit of units) {
    assert.ok(['idle', 'move', 'attack'].includes(unit.action), sourceId + ' should restore a valid actor action');
    assert.ok(Number.isFinite(unit.actionProgress) && unit.actionProgress >= 0 && unit.actionProgress <= 1,
      sourceId + ' should restore valid action progress');
    assert.ok(Number.isFinite(unit.timer) && unit.timer >= 0 &&
      Number.isFinite(unit.interval) && unit.interval > 0, sourceId + ' should restore action timing');
    if (unit.queuedAction !== null) {
      assert.ok(unit.actionRules?.some(action => action.id === unit.queuedAction) ||
        unit.special?.lowLifeActions?.some(action => action.id === unit.queuedAction),
      sourceId + ' should restore a queued action supported by the actor');
    }
    for (const [actionId, readyAt] of Object.entries(unit.actionReadyAt || {})) {
      assert.ok(unit.actionRules?.some(action => action.id === actionId) ||
        unit.special?.lowLifeActions?.some(action => action.id === actionId),
      sourceId + ' should restore cooldowns for supported actions');
      assert.ok(Number.isFinite(readyAt) && readyAt >= 0 && readyAt <= elapsed + 3600,
        sourceId + ' should restore a valid action cooldown');
    }
  }
}

test('48 个可用 PoB 召唤技能通过正常选择和自动战斗入口生成或升级对应召唤物，6 个位移召唤物已抛弃、神圣打击已删除', async context => {
  assert.equal(MINION_GEM_DATA.length, 55);
  for (const [index, source] of MINION_GEM_DATA.entries()) {
    await context.test(source.id, () => {
      const skillId = runtimeSkillId(source.id);
      if (['blink-arrow', 'mirror-arrow'].includes(source.sourceFamily)) {
        assert.equal(isGemAvailable(skillId), false, source.id + ' is a discarded movement gem');
        return;
      }
      if (source.id === 'holy-strike') {
        // Deleted by user decision 2026-12-26; catalog row stays for source completeness.
        assert.equal(isGemAvailable(skillId), false, source.id + ' is deleted');
        return;
      }
      assert.ok(isGemAvailable(skillId), source.id + ' must be available in the current phase');
      const state = character(skillId, 73000 + index);

      if (source.operation === 'upgrade') {
        const baseSource = MINION_GEM_DATA.find(candidate =>
          candidate.sourceFamily === source.sourceFamily && candidate.operation !== 'upgrade' &&
          candidate.id !== source.id && candidate.id !== 'vaal-' + source.sourceFamily);
        assert.ok(baseSource, source.id + ' should have a source family base skill');
        const baseSkillId = runtimeSkillId(baseSource.id);
        selectSkill(state, baseSkillId);
        startEncounter(state);
        if (baseSource.id === 'dominating-blow' || baseSource.id === 'absolution') {
          const deadline = state.elapsed + 30;
          while (!state.allies.units.some(unit => unit.family === source.sourceFamily) && state.elapsed < deadline) {
            if (!state.enemy) advanceGame(state, STEP);
            if (state.enemy) Object.assign(state.enemy, {hp:1, maxHp:1, damage:0, interval:10, rarity:'rare'});
            advanceGame(state, STEP);
          }
        } else {
          advanceUntil(state, current => current.allies.units.some(unit => unit.family === source.sourceFamily),
            baseSource.id + ' base summon', 15);
        }
        assert.ok(state.allies.units.some(unit => unit.family === source.sourceFamily),
          source.id + ' requires an existing base-family unit');
        selectSkill(state, skillId);
        const vaalInstanceId=state.equipment.weapon.sockets.gemIds[0];
        const vaalProfile=vaalSkillProfile(state,vaalInstanceId);
        if(vaalProfile){
          gemRuntimeFor(state,vaalInstanceId);
          gainVaalSouls(state,vaalInstanceId,vaalProfile.soulCost);
        }
        const upgradeDeadline=state.elapsed+20;
        while(!state.allies.units.some(unit=>
          unit.family===source.sourceFamily&&unit.variant===source.variant)&&state.elapsed<upgradeDeadline){
          if(!state.enemy)advanceGame(state,STEP);
          if(state.enemy)Object.assign(state.enemy,{hp:1,maxHp:1,damage:0,interval:10,rarity:'rare'});
          advanceGame(state,STEP);
        }
        assert.ok(state.allies.units.some(unit=>
          unit.family===source.sourceFamily&&unit.variant===source.variant),
        source.id+' should automatically upgrade an existing family unit');
      } else {
        selectSkill(state, skillId);
        startEncounter(state);
        if (source.id === 'dominating-blow' || source.id === 'dominating-blow-inspiring' ||
          source.id === 'absolution' || source.id === 'absolution-inspiring' || source.id === 'herald-of-purity') {
          const deadline = state.elapsed + 40;
          while (!state.allies.units.some(unit => unit.family === source.sourceFamily) && state.elapsed < deadline) {
            if (!state.enemy) advanceGame(state, STEP);
            if (state.enemy) Object.assign(state.enemy, {hp:1, maxHp:1, damage:0, interval:10, rarity:'rare'});
            advanceGame(state, STEP);
          }
          assert.ok(state.allies.units.some(unit => unit.family === source.sourceFamily),
            source.id + ' should spawn after its automatic eligible kill trigger');
        } else {
          advanceUntil(state, current => current.allies.units.some(unit => unit.family === source.sourceFamily),
            source.id + ' should summon or reserve its actor automatically', 30);
        }
      }

      const units = checkArmy(state, source);
      const config = minionConfigFor(state);
      assert.ok(config, source.id + ' should resolve the same PoB-backed runtime config');
      assert.equal(config.sourceId, source.id);
      assert.equal(config.family, source.sourceFamily);
      assert.equal(config.variant, source.variant);
      const row = source.pob.levelRows[config.level - 1];
      assert.ok(row, source.id + ' should resolve its PoB level row');
      const pobStats = {...source.pob.constantStats, ...row.statValues};
      for (const stat of Object.keys(pobStats)) {
        assert.ok(stat in config.sourceStats, source.id + ' should resolve PoB row stat ' + stat);
      }
      assert.ok(units.length > 0);
      if (source.id === 'summon-skitterbots') {
        advanceGame(state, 4);
        assert.ok(state.enemy.chillTime > 0 && state.enemy.chill > 0);
        assert.ok(state.enemy.shockTime > 0 && state.enemy.shock > 0);
      } else if (source.id === 'herald-of-agony') {
        assert.ok(state.allies.virulence > 0, 'automatic poison attacks should trigger the crawler summon');
        assert.ok(units.some(unit => unit.actor === 'HeraldOfAgonySpiderPlated'));
      } else {
        advanceUntil(state, current => current.allies.hits > 0,
          source.id + ' should perform an automatic action', 25);
      }

      const restored = deserializeGame(serializeGame(state));
      assert.equal(restored.skillId, skillId);
      const savedFamilyUnits = state.allies.units.filter(unit => unit.family === source.sourceFamily);
      const loadedFamilyUnits = restored.allies.units.filter(unit => unit.family === source.sourceFamily);
      const restoredUnits = savedFamilyUnits.length || loadedFamilyUnits.length
        ? checkRuntimeFamily(restored, source)
        : [];
      assert.equal(restored.allies.mode, 'minion');
      assert.equal(restored.allies.sourceSkillId, runtimeSkillId(source.id));
      assert.equal(restored.allies.hits, state.allies.hits);
      assert.equal(restored.allies.damage, state.allies.damage);
      assert.equal(restored.allies.targetAt, restored.enemy?.startedAt ?? null,
        source.id + ' should rebuild its target timestamp from the current encounter');
      if (restoredUnits.length) checkActionState(restoredUnits, source.id, restored.elapsed);
      const savedById = new Map(savedFamilyUnits.map(unit => [unit.id, unit]));
      for (const loaded of restoredUnits) {
        const saved = savedById.get(loaded.id);
        if (!saved) continue;
        assert.equal(loaded.actor, saved.actor, source.id + ' should preserve the saved unit actor when retained');
        if (saved.queuedAction !== null) {
          assert.equal(loaded.queuedAction, saved.queuedAction,
            source.id + ' should preserve an already queued action when its unit is retained');
        }
        for (const [actionId, readyAt] of Object.entries(saved.actionReadyAt || {})) {
          if (readyAt <= state.elapsed) continue;
          assert.ok((loaded.actionReadyAt?.[actionId] ?? -Infinity) >= restored.elapsed,
            source.id + ' should not make a saved action cooldown ready early');
        }
      }
      const loadedAt = restored.elapsed;
      const online = deserializeGame(serializeGame(state));
      for (let step = 0; step < 8; step++) advanceGame(online, STEP);
      advanceGame(restored, 2);
      assert.deepEqual(restored.allies, online.allies, source.id + ' army and all action timers');
      assert.deepEqual(restored.gemRuntime, online.gemRuntime, source.id + ' cooldowns and soul prevention');
      assert.deepEqual(restored.enemy, online.enemy, source.id + ' enemy damage and ailments');
      for (const key of ['seed', 'mana', 'playerHp', 'actionCount', 'kills', 'xp']) {
        assert.equal(restored[key], online[key], source.id + ' ' + key);
      }
      assert.ok(restored.elapsed > loadedAt, source.id + ' should continue simulating after reload');
      assert.equal(restored.running, true);
      assert.equal(restored.allies.mode, 'minion');
      assert.equal(restored.allies.sourceSkillId, runtimeSkillId(source.id));
    });
  }
});
