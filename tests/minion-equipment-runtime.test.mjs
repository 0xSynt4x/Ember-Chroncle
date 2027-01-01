import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {woundAlly} from '../src/combat/allies.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobModsForItem} from '../src/items/pob-mods.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {socketGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const STEP = .25;
const LARGE_ENEMY_HP = 900_000_000;

function itemFor(state, english) {
  const base = ITEM_BASES.find(candidate => candidate.english === english);
  assert.ok(base, 'missing item base ' + english);
  return applyBase(
    generateItem(state, 100, 'normal', base.slot, base.weaponType),
    base,
    () => 0,
  );
}

function addMod(item, side, scope, stat) {
  const definition = pobModsForItem(item, side).findLast(candidate =>
    candidate.effects.some(effect => effect.scope === scope && effect.stats?.includes(stat)));
  assert.ok(definition, 'missing ' + scope + ' ' + stat + ' modifier for ' + item.baseName);
  const modifier = makePobMod(item, definition.id, () => .999999);
  assert.ok(modifier, 'could not build ' + definition.id);
  item[side].push(modifier);
  item.rarity = 'rare';
}

function selectSkill(state, skillId) {
  const weapon=state.equipment.weapon;
  weapon.sockets=createSocketLayout(['白','白'],[[0,1]]);
  const instance=createGemInstance(state,skillId,{level:20});
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(socketed.ok,skillId+': '+socketed.message);
  const result = perform(state, 'skill', {skillId});
  assert.ok(result.ok, skillId + ': ' + result.message);
  assert.equal(state.skillId, skillId);
  assert.equal(getStats(state).gemLayout.mainActive, true);
}

function weaponCharacter(seed, skillId = 'animate-weapon', weaponBase = 'Smallsword') {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.weapon = itemFor(state, weaponBase);
  selectSkill(state, skillId);
  return state;
}

function guardianCharacter(seed, {enhanced = false, maximumFireResistance = false, armorOnly = false} = {}) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.weapon = itemFor(state, armorOnly ? 'Crude Bow' : 'Copper Sword');
  const helmet = itemFor(state, 'Iron Hat');
  const body = itemFor(state, 'Simple Robe');
  const gloves = itemFor(state, 'Rawhide Gloves');
  const boots = itemFor(state, 'Rawhide Boots');
  const shield = itemFor(state, 'Splintered Tower Shield');

  Object.assign(state.equipment, {helmet, body, gloves, boots, offhand:armorOnly ? null : shield});
  if (enhanced) {
    addMod(helmet, 'prefixes', 'local', 'armor');
    addMod(helmet, 'suffixes', 'global', 'fireResistance');
    addMod(body, 'prefixes', 'global', 'maxHp');
    addMod(body, 'prefixes', 'local', 'energyShield');
  }
  if (maximumFireResistance) {
    shield.corrupted = true;
    shield.corruptionMods = [{id:'V2MaximumResistanceCorrupted', values:[1]}];
  }

  selectSkill(state, 'animate-guardian');
  return state;
}

function startEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, STEP);
  assert.ok(state.enemy, 'normal combat should create an enemy');
  Object.assign(state.enemy, {
    hp:LARGE_ENEMY_HP, maxHp:LARGE_ENEMY_HP, damage:0, interval:10,
  });
}

function advanceUntil(state, predicate, label, seconds = 30) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), label + ' should happen during automatic combat');
}

function nextUnitHit(state, unitId) {
  const unit = state.allies.units.find(candidate => candidate.id === unitId);
  assert.ok(unit, 'the tracked animated weapon should remain alive');
  const previousAt = unit.lastHitAt;
  advanceUntil(state, current => {
    const tracked = current.allies.units.find(candidate => candidate.id === unitId);
    return tracked?.lastHitAt !== previousAt && current.allies.lastAllyHit?.id === unitId &&
      current.allies.lastAllyHit.event === 'hit';
  }, 'the tracked animated weapon should hit again');
  return state.allies.lastAllyHit;
}

function spawn(state, family) {
  startEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.family === family), family + ' summon');
  return state.allies.units.find(unit => unit.family === family);
}

function runWeapon(state, seconds = 10) {
  const unit = spawn(state, 'animate-weapon');
  advanceGame(state, seconds);
  return {unit, hits:state.allies.hits, damage:state.allies.damage};
}

