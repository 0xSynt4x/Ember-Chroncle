import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform} from '../src/core/engine.mjs';
import {bountyView} from '../src/ui/hunt-view.mjs';
import {bountyOptions} from '../src/game/bounty.mjs';

test('hunt tracks each region independently and never restarts active combat',()=>{
  const s=createGame('witch',42);delete s.bounties;
  s.highestZone=1;s.zoneKills[0]=17;s.zoneKills[1]=9;
  const before=structuredClone(s);
  assert.match(bountyView(s,0).body,/再胜 3 场（含首领）.*data-action="hunt-zone" data-id="0"/);
  assert.match(bountyView(s,1).body,/本轮只剩首领.*data-action="hunt-zone" data-id="1"/);
  assert.deepEqual(s,before);
  s.running=true;s.autoAdvance=true;
  assert.match(bountyView(s,0).body,/返回战斗/);
  assert.match(bountyView(s,0).body,/自动推进已开/);
  assert.doesNotMatch(bountyView(s,0).body,/hunt-zone/);
});

test('hunt respects campaign gates, other activities and the final rift',()=>{
  const s=createGame('ranger',15);
  assert.match(bountyView(s,1).body,/沉船守望者解锁本区/);
  for(const state of [{activeMap:{}},{expedition:{run:{}}},{equipment:{}}]){
    assert.doesNotMatch(bountyView({...s,...state},0).body,/hunt-zone/);
  }
  s.highestZone=s.zoneId=11;s.riftTier=3;s.bosses[11]=2;
  assert.match(bountyView(s,11).body,/裂隙 3 层.*印记 \+1.*hunt-zone/);
});

test('repeat budget respects marks, gold and free slots while free claims preserve marks',()=>{
  const s=createGame('witch',12);s.bosses[0]=13;s.gold=62;
  const preview=()=>bountyOptions(s)[0].repeatCount;
  assert.equal(preview(),2);
  const {body}=bountyView(s,0,'boots');
  assert.match(body,/主手 · 物等 1/);assert.match(body,/鞋靴 · 空位/);assert.match(body,/当前可换 2 件/);
  s.gold=500;assert.equal(preview(),3);
  s.inventoryLimit=2;assert.equal(preview(),2);
  const claim=kind=>perform(s,'bounty',{zoneId:0,kind,slot:'boots'});
  assert.match(claim('first').message,/物等 3.*剩余 13 枚印记/);assert.equal(preview(),1);
  assert.match(claim('repeat').message,/剩余 9 枚印记/);assert.equal(preview(),0);
  assert.equal(s.gold,469);assert.doesNotMatch(bountyView(s,0).body,/当前可换/);
});
