import assert from 'node:assert/strict';
import test from 'node:test';
import {applyBase, baseDefinition, ITEM_BASES} from '../src/items/item-bases.mjs';
import {applyExtraCraft} from '../src/items/currency-crafting.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniquesForSlot} from '../src/items/pob-uniques.mjs';
import {effectiveSupports, gemColors, socketColorMatches, socketInfo, validateSockets} from '../src/items/sockets.mjs';
import {perform, createGame, getStats} from '../src/core/engine.mjs';
import {gemCostInfo} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {syncUniqueSockets} from '../src/items/unique-sockets.mjs';
import {random} from '../src/core/systems.mjs';
import {pickUniqueByTier} from '../src/items/unique-tiers.mjs';
import {createGemInstance, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

function ordinaryWeapon(id = 'weapon-1') {
  const base = ITEM_BASES.find(item => item.english === 'Rusted Spike');
  return {id, slot:'weapon', baseId:base.id, weaponType:base.weaponType, rarity:'normal',
    prefixes:[], suffixes:[], sockets:socketLayoutWithMainLink(['白','白'])};
}

function uniqueItem(english, id = 'unique-1') {
  const definition = POB_UNIQUES.find(item => item.english === english);
  const item = {id, slot:definition.slot === 'ring' ? 'ring1' : definition.slot,
    level:100, weaponType:definition.weaponType, prefixes:[], suffixes:[]};
  applyBase(item, baseDefinition(definition), () => .5);
  return applyPobUnique(item, definition.id, () => .5);
}

function socketState(item, slot = item.slot) {
  return {equipment:{[slot]:item}, inventory:[], socketSlot:slot, skillId:'heavy',
    level:100, sequence:0, gemInstances:{}, currency:{jeweller:3,fusing:3,chromatic:3}};
}

function placeGem(state,item,socketIndex,definitionId,options={}) {
  const instance=createGemInstance(state,definitionId,options);
  const result=socketGemInstance(state,{itemId:item.id,socketIndex,instanceId:instance.id});
  assert.ok(result.ok,result.message);
  return instance;
}

test('socket validation rejects the old shape and any persisted legacy fields', () => {
  const item = ordinaryWeapon();
  item.sockets = {colors:['白','白'], links:2};
  assert.throws(() => validateSockets(item), /插槽/);

  item.sockets = {...socketLayoutWithMainLink(['白','白']), links:2};
  assert.throws(() => validateSockets(item), /插槽/);

  item.sockets = null;
  assert.throws(() => validateSockets(item), /插槽/);
  assert.throws(() => socketInfo(socketState(item)), /插槽/);
});

test('socket orbs reroll through currency crafting; no deterministic add/link/paint channel', () => {
  const s = createGame('witch', 7);
  s.level = 100;
  s.currency.jeweller = 3; s.currency.fusing = 3; s.currency.chromatic = 3;
  const weapon = s.equipment.weapon;
  const mainId = weapon.sockets.gemIds[0];
  for (const action of ['add', 'link', 'paint0', 'weapon']) {
    assert.equal(perform(s, 'socket', {id:action}).ok, false, action);
  }
  assert.equal(s.currency.jeweller, 3);
  assert.ok(perform(s, 'craft', {id:weapon.id, currency:'jeweller'}).ok);
  assert.equal(s.currency.jeweller, 2);
  assert.ok(weapon.sockets.colors.length >= 1);
  assert.equal(validateSockets(weapon), undefined);
  assert.ok(perform(s, 'craft', {id:weapon.id, currency:'chromatic'}).ok);
  assert.equal(s.currency.chromatic, 2);
  assert.ok(weapon.sockets.colors.every(color => ['红','绿','蓝'].includes(color)));
  assert.ok(perform(s, 'craft', {id:weapon.id, currency:'fusing'}).ok);
  assert.equal(s.currency.fusing, 2);
  assert.equal(validateSockets(weapon), undefined);
  assert.ok(mainId);
});

test('socketInfo only offers supports in the first socket group and keeps granted supports', () => {
  const item = ordinaryWeapon();
  item.sockets = createSocketLayout(['白','绿','蓝'], [[0,1],[2]]);
  const state = socketState(item);
  const main=placeGem(state,item,0,'heavy');
  const haste=placeGem(state,item,1,'haste',{level:20});
  const unlinked=placeGem(state,item,2,'culling',{level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.deepEqual(info.linkedIndexes, [0,1]);
  assert.deepEqual(info.active, ['haste']);
  assert.deepEqual(info.activeSocketIndexes, [1]);
  assert.equal(info.links, 2);
  assert.deepEqual(item.sockets.gemIds,[main.id,haste.id,unlinked.id]);

  const base = ITEM_BASES.find(entry => entry.english === 'Corroded Blade');
  const granted = {id:'weapon-grant',slot:'weapon',level:100,rarity:'rare',influences:['elder'],
    weaponType:base.weaponType,prefixes:[],suffixes:[],
    sockets:createSocketLayout(['白','白'],[[0,1]])};
  applyBase(granted, base, () => .5);
  granted.rarity='rare';
  granted.influences=['elder'];
  const affix=makePobMod(granted, 'SupportedByFortifyWeaponUber1', () => 0);
  assert.ok(affix);
  granted.prefixes.push(affix);
  const grantedState=socketState(granted);
  placeGem(grantedState,granted,0,'heavy');
  const grantedInfo=socketInfo(grantedState,{...stats,activeEquipment:grantedState.equipment});
  assert.ok(grantedInfo.grants.some(grant=>grant.id==='fortify'&&!grant.reason));
  assert.ok(effectiveSupports(grantedState,grantedInfo).includes('fortify'));
});

test('fixed unique sockets keep their layout and corruption shrink clears only removed refs', () => {
  const fixed = uniqueItem("Malachai's Artifice");
  assert.deepEqual(fixed.sockets, {colors:['白'],gemIds:[null],linkGroups:[[0]]});
  const fixedState=createGame('witch', 11);
  fixedState.equipment.ring1=fixed;
  fixedState.currency.chromatic=3; fixedState.currency.jeweller=3;
  const before=structuredClone(fixed.sockets);
  assert.equal(perform(fixedState,'socket',{id:'paint0'}).ok,false);
  assert.equal(perform(fixedState,'craft',{id:fixed.id,currency:'chromatic'}).ok,false);
  assert.equal(perform(fixedState,'craft',{id:fixed.id,currency:'jeweller'}).ok,false);
  assert.deepEqual(fixed.sockets,before);

  const item=uniqueItem("Maloney's Mechanism",'unique-2');
  const state={sequence:0,gemInstances:{}};
  const gems=Array.from({length:3},()=>createGemInstance(state,'fireball'));
  item.sockets.gemIds=gems.map(gem=>gem.id);
  item.corruptionMods=[{id:'corruption'}];
  syncUniqueSockets(item);
  assert.deepEqual(item.sockets,{colors:['绿','绿'],gemIds:gems.slice(0,2).map(gem=>gem.id),linkGroups:[[0,1]]});
  assert.ok(state.gemInstances[gems[2].id]);
});

test('currency unique reroll resizes the layout and leaves removed gems in the warehouse', () => {
  const sourceBase=ITEM_BASES.find(base=>base.slot==='weapon'&&base.weaponType==='sword'&&base.socketLimit===6);
  const options=pobUniquesForSlot('weapon',100,'sword');
  const targetIndex=options.findIndex(definition=>(baseDefinition(definition)?.socketLimit??0)<6);
  assert.ok(sourceBase);
  assert.notEqual(targetIndex,-1);
  let seed=1;
  for(;seed<100000;seed++){
    const probe={seed};
    if(pickUniqueByTier(options,()=>random(probe))===options[targetIndex])break;
  }
  assert.ok(seed<100000,'a deterministic seed must select the smaller-socket unique');

  const item={id:'crafting-weapon',slot:'weapon',level:100,weaponType:'sword',rarity:'rare',
    prefixes:[],suffixes:[],influences:[],eldritch:{},sockets:socketLayoutWithMainLink(Array(6).fill('白'))};
  applyBase(item,sourceBase,()=>.5);
  const state={seed,sequence:0,inventory:[],equipment:{},gemInstances:{}};
  const gems=Array.from({length:6},()=>createGemInstance(state,'fireball'));
  item.sockets.gemIds=gems.map(gem=>gem.id);
  const context={rollRare(){},fillAffixes(){},rollAffix(){},add(){}};

  applyExtraCraft(state,item,'ancient',false,context);
  assert.equal(item.baseId,options[targetIndex].baseId);
  assert.equal(item.sockets.colors.length,3);
  assert.deepEqual(item.sockets.gemIds,gems.slice(0,3).map(gem=>gem.id));
  assert.deepEqual(item.sockets.linkGroups,[[0,1,2]]);
  assert.ok(state.gemInstances[gems[3].id]);
});

test('mirroring copies the socket layout with empty gem references', () => {
  const item = ordinaryWeapon();
  const state = {sequence: 100, inventory: [], equipment:{}, gemInstances:{}};
  const source= createGemInstance(state,'heavy');
  item.sockets.gemIds[0] = source.id;

  applyExtraCraft(state, item, 'mirror', false, {});

  const copy = state.inventory[0];
  assert.notEqual(copy.id, item.id);
  assert.deepEqual(copy.sockets.colors, item.sockets.colors);
  assert.deepEqual(copy.sockets.linkGroups, item.sockets.linkGroups);
  assert.deepEqual(copy.sockets.gemIds, [null, null]);
  assert.deepEqual(item.sockets.gemIds, [source.id, null]);
  assert.deepEqual(Object.keys(state.gemInstances), [source.id]);
});

test('socketInfo finds the active gem at any socket position and recognises PoB supports', () => {
  // Regression: efficacy (support) in socket 1, Fire Trap in socket 2,
  // Added Cold in socket 3 on a rare body armour. The old logic treated
  // socket 1 as the main skill, reported the wand as incompatible, and
  // invented a built-in Increased Critical Damage support.
  const base = ITEM_BASES.find(item => item.english === 'Padded Vest');
  const body = {id:'body-1', slot:'body', baseId:base.id, rarity:'rare',
    prefixes:[], suffixes:[],
    sockets:createSocketLayout(['蓝','绿','绿'], [[0,1,2]])};
  const wand = {id:'wand-1', slot:'weapon', weaponType:'wand', rarity:'rare',
    prefixes:[], suffixes:[]};
  const state = socketState(body, 'body');
  state.equipment.weapon = wand;
  state.skillId = 'pob-fire-trap';
  placeGem(state, body, 0, 'pob-support-efficacy', {level:9});
  placeGem(state, body, 1, 'pob-fire-trap', {level:6});
  placeGem(state, body, 2, 'added-cold', {level:7});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.equal(info.mainSocketIndex, 1);
  assert.equal(info.mainDefinitionId, 'pob-fire-trap');
  assert.equal(info.mainActive, true, info.mainReason);
  assert.deepEqual(info.active, ['pob-support-efficacy', 'added-cold']);
  assert.deepEqual(info.activeSocketIndexes, [0, 2]);
  assert.deepEqual(info.inactive, []);
  assert.equal('builtin' in info, false);
  assert.equal('source' in info, false);
  assert.deepEqual(effectiveSupports(state, info),
    ['pob-support-efficacy', 'added-cold']);
});

test('socketInfo derives primary from all equipment and follows dragged gems', () => {
  const weapon = ordinaryWeapon('weapon-main');
  const bodyBase = ITEM_BASES.find(item => item.english === 'Padded Vest');
  const body = {id:'body-main', slot:'body', baseId:bodyBase.id, rarity:'rare',
    prefixes:[], suffixes:[], sockets:createSocketLayout(['白','白'], [[0,1]])};
  const state = socketState(weapon, 'weapon');
  state.equipment.body = body;
  state.socketSlot = 'weapon'; // stale legacy field must not pin the main link
  const main = placeGem(state, body, 0, 'heavy', {level:20});
  placeGem(state, body, 1, 'haste', {level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  let info = socketInfo(state, stats);
  assert.equal(info.mainEquipmentSlot, 'body');
  assert.equal(info.mainInstanceId, main.id);
  assert.deepEqual(info.active, ['haste']);
  // Drag the main gem to the weapon: main link follows, support left
  // behind in the body group reports as truly paused (no target).
  weapon.sockets.gemIds[0] = main.id;
  body.sockets.gemIds[0] = null;
  info = socketInfo(state, stats);
  assert.equal(info.mainEquipmentSlot, 'weapon');
  assert.deepEqual(info.active, []);
  const stranded = info.instances.find(entry => entry.definitionId === 'haste');
  assert.equal(stranded.status, 'inactive');
  assert.match(stranded.reason, /未连接主动技能/);
});

test('aura, warcry and curse gems never stand in for the main skill', () => {
  const item = ordinaryWeapon('weapon-nonmain');
  item.sockets = createSocketLayout(['白','白','白'], [[0],[1],[2]]);
  const state = socketState(item, 'weapon');
  placeGem(state, item, 0, 'pob-anger', {level:20});
  placeGem(state, item, 1, 'pob-rallying-cry', {level:20});
  placeGem(state, item, 2, 'pob-flammability', {level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.equal(info.mainDefinitionId, null);
  assert.equal(info.mainActive, false);
  assert.match(info.mainReason, /尚未镶嵌主技能/);
  assert.ok(info.instances.every(entry => entry.status !== 'main'));
});

test('duplicate same-name supports keep highest level once for mana and effect', () => {
  const item = ordinaryWeapon('weapon-dupe');
  item.sockets = createSocketLayout(['白','白','白'], [[0,1,2]]);
  const state = socketState(item, 'weapon');
  state.level = 100;
  state.gems = {heavy:{level:20,xp:0}, haste:{level:20,xp:0}};
  state.gemQuality = {heavy:0, haste:0};
  state.supports = ['haste'];
  placeGem(state, item, 0, 'heavy', {level:20});
  const low = placeGem(state, item, 1, 'haste', {level:10});
  const high = placeGem(state, item, 2, 'haste', {level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.deepEqual(info.active, ['haste']);
  assert.deepEqual(effectiveSupports(state, info), ['haste']);
  const loser = info.instances.find(entry => entry.instanceId === low.id);
  assert.equal(loser.status, 'inactive');
  assert.match(loser.reason, /同名辅助已由更高等级/);
  const winner = info.instances.find(entry => entry.instanceId === high.id);
  assert.equal(winner.status, 'active');
  // Mana multiplier applies once, not squared.
  const cost = gemCostInfo(state, stats, info);
  const single = gemCostInfo(state, stats,
    {...info, active:['haste'], grants:[]});
  assert.equal(cost.multiplier, single.multiplier);
  assert.ok(cost.multiplier > 1 && cost.multiplier < 2);
});

test('matched counts explicit colour matches only, multi-colour included, white excluded', () => {
  assert.deepEqual(gemColors({attributeColors:['red','green']}), ['红','绿']);
  assert.equal(socketColorMatches('白', {attributeColors:['red']}), false);
  assert.equal(socketColorMatches('绿', {attributeColors:['red','green']}), true);
  assert.equal(socketColorMatches('蓝', {attributeColors:['red','green']}), false);
  const item = ordinaryWeapon('weapon-matched');
  // heavy is red, multistrike is red/green, haste is green.
  item.sockets = createSocketLayout(['蓝','绿','白'], [[0,1,2]]);
  const state = socketState(item, 'weapon');
  placeGem(state, item, 0, 'heavy', {level:20});
  placeGem(state, item, 1, 'multistrike', {level:20});
  placeGem(state, item, 2, 'haste', {level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.equal(info.mainActive, true, info.mainReason);
  // Main in blue socket: no match. Multistrike in green: match.
  // Haste in white: no match.
  assert.equal(info.matched, 1);
});

test('other link groups report instance status: non-main versus truly paused', () => {
  const bodyBase = ITEM_BASES.find(entry => entry.english === 'Padded Vest');
  const item = {id:'body-groups', slot:'body', baseId:bodyBase.id, rarity:'rare',
    prefixes:[], suffixes:[],
    sockets:createSocketLayout(['白','白','白','白','白'], [[0,1],[2,3],[4]])};
  const state = socketState(item, 'body');
  state.equipment.weapon = ordinaryWeapon('weapon-groups');
  placeGem(state, item, 0, 'heavy', {level:20});
  placeGem(state, item, 1, 'haste', {level:20});
  placeGem(state, item, 2, 'fireball', {level:20});
  const otherSupport = placeGem(state, item, 3, 'faster-casting', {level:20});
  const stranded = placeGem(state, item, 4, 'culling', {level:20});
  const stats = {activeEquipment:state.equipment, inactiveEquipment:{},
    strength:200, dexterity:200, intelligence:200};
  const info = socketInfo(state, stats);
  assert.equal(info.mainDefinitionId, 'heavy');
  const other = info.instances.find(entry => entry.instanceId === otherSupport.id);
  assert.equal(other.status, 'non-main');
  assert.equal(other.reason, '非主连组');
  assert.equal(other.isMainGroup, false);
  const alone = info.instances.find(entry => entry.instanceId === stranded.id);
  assert.equal(alone.status, 'inactive');
  assert.match(alone.reason, /未连接主动技能/);
  assert.ok(!info.inactive.includes('faster-casting'));
  assert.ok(info.inactive.includes('culling'));
  assert.equal(info.groups.filter(group => group.isMainGroup).length, 1);
});