function woundResult(source, changeUnit = () => {}) {
  const state = structuredClone(source);
  // Exercise physical armour and fire resistance against an actual mixed
  // hit. A randomly spawned physical-only monster cannot test fire defence.
  state.enemy.monsterMods = ['flameweaver'];
  const unit = state.allies.units.find(candidate => candidate.family === 'animate-guardian');
  assert.ok(unit, 'the saved guardian should exist');
  changeUnit(unit);
  const beforeHp = unit.hp;
  const beforeEnergyShield = unit.energyShield || 0;
  woundAlly(state, getStats(state), 100, unit);
  return {
    hpLost:beforeHp - unit.hp,
    energyShieldLost:beforeEnergyShield - (unit.energyShield || 0),
    totalPoolLost:beforeHp + beforeEnergyShield - unit.hp - (unit.energyShield || 0),
  };
}

test('幻化武器本地元素、攻速、暴击与命中词缀会影响自动战斗', () => {
  const baseline = weaponCharacter(81201);
  const elemental = weaponCharacter(81201);
  const faster = weaponCharacter(81201);
  const critical = weaponCharacter(81201);
  const accurate = weaponCharacter(81201);

  addMod(elemental.equipment.weapon, 'prefixes', 'local', 'attackFireMin');
  addMod(faster.equipment.weapon, 'suffixes', 'local', 'localAttackSpeed');
  addMod(critical.equipment.weapon, 'suffixes', 'local', 'localCritChancePct');
  addMod(accurate.equipment.weapon, 'suffixes', 'local', 'accuracy');

  const baselineRun = runWeapon(baseline);
  const elementalRun = runWeapon(elemental);
  const fasterRun = runWeapon(faster);
  const criticalRun = runWeapon(critical);
  const accurateRun = runWeapon(accurate);

  assert.ok(Math.abs(baselineRun.unit.equipmentSnapshot.critMulti -
    (1.3 + (baselineRun.unit.equipmentSnapshot.global.critMulti || 0))) < 1e-9,
  'weapon snapshot should use the PoB minion base critical multiplier of 1.3');
  assert.ok(elementalRun.unit.equipmentSnapshot.damageParts.fire > 0);
  assert.ok(elementalRun.damage > baselineRun.damage,
    'local elemental damage should increase damage dealt to the enemy');

  assert.ok(fasterRun.unit.equipmentSnapshot.interval < baselineRun.unit.equipmentSnapshot.interval);
  assert.ok(fasterRun.hits > baselineRun.hits,
    'local attack speed should produce more automatic hits in the same interval');

  assert.ok(criticalRun.unit.equipmentSnapshot.critChance > baselineRun.unit.equipmentSnapshot.critChance);
  assert.ok(criticalRun.damage > baselineRun.damage,
    'local critical chance should increase expected damage dealt');

  assert.ok(accurateRun.unit.equipmentSnapshot.accuracy > baselineRun.unit.equipmentSnapshot.accuracy);
  assert.ok(accurateRun.damage > baselineRun.damage,
    'local accuracy should increase automatic damage (' + accurateRun.damage + ' vs ' + baselineRun.damage + ')');
});

test('幻化武器换装后存活单位仍用召唤时的武器快照造成伤害', () => {
  const state = weaponCharacter(81202);
  const replacement = itemFor(state, 'Rusted Sword');
  replacement.sockets=createSocketLayout(['白','白'],[[0,1]]);
  state.inventory.push(replacement);
  const replacementSource=createGemInstance(state,'animate-weapon',{level:20});
  const replacementSocket=socketGemInstance(state,{
    itemId:replacement.id,socketIndex:0,instanceId:replacementSource.id,
  });
  assert.ok(replacementSocket.ok,replacementSocket.message);
  const originalUnit = spawn(state, 'animate-weapon');
  const savedSnapshot = structuredClone(originalUnit.equipmentSnapshot);

  const beforeSwap = structuredClone(state);
  const afterSwap = structuredClone(state);
  const changed = perform(afterSwap, 'equip', {id:replacement.id, slot:'weapon'});
  assert.ok(changed.ok, changed.message);
  const retainedUnit = afterSwap.allies.units.find(unit => unit.id === originalUnit.id);
  assert.deepEqual(retainedUnit.equipmentSnapshot, savedSnapshot);
  assert.equal(retainedUnit.damageScale, originalUnit.damageScale);

  const beforeEvent = nextUnitHit(beforeSwap, originalUnit.id);
  const afterEvent = nextUnitHit(afterSwap, originalUnit.id);
  assert.equal(afterEvent.damage, beforeEvent.damage,
    'changing the player weapon should not change an existing animated weapon hit');
});

