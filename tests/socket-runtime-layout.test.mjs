import assert from 'node:assert/strict';
import test from 'node:test';
import {applyBase, baseDefinition, ITEM_BASES} from '../src/items/item-bases.mjs';
import {applyExtraCraft} from '../src/items/currency-crafting.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniquesForSlot} from '../src/items/pob-uniques.mjs';
import {effectiveSupports, socketAction, socketInfo, validateSockets} from '../src/items/sockets.mjs';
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
  assert.throws(() => socketAction(socketState(item), 'add'), /插槽/);
});

test('socket currency opens, connects and paints holes without losing instance references', () => {
  const unopened=ordinaryWeapon('weapon-unopened');
  delete unopened.sockets;
  const openingState=socketState(unopened);
  assert.equal(socketAction(openingState,'add').ok,true);
  assert.deepEqual(unopened.sockets,{colors:['绿','绿','绿'],gemIds:[null,null,null],linkGroups:[[0,1],[2]]});

  const item = ordinaryWeapon();
  const state = socketState(item);
  const main=placeGem(state,item,0,'heavy');

  assert.equal(socketAction(state, 'add').ok, true);
  assert.deepEqual(item.sockets, {
    colors:['白','白','绿'], gemIds:[main.id,null,null], linkGroups:[[0,1],[2]],
  });
  assert.equal(socketAction(state, 'link').ok, true);
  assert.deepEqual(item.sockets.linkGroups, [[0,1,2]]);
  assert.equal(socketAction(state, 'paint1').ok, true);
  assert.deepEqual(item.sockets.colors, ['白','红','绿']);
  assert.deepEqual(item.sockets.gemIds, [main.id,null,null]);
  assert.equal(validateSockets(item), undefined);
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
  const fixedState=socketState(fixed,'ring1');
  const before=structuredClone(fixed.sockets);
  assert.equal(socketAction(fixedState,'paint0').ok,false);
  assert.equal(socketAction(fixedState,'add').ok,false);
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
