import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES,ZONES} from '../src/core/data.mjs';
import {generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {makeSandbox} from '../src/core/sandbox.mjs';
import {createTestGame} from './helpers.mjs';

for(const max of [false,true]){
  const mode=max?'max-level':'current-level';
  test(`${mode} sandbox starts paused and funded without touching the live character`,()=>{
    const live=createTestGame();
    live.running=true;live.level=40;live.highestZone=1;live.bosses[0]=2;live.bossKills=2;
    const before=structuredClone(live);
    const box=max?makeSandbox(live,true):makeSandbox(live);
    assert.equal(box.sandbox,true);
    assert.equal(box.running,false);
    assert.equal(box.level,max?100:before.level);
    assert.equal(box.highestZone,max?ZONES.length-1:before.highestZone);
    if(max){
      for(const {id} of ZONES)assert.ok(box.bosses[id]>0,`boss ${id}`);
    }else assert.deepEqual(box.bosses,before.bosses);
    assert.equal('gold' in box,false);
    for(const {id} of CURRENCIES)assert.ok(box.currency[id]>before.currency[id],id);
    assert.deepEqual(box.equipment,before.equipment);
    assert.notEqual(box.equipment.weapon,live.equipment.weapon);
    assert.notEqual(box.gems.split,live.gems.split);
    assert.deepEqual(live,before);
  });

  test(`${mode} crafting, gear, talents and skills leave live state and future drops intact`,()=>{
    const live=createTestGame('ranger',42);live.level=40;
    const control=structuredClone(live),box=makeSandbox(live,max);
    const id=live.inventory[0].id,seed=box.seed;
    assert.ok(perform(box,'craft',{id,currency:'chaos'}).ok);
    assert.notEqual(box.seed,seed);
    assert.ok(perform(box,'equip',{id}).ok);
    assert.equal(box.equipment.weapon.id,id);
    assert.ok(perform(box,'allocate',{nodeId:'pob-39821'}).ok);
    assert.ok(box.allocated.includes('pob-39821'));
    // The crafted bow has no sockets, so open sockets with a jeweller
    // orb through currency crafting before socketing the skill gem.
    assert.ok(perform(box,'craft',{id,currency:'jeweller'}).ok);
    assert.ok(box.equipment.weapon.sockets.colors.length>=1);
    assert.ok(perform(box,'skill',{skillId:'ice-shot'}).ok);
    assert.equal(box.skillId,'ice-shot');
    assert.deepEqual(live,control);
    assert.deepEqual(generateItem(live,40),generateItem(control,40));
  });

  test(`${mode} sandbox cannot be serialized as a live save`,()=>{
    const live=createTestGame(),box=makeSandbox(live,max);
    assert.throws(()=>serializeGame(box));
    assert.doesNotThrow(()=>serializeGame(live));
  });
}