test('远程幻化武器继承弓快照并在读档后继续射击', () => {
  const state = weaponCharacter(81220, 'animate-weapon-ranged-arms', 'Crude Bow');
  const unit = spawn(state, 'animate-weapon');
  assert.equal(unit.attackMode, 'ranged');
  assert.equal(unit.equipmentSnapshot.items[0].weaponType, 'bow');
  assert.equal(unit.equipmentSnapshot.items[0].id, state.equipment.weapon.id);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.units[0].equipmentSnapshot, unit.equipmentSnapshot);
  assert.ok(nextUnitHit(restored, unit.id).damage > 0);
});

test('只穿防具的守卫可通过正常选技自动召唤并使用PoB徒手攻击', () => {
  const state = guardianCharacter(81215, {armorOnly:true});
  const unit = spawn(state, 'animate-guardian');
  assert.equal(unit.equipmentSnapshot.damage, 4);
  assert.equal(unit.damageScale > 0, true);
  advanceGame(state, 4);
  assert.ok(state.allies.damage > 0);
  assert.ok(state.allies.hits > 0);
  assert.ok(state.allies.units.some(candidate => candidate.id === unit.id));
  assert.doesNotThrow(() => deserializeGame(serializeGame(state)));
});

test('幻化守卫继承防具防御属性并在受击及存档后保留', () => {
  const plain = guardianCharacter(81203);
  const equipped = guardianCharacter(81203, {enhanced:true, maximumFireResistance:true});
  const plainUnit = spawn(plain, 'animate-guardian');
  const unit = spawn(equipped, 'animate-guardian');
  const snapshot = unit.equipmentSnapshot;

  assert.ok(snapshot.items.some(item => item.slot === 'body'));
  assert.ok(snapshot.life > 0);
  assert.ok(snapshot.armor > 0);
  assert.ok(snapshot.energyShield > 0);
  assert.ok(snapshot.resistances.fire > 0);
  assert.ok(snapshot.resistances.fire > .35, 'fire resistance should exceed the guardian base resistance');
  assert.ok(snapshot.maximumResistances.fire > 0);
  assert.ok(snapshot.block > 0);
  assert.ok(unit.maxHp > plainUnit.maxHp);
  assert.ok(unit.armor > plainUnit.armor);
  assert.ok(unit.energyShield > 0);
  assert.ok(unit.resistances.fire > plainUnit.resistances.fire);
  assert.ok(unit.armor >= snapshot.armor);
  assert.ok(unit.energyShield >= snapshot.energyShield);
  assert.equal(unit.resistances.fire, .4 + snapshot.resistances.fire);

  const withoutArmor = woundResult(equipped, target => {target.armor = 0;});
  const withArmor = woundResult(equipped);
  assert.ok(withArmor.totalPoolLost < withoutArmor.totalPoolLost, 'guardian armor should mitigate physical damage');

  const withoutResistance = woundResult(equipped, target => {target.resistances.fire = 0;});
  assert.ok(withArmor.totalPoolLost < withoutResistance.totalPoolLost,
    'guardian fire resistance should mitigate elemental damage');

  const withoutMaximumResistance = woundResult(equipped, target => {
    target.equipmentSnapshot.maximumResistances.fire = 0;
  });
  assert.ok(withArmor.totalPoolLost < withoutMaximumResistance.totalPoolLost,
    'maximum fire resistance should raise the resistance cap used by woundAlly');

  const withoutBlock = woundResult(equipped, target => {target.equipmentSnapshot.block = 0;});
  assert.ok(withArmor.totalPoolLost < withoutBlock.totalPoolLost,
    'guardian block should reduce average damage received');

  const withoutEnergyShield = woundResult(equipped, target => {target.energyShield = 0;});
  assert.ok(withArmor.hpLost < withoutEnergyShield.hpLost,
    'guardian energy shield should absorb damage before life');

  const loaded = deserializeGame(serializeGame(equipped));
  const loadedUnit = loaded.allies.units.find(candidate => candidate.id === unit.id);
  assert.deepEqual(loadedUnit.equipmentSnapshot, snapshot);
  assert.equal(loadedUnit.maxHp, unit.maxHp);
  assert.equal(loadedUnit.armor, unit.armor);
  assert.equal(loadedUnit.energyShield, unit.energyShield);
  assert.deepEqual(
    woundResult(loaded),
    withArmor,
    'loaded guardian should use the same defenses when woundAlly resolves damage',
  );
});
