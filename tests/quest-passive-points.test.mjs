import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,passivePoints,perform,serializeGame} from '../src/core/engine.mjs';
import {SOCKETS} from '../src/game/jewels.mjs';
import {ACT_FINAL_ZONES,ZONES} from '../src/core/data.mjs';
import {CAMPAIGN_PASSIVE_QUESTS,campaignQuestPointsForZone} from '../src/core/passive-points.mjs';
const QUEST_ZONES=CAMPAIGN_PASSIVE_QUESTS.map(q=>({zone:ZONES.find(z=>z.act===q.act&&z.en===q.areaEn).id,points:q.points}));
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

function characterWithCampaignReward(zone=QUEST_ZONES[0].zone){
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

  for(const q of QUEST_ZONES)clearBoss(s,q.zone);s.bandit='killAll';

  assert.equal(campaignQuestRewards.reduce((sum,points)=>sum+points,0),23);
  assert.equal(passivePoints(s),123);
});

test('campaign rewards settle at each quest node first clear, bandit separate',()=>{
  const s=createGame('warrior',42);
  s.level=100;
  // 章末节点本身无点（第一章怨愤之窟深处），任务节点当时结算。
  clearBoss(s,ACT_FINAL_ZONES[0]);
  assert.equal(passivePoints(s),99);
  for(const q of QUEST_ZONES){
    const before=passivePoints(s);
    clearBoss(s,q.zone);
    assert.equal(s.bosses[q.zone],1);
    assert.equal(passivePoints(s),before+q.points,'zone '+q.zone);
  }
  const before=passivePoints(s);s.bandit='killAll';
  assert.equal(passivePoints(s),before+1);
});

test('already-cleared quest nodes backfill from bosses, repeat clears do not duplicate',()=>{
  const s=createGame('warrior',42);
  s.level=1;
  // 模拟旧进度：已通水声之渊但未通章末，预算推导自动补发 +1。
  s.bosses[QUEST_ZONES[0].zone]=1;
  assert.equal(passivePoints(s),1);
  const before=passivePoints(s);
  clearBoss(s,QUEST_ZONES[0].zone,19);
  assert.equal(s.bosses[QUEST_ZONES[0].zone],2);
  assert.equal(passivePoints(s),before+(s.level-1));
});

test('repeat clears and first boss clears in zones 10–11 grant no additional quest points',()=>{
  const s=createGame('warrior',42);
  s.level=100;
  clearBoss(s,QUEST_ZONES[0].zone);
  clearBoss(s,QUEST_ZONES[1].zone);
  const afterCampaignRewards=passivePoints(s);

  clearBoss(s,QUEST_ZONES[0].zone,19);
  clearBoss(s,QUEST_ZONES[1].zone,19);
  assert.equal(s.bosses[QUEST_ZONES[0].zone],2);
  assert.equal(s.bosses[QUEST_ZONES[1].zone],2);
  assert.equal(passivePoints(s),afterCampaignRewards);

  clearBoss(s,10);
  assert.equal(s.bosses[10],1);
  assert.equal(passivePoints(s),afterCampaignRewards);
});

test('single allocations and routed allocations draw from the same quest-funded budget',()=>{
  const s=characterWithCampaignReward();
  s.bosses[QUEST_ZONES[1].zone]=1;s.highestZone=Math.max(s.highestZone,QUEST_ZONES[1].zone+1);
  s.level=1;
  const route=shortestTalentRoute(s.allocated,s.classId,'pob-22627');
  assert.equal(route.length,2);
  assert.equal(passivePoints(s),2);

  assert.ok(perform(s,'allocate',{nodeId:route[0]}).ok);
  assert.equal(passivePoints(s),1);
  const before=structuredClone(s);
  assert.equal(perform(s,'allocate-path',{nodeId:'pob-15868'}).ok,false);
  assert.deepEqual(s,before);

  const routed=characterWithCampaignReward();
  routed.bosses[QUEST_ZONES[1].zone]=1;routed.highestZone=Math.max(routed.highestZone,QUEST_ZONES[1].zone+1);
  routed.level=1;
  assert.ok(perform(routed,'allocate-path',{nodeId:'pob-22627'}).ok);
  assert.equal(passivePoints(routed),0);
  assert.deepEqual(routed.allocated,['start-warrior',...route]);
});

test('cluster jewel allocations share the tree budget and saves validate',()=>{
  const s=characterWithCampaignReward();
  s.level=30;
  const socket=SOCKETS.find(x=>x.acceptsClusterJewel&&x.region==='templar');
  assert.ok(perform(s,'allocate-path',{nodeId:socket.nodeId}).ok);
  s.jewelBag=[{id:'qc1',kind:'cluster',size:'small',nodes:3,sockets:0,enchant:'affliction_maximum_life',level:50,rarity:'rare',affixes:[],name:'小型星团珠宝'}];
  assert.ok(perform(s,'jewel',{branch:socket.branch,id:'qc1'}).ok);
  const points=passivePoints(s);
  assert.ok(perform(s,'cluster',{branch:socket.branch,index:0}).ok);
  assert.equal(passivePoints(s),points-1);
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(restored.clusterAlloc,s.clusterAlloc);
  const forged=structuredClone(s);
  forged.clusterAlloc={[socket.branch]:[2]};
  assert.throws(()=>deserializeGame(serializeGame(forged)),/星团天赋数据无效/);
});

test('quest-funded allocations round-trip and over-budget saves are rejected',()=>{
  const s=characterWithCampaignReward();
  s.bosses[QUEST_ZONES[1].zone]=1;s.highestZone=Math.max(s.highestZone,QUEST_ZONES[1].zone+1);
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
  lostReward.bosses[QUEST_ZONES[0].zone]=0;
  assert.throws(()=>deserializeGame(serializeGame(lostReward)),/天赋数据无效/);
});

test('the Act 2 bandit reward and point total survive save-load',()=>{
  const s=characterWithCampaignReward(QUEST_ZONES[2].zone);s.bandit='killAll';
  s.bosses[ACT_FINAL_ZONES[1]]=1;s.highestZone=Math.max(s.highestZone,ACT_FINAL_ZONES[1]+1);
  s.level=1;
  assert.equal(passivePoints(s),2);

  const restored=deserializeGame(serializeGame(s));
  assert.equal(restored.bosses[QUEST_ZONES[2].zone],1);
  assert.equal(passivePoints(restored),2);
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
  pendingBoss(online,QUEST_ZONES[2].zone);online.bosses[ACT_FINAL_ZONES[1]]=1;online.bandit='killAll';
  const offline=structuredClone(online);

  advanceGame(online,.25);
  claimOffline(offline,.25);

  assert.deepEqual(offline,online);
  assert.equal(passivePoints(online),passivePoints(offline));
  assert.equal(passivePoints(online),101);
});
