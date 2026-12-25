import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const sources={strength:'ironReflexes',dexterity:'ghostDance',intelligence:'minionInstability',life:'bloodMagic',
  mana:'zealotsOath',armor:'ironReflexes',shield:'zealotsOath',resist:'zealotsOath',accuracy:'resoluteTechnique',minion:'minionInstability'};
function toggle(s,...ids){
  for(const id of ids){
    grantMechanicTalent(s,sources[id]);
    const result=perform(s,'stack',{id});
    assert.ok(result.ok,`${id}: ${result.message}`);
  }
}

function allocate(s,nodeId){
  const result=perform(s,'allocate-path',{nodeId});
  assert.ok(result.ok,result.message);
}

function equipResistances(s){
  s.equipment.weapon=generateItem(s,1,'normal','weapon','dagger');
  s.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
  const selected=perform(s,'skill',{skillId:'viper'});
  assert.ok(selected.ok,selected.message);
  for(const slot of ['ring1','ring2','amulet','offhand']){
    const item=generateItem(s,s.level,'normal',slot);
    const baseName=slot==='amulet'?'Onyx Amulet':slot==='offhand'?'Splintered Tower Shield':'Iron Ring';
    applyBase(item,basesFor(slot).find(b=>b.english===baseName),()=>.99999);
    item.rarity='magic';
    item.suffixes=[makePobMod(item,'AllResistances5',()=>.99999)];
    s.equipment[slot]=item;
  }
}

test('new and legacy saves start with no conversions; two choices survive a round trip',()=>{
  const old=createGame('ranger',732);
  assert.deepEqual(old.stacking,[]);
  delete old.stacking;
  const s=reload(old);
  assert.deepEqual(s.stacking,[]);
  assert.equal(getStats(s).stackRows.length,10);
  assert.equal(perform(s,'stack',{id:'bogus'}).ok,false);
  assert.deepEqual(s.stacking,[]);
  toggle(s,'life','mana');
  assert.equal(perform(s,'stack',{id:'armor'}).ok,false);
  assert.deepEqual(s.stacking,['life','mana']);
  const restored=reload(s);
  assert.deepEqual(restored.stacking,s.stacking);
  toggle(restored,'life');
  assert.deepEqual(restored.stacking,['mana']);
  toggle(restored,'armor');
  assert.deepEqual(restored.stacking,['mana','armor']);
});

const targets={strength:'armor',dexterity:'attackSpeed',intelligence:'manaRegen',life:'skillMultiplier',
  mana:'barrierMax',armor:'skillMultiplier',shield:'skillMultiplier',resist:'chaosResistance',
  accuracy:'critMulti',minion:'skillMultiplier'};
for(const [id,key] of Object.entries(targets)){
  test(`${id} increases ${key} and toggling off restores the unconverted stat`,()=>{
    const s=createGame('ranger',732);
    s.level=75;
    grantMechanicTalent(s,sources[id]);
    if(id==='resist'){
      equipResistances(s);
      allocate(s,'pob-65308');
    }
    if(id==='minion')allocate(s,'pob-22062');
    const before=getStats(s),base=before[key];
    toggle(s,id);
    const after=getStats(reload(s));
    if(id==='accuracy')assert.equal(after[key],base,'the source talent prevents critical strikes');
    else assert.ok(after[key]>base);
    if(id==='resist'){
      assert.equal(before.resistance,before.resistCap);
      assert.equal(before.stackRows.find(row=>row.id==='resist').source,'19%');
      assert.ok(Math.abs(after[key]-base-.095)<1e-9);
    }
    if(id==='minion')assert.equal(after[key],base*(1+Math.min(.3,before.minionPct/2)));
    toggle(s,id);
    assert.equal(getStats(s)[key],base);
  });
}

test('below-cap resistance grants nothing and invalid saved combinations are rejected',()=>{
  const s=createGame('ranger',732);
  s.level=75;
  grantMechanicTalent(s,'zealotsOath');
  equipResistances(s);
  assert.ok(Math.abs(getStats(s).resistance-.64)<1e-9);
  const base=getStats(s).chaosResistance;toggle(s,'resist');assert.equal(getStats(s).chaosResistance,base);
  for(const ids of [null,['mana','mana'],['life','mana','armor'],['unknown']]){
    s.stacking=ids;assert.throws(()=>reload(s),/换算/);
  }
});
for(const [source,consumer,key] of [['strength','armor','armor'],['mana','shield','barrierMax']]){
  test(`${source} cannot feed ${consumer} in either selection order`,()=>{
    const s=createGame('ranger',732);
    s.level=50;
    grantMechanicTalent(s,sources[source]);
    grantMechanicTalent(s,sources[consumer]);
    const base=getStats(s);
    function stats(...ids){
      const copy=structuredClone(s);
      toggle(copy,...ids);
      return getStats(copy);
    }
    const defense=stats(source)[key],damage=stats(consumer).skillMultiplier;
    assert.ok(defense>base[key]);
    assert.ok(damage>base.skillMultiplier);
    for(const both of [stats(source,consumer),stats(consumer,source)]){
      assert.equal(both[key],defense);
      assert.equal(both.skillMultiplier,damage);
    }
  });
}

test('life and strength change actual damage dealt and taken on the same combat rolls',()=>{
  const plain=createGame('ranger',732);
  plain.level=40;
  grantMechanicTalent(plain,sources.life);
  grantMechanicTalent(plain,sources.strength);
  plain.running=true;
  plain.playerHp=getStats(plain).maxHp;
  advanceGame(plain,.25);
  Object.assign(plain.enemy,{hp:1e6,maxHp:1e6,damage:300});
  const active=equippedGemGroups(plain).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'combat fixture needs an equipped active gem');
  gemRuntimeFor(plain,active.instance.id).actionTimer=getStats(plain).interval;
  plain.enemyTimer=plain.enemy.interval;
  const boosted=structuredClone(plain);
  toggle(boosted,'life','strength');
  for(const s of [plain,boosted]){
    advanceGame(s,.25);
    assert.ok(s.lastHit.amount>0&&s.lastWound.amount>0);
  }
  assert.equal(boosted.lastWound.raw,plain.lastWound.raw);
  assert.equal(boosted.lastHit.crit,plain.lastHit.crit);
  assert.ok(boosted.enemy.hp<plain.enemy.hp);
  assert.ok(boosted.playerHp>plain.playerHp);
});

test('two active conversions resolve identically online and offline',()=>{
  const live=createGame('ranger',732);
  toggle(live,'life','mana');
  live.running=true;
  const away=structuredClone(live);
  for(let i=0;i<240;i++)advanceGame(live,.25);
  claimOffline(away,60);
  assert.ok(live.kills>1);
  for(const key of ['stacking','enemy','kills','elapsed','seed','mana','barrier','actionCount','playerHp'])
    assert.deepEqual(away[key],live[key],key);
});
