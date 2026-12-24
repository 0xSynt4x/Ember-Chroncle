import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createGame,generateItem,getStats,perform,claimOffline,advanceGame,serializeGame,deserializeGame,compatibleHands,wearRequirements} from '../src/core/engine.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function fastFarmer(seed){
  const s=createGame('duelist',seed*971);s.level=100;
  for(const {id} of SLOTS){
    const item=generateItem(s,100,'rare',id,id==='weapon'?'sword':undefined);
    if(id==='offhand'&&!compatibleHands(s.equipment.weapon,item))continue;
    if(!wearRequirements(s,item,id).ok)continue;
    s.inventory.push(item);
    assert.ok(perform(s,'equip',{id:item.id,slot:id}).ok);
  }
  s.inventory=[];
  equipGemAttributes(s);
  prepareSupportSockets(s);
  assert.ok(perform(s,'skill',{skillId:'cyclone'}).ok);
  assert.ok(perform(s,'support',{id:'haste',slot:0}).ok);
  s.playerHp=getStats(s).maxHp;s.running=true;
  return s;
}

test('eight minutes of fast farming keeps wearable loot below half an empty bag',()=>{
  let drops=0,kills=0;
  for(let seed=1;seed<=20;seed++){
    const s=fastFarmer(seed),summary=claimOffline(s,480);
    assert.ok(summary.kills>=500,'fixture must really farm quickly');
    assert.ok(summary.items<40,`seed ${seed}: ${summary.items} items in eight minutes`);
    assert.equal(s.inventory.length,summary.items);assert.equal(s.autoSalvage,'off');
    drops+=summary.items;kills+=summary.kills;
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
  assert.ok(drops/kills>.01&&drops/kills<.025,`actual wearable drops per kill: ${drops/kills}`);
});

test('eight-minute offline loot, combat and currency match online frames exactly',()=>{
  const offline=fastFarmer(9),online=structuredClone(offline);
  const summary=claimOffline(offline,480);
  for(let frame=0;frame<1920;frame++)advanceGame(online,.25);
  assert.equal(summary.seconds,480);assert.deepEqual(offline,online);
  const paused=structuredClone(offline);paused.running=false;
  const before=structuredClone(paused),nothing=claimOffline(paused,480);
  assert.equal(nothing.items,0);assert.equal(nothing.kills,0);assert.deepEqual(paused,before);
});
