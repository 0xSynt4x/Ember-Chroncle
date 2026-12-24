import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,passivePoints,perform,serializeGame} from '../src/core/engine.mjs';
import {clusterRows} from '../src/core/clusters.mjs';
import {shortestTalentRoute} from '../src/core/talent-tree.mjs';

const campaignQuestRewards=[2,2,2,1,2,3,3,3,2,3];

function pendingBoss(s,zone,killCount=9){
  s.zoneId=zone;
  s.highestZone=Math.max(s.highestZone,zone);
  s.zoneKills[zone]=killCount;
  s.enemy={
    name:'任务点测试首领',hp:0,maxHp:1,damage:0,interval:10,isBoss:true,actions:0,
    ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,
    intimidateUntil:0,blindUntil:0,blindEvasionReduction:0,startedAt:s.elapsed,
    directDamage:0,dotDamage:0,cullDamage:0,
  };
  s.running=true;
}

function clearBoss(s,zone,killCount=9){
  pendingBoss(s,zone,killCount);
  advanceGame(s,.25);
}

function characterWithCampaignReward(zone=0){
  const s=createGame('warrior',42);
  s.highestZone=zone+1;
  s.zoneKills[zone]=10;
  s.bosses[zone]=1;
  return s;
}

test('leveling grants 99 points by level 100 and campaign milestones raise the total to 123',()=>{
  const s=createGame('warrior',42);
  s.level=100;
  assert.equal(passivePoints(s),99);

  for(let zone=0;zone<campaignQuestRewards.length;zone++)clearBoss(s,zone);

  assert.equal(campaignQuestRewards.reduce((sum,points)=>sum+points,0),23);
  assert.equal(passivePoints(s),123);
});

test('campaign rewards arrive at first-clear milestones, with the Act 2 bandit point separate',()=>{
  const s=createGame('warrior',42);
  s.level=100;

  for(let zone=0;zone<campaignQuestRewards.length;zone++){
    const before=passivePoints(s);
    clearBoss(s,zone);
    const banditReward=zone===1?1:0;
    assert.equal(s.bosses[zone],1);
    assert.equal(passivePoints(s),before+campaignQuestRewards[zone]+banditReward,'zone '+zone);
  }

  assert.ok(s.log.some(entry=>entry.text.includes('击败全部盗贼团伙，获得 1 点天赋')));
});

test('repeat clears and first boss clears in zones 10–11 grant no additional quest points',()=>{
  const s=createGame('warrior',42);
  s.level=100;
  clearBoss(s,0);
  clearBoss(s,1);
  const afterCampaignRewards=passivePoints(s);

  clearBoss(s,0,19);
  clearBoss(s,1,19);
  assert.equal(s.bosses[0],2);
  assert.equal(s.bosses[1],2);
  assert.equal(passivePoints(s),afterCampaignRewards);

  clearBoss(s,10);
  clearBoss(s,11);
  assert.equal(s.bosses[10],1);
  assert.equal(s.bosses[11],1);
  assert.equal(passivePoints(s),afterCampaignRewards);
});

test('single allocations and routed allocations draw from the same quest-funded budget',()=>{
  const s=characterWithCampaignReward(0);
  s.level=1;
  const route=shortestTalentRoute(s.allocated,s.classId,'pob-22627');
  assert.equal(route.length,2);
  assert.equal(passivePoints(s),2);

  assert.ok(perform(s,'allocate',{nodeId:route[0]}).ok);
  assert.equal(passivePoints(s),1);
  const before=structuredClone(s);
  assert.equal(perform(s,'allocate-path',{nodeId:'pob-15868'}).ok,false);
  assert.deepEqual(s,before);

  const routed=characterWithCampaignReward(0);
  routed.level=1;
  assert.ok(perform(routed,'allocate-path',{nodeId:'pob-22627'}).ok);
  assert.equal(passivePoints(routed),0);
  assert.deepEqual(routed.allocated,['start-warrior',...route]);
});

test('cluster allocations share the tree budget and cluster saves validate against it',()=>{
  const s=characterWithCampaignReward(0);
  s.level=1;
  s.gold=1000;
  const treeRoute=shortestTalentRoute(s.allocated,s.classId,'pob-50904');
  assert.equal(treeRoute.length,1);

  assert.ok(perform(s,'cluster',{op:'roll',size:0}).ok);
  assert.equal(clusterRows(s)[0].nodes[0].reason,'');
  assert.ok(perform(s,'cluster',{op:'toggle',size:0,index:0}).ok);
  assert.ok(perform(s,'allocate',{nodeId:treeRoute[0]}).ok);
  assert.equal(passivePoints(s),0);
  assert.equal(clusterRows(s)[0].nodes[1].reason,'天赋点不足。');
  const before=structuredClone(s);
  assert.equal(perform(s,'cluster',{op:'toggle',size:0,index:1}).ok,false);
  assert.deepEqual(s,before);

  const restored=deserializeGame(serializeGame(s));
  assert.equal(passivePoints(restored),0);
  assert.deepEqual(restored.clusters,s.clusters);

  const forged=JSON.parse(serializeGame(characterWithCampaignReward(0)));
  forged.clusters=[{seed:42,active:[0,1,3]}];
  assert.throws(()=>deserializeGame(serializeGame(forged)),/星团天赋数据无效/);
});

test('quest-funded allocations round-trip and over-budget saves are rejected',()=>{
  const s=characterWithCampaignReward(0);
  s.level=1;
  const route=shortestTalentRoute(s.allocated,s.classId,'pob-22627');
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-22627'}).ok);

  const restored=deserializeGame(serializeGame(s));
  assert.equal(passivePoints(restored),0);
  assert.deepEqual(restored.allocated,s.allocated);
  assert.deepEqual(restored.bosses,s.bosses);

  const forged=JSON.parse(serializeGame(s));
  forged.allocated=['start-warrior',...route,'pob-15868'];
  assert.throws(()=>deserializeGame(serializeGame(forged)),/天赋数据无效/);

  const lostReward=JSON.parse(serializeGame(s));
  lostReward.bosses[0]=0;
  assert.throws(()=>deserializeGame(serializeGame(lostReward)),/天赋数据无效/);
});

test('the Act 2 bandit reward and point total survive save-load',()=>{
  const s=characterWithCampaignReward(1);
  s.level=1;
  assert.equal(passivePoints(s),3);

  const restored=deserializeGame(serializeGame(s));
  assert.equal(restored.bosses[1],1);
  assert.equal(passivePoints(restored),3);
});

test('save validation rejects a first boss clear beyond the highest unlocked zone',()=>{
  const forged=createGame('warrior',42);
  forged.bosses[9]=1;
  forged.zoneKills[9]=0;
  assert.throws(()=>deserializeGame(serializeGame(forged)),/首领记录超出已解锁区域/);
});

test('online and offline boss processing award identical quest points',()=>{
  const online=createGame('warrior',71);
  online.level=100;
  pendingBoss(online,1);
  const offline=structuredClone(online);

  advanceGame(online,.25);
  claimOffline(offline,.25);

  assert.deepEqual(offline,online);
  assert.equal(passivePoints(online),passivePoints(offline));
  assert.equal(passivePoints(online),102);
});
