import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createGame,generateItem,getStats,perform,claimOffline,advanceGame,serializeGame,deserializeGame,compatibleHands,wearRequirements} from '../src/core/engine.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function fastFarmer(seed){
  const s=createGame('duelist',seed*971);s.level=100;
  // Attribute gear first: without it the rare pieces fail their attribute
  // requirements and the starter weapon stays equipped, so the fixture
  // no longer farms quickly.
  equipGemAttributes(s);
  for(const {id} of SLOTS){
    const item=generateItem(s,100,'rare',id,id==='weapon'?'sword':undefined);
    if(id==='offhand'&&!compatibleHands(s.equipment.weapon,item))continue;
    if(!wearRequirements(s,item,id).ok)continue;
    s.inventory.push(item);
    const equipped=perform(s,'equip',{id:item.id,slot:id});
    assert.ok(equipped.ok,`${id}: ${equipped.message}`);
  }
  s.inventory=[];
  equipGemAttributes(s);
  prepareSupportSockets(s);
  assert.ok(perform(s,'skill',{skillId:'cyclone'}).ok);
  assert.ok(perform(s,'support',{id:'haste',slot:0}).ok);
  s.playerHp=getStats(s).maxHp;s.running=true;s.autoSalvage='off';s.autoSellTier=-1;
  return s;
}

test('eight minutes of fast farming drops equipment per pack member',()=>{
  let drops=0,kills=0;
  // Four seeds: each eight-minute exact simulation now takes ~40s of
  // wall time, so twenty seeds cannot finish inside the per-file budget.
  // ~3600 aggregate kills still pin the drop rate tightly.
  for(let seed=1;seed<=4;seed++){
    const s=fastFarmer(seed),summary=claimOffline(s,480);
    assert.ok(summary.kills>=300,'fixture must really farm quickly'); // seed 4 rolls a weak weapon (~377); aggregate ratio below pins the rate
    assert.ok(summary.items<=s.inventoryLimit,`seed ${seed}: ${summary.items} items in eight minutes`); // bag cap 192 since 2026-12-29
    assert.equal(s.inventory.length,summary.items);assert.equal(s.autoSalvage,'off');
    drops+=s.lootStats.drops;kills+=summary.kills;
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
  assert.ok(drops/kills>.3&&drops/kills<1.2,`actual wearable drops per encounter: ${drops/kills}`); // 2026-12-27 掉率上调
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
