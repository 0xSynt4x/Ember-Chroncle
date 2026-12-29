import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform} from '../src/core/engine.mjs';
import {bountyView} from '../src/ui/hunt-view.mjs';
import {bountyOptions} from '../src/game/bounty.mjs';

test('hunt tracks each region independently and never restarts active combat',()=>{
  const s=createGame('witch',42);delete s.bounties;
  s.highestZone=1;s.zoneKills[0]=17;s.zoneKills[1]=19;
  const before=structuredClone(s);
  assert.match(bountyView(s,0).body,/再胜 3 场.*data-action="hunt-zone" data-id="0"/);
  assert.match(bountyView(s,1).body,/只剩首领.*data-action="hunt-zone" data-id="1"/);
  assert.deepEqual(s,before);
  s.running=true;s.autoAdvance=true;
  assert.match(bountyView(s,0).body,/返回战斗/);
  assert.match(bountyView(s,0).body,/自动推进开/);
  assert.doesNotMatch(bountyView(s,0).body,/hunt-zone/);
});

test('hunt respects campaign gates, other activities and the final rift',()=>{
  const s=createGame('ranger',15);
  assert.match(bountyView(s,1).body,/击败沉船守望者解锁/);
  for(const state of [{activeMap:{}},{expedition:{run:{}}},{equipment:{}}]){
    assert.doesNotMatch(bountyView({...s,...state},0).body,/hunt-zone/);
  }
  s.highestZone=s.zoneId=s.bosses.length-1;s.riftTier=3;s.bosses[s.bosses.length-1]=2;
  assert.match(bountyView(s,11).body,/裂隙 3 层.*印记 \+1.*hunt-zone/);
});

test('repeat budget respects marks and free slots while free claims preserve marks',()=>{
  const s=createGame('witch',12);s.bosses[0]=13;
  const preview=()=>bountyOptions(s)[0].repeatCount;
  assert.equal(preview(),3);
  const {body}=bountyView(s,0,'boots');
  assert.match(body,/主手 · 物等 1/);assert.match(body,/鞋靴 · 空位/);assert.match(body,/可换 3 件/);
  s.inventoryLimit=2;assert.equal(preview(),2);
  const claim=kind=>perform(s,'bounty',{zoneId:0,kind,slot:'boots'});
  assert.match(claim('first').message,/物等 3.*剩余 13 枚印记/);assert.equal(preview(),1);
  assert.match(claim('repeat').message,/剩余 9 枚印记/);assert.equal(preview(),0);
  assert.doesNotMatch(bountyView(s,0).body,/· 可换/);
});
