import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,getStats,perform,claimOffline,serializeGame,deserializeGame,xpForLevel} from '../src/core/engine.mjs';
import {createTestGame as createGame} from './helpers.mjs';
import {experienceSafeRange,experienceMultiplier,experienceRewards,generateMap} from '../src/core/systems.mjs';
import {monsterBaseExperience} from '../src/data/monster-data.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function mapFixture(playerLevel,tier=1){
  const s=createGame('ranger',719);s.level=playerLevel;s.highestZone=s.bosses.length-1;s.zoneId=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;s.mapGiftClaimed=true;
  equipGemAttributes(s);
  prepareSupportSockets(s);
  s.activeMap={item:generateMap(s,tier),kills:0,portals:6};s.running=true;s.playerHp=getStats(s).maxHp;
  return s;
}
function kill(s,isBoss=false){s.enemy={name:'经验测试目标',hp:0,maxHp:1,damage:0,interval:10,isBoss};s.attackTimer=2;advanceGame(s,.25);}

test('experience safe band is inclusive and excess level gaps decay in both directions',()=>{
  for(const level of [1,16,50,68,80,90,100]){
    const safe=experienceSafeRange(level);assert.equal(safe,3+Math.floor(level/16));
    for(let area=Math.max(1,level-safe);area<=Math.min(70,level+safe);area++)
      assert.equal(experienceMultiplier(level,area),level>=95
        ? Math.max(.01,1/((1+.1*(level-94))*({95:1.065,96:1.115,97:1.187,98:1.2825,99:1.4}[level]||1))) : 1);
    if(level-safe>1&&level<90)assert.ok(experienceMultiplier(level,level-safe-1)<experienceMultiplier(level,level));
  }
  assert.equal(experienceMultiplier(100,68),.01);assert.equal(experienceMultiplier(1,98),.01);
  assert.ok(Math.abs(experienceMultiplier(24,19)-.9504)<.001);assert.ok(Math.abs(experienceMultiplier(24,17)-.5245)<.001);
});
test('all legal level pairs have bounded finite XP and progressively worse excess gaps',()=>{
  for(let player=1;player<=100;player++){
    for(let area=1;area<=100;area++){const value=experienceMultiplier(player,area);assert.ok(Number.isFinite(value)&&value>=.01&&value<=1);}
    for(let area=player-1;area>1;area--)assert.ok(experienceMultiplier(player,area-1)<=experienceMultiplier(player,area));
    for(let area=player+1;area<100;area++)assert.ok(experienceMultiplier(player,area+1)<=experienceMultiplier(player,area));
  }
});
test('actual ordinary and boss kills award the shared preview XP to character and linked gems',()=>{
  for(const [level,tier]of [[68,1],[80,1],[90,1],[100,1],[100,8],[100,16]])for(const isBoss of [false,true]){
    const s=mapFixture(level,tier);perform(s,'support',{id:'added-fire'});const expected=experienceRewards(s);
    const xp=isBoss?expected.boss:expected.normal;kill(s,isBoss);
    assert.equal(s.xp,xp);assert.equal(s.gems['added-fire'].xp,s.gems.split.xp);assert.ok(s.gems.split.level>1||s.gems.split.xp===xp);assert.equal(s.kills,1);
  }
  assert.equal(experienceRewards(mapFixture(100,1)).normal,21); // monster XP 1/5 (2026-12-28)
  assert.equal(experienceRewards(mapFixture(100,16)).normal,83);
});
test('map quantity and rift rewards apply exactly once and linked gems share the penalized XP',()=>{
  const s=mapFixture(100,16);s.activeMap.item.quality=20;s.mapCompletions=Array(16).fill(true);
  const reward=experienceRewards(s);assert.equal(reward.reward,1.07);assert.equal(reward.normal,88);assert.equal(reward.boss,354);
  perform(s,'support',{id:'precision'});perform(s,'support',{id:'guard'});kill(s);
  assert.equal(s.xp,88);assert.equal(s.gems.split.xp,88);assert.equal(s.gems.precision.xp,88);assert.equal(s.gems.guard.xp,88);
  s.activeMap=null;s.riftTier=10;const rift=experienceRewards(s);assert.equal(rift.reward,2);
  s.riftTier=0;assert.equal(rift.normal,Math.round(monsterBaseExperience(67)*2*experienceMultiplier(100,67)*.2));
});
test('rounding does not invent a one-XP floor and zero-XP kills still drop loot and refill flasks',()=>{
  const s=mapFixture(100);s.activeMap=null;s.zoneId=0;s.flaskCharges=0;perform(s,'support',{id:'added-fire'});
  const rewards=experienceRewards(s);assert.equal(rewards.normal,0);kill(s,true);
  // A boss has its own base reward before rounding: coast boss still grants zero.
  assert.equal(s.xp,0);assert.equal(s.gems.split.xp,0);assert.equal(s.gems['added-fire'].xp,0);assert.equal(s.flaskCharges,4);assert.equal('gold' in s,false);
  for(let i=0;i<400;i++)kill(s,true);assert.ok(s.inventory.length>9);assert.equal(s.xp,0);
});
test('level-gap previews update after leveling and do not mutate saves, maps or RNG',()=>{
  const s=mapFixture(80,1),before=structuredClone(s),first=experienceRewards(s);assert.deepEqual(s,before);
  s.level=90;const next=experienceRewards(s);assert.ok(next.normal<first.normal);assert.ok(next.multiplier<first.multiplier);
  const snapshot=serializeGame(s),restored=deserializeGame(snapshot);assert.equal(restored.level,s.level);assert.equal(restored.xp,s.xp);assert.deepEqual(restored.gems,s.gems);assert.deepEqual(restored.activeMap,s.activeMap);
});
test('leveling across a safe-range boundary immediately changes the next real kill reward',()=>{
  const s=mapFixture(79,1),previous=experienceRewards(s);s.xp=xpForLevel(79)-1;kill(s);assert.equal(s.level,80);
  const next=experienceRewards(s),before=s.xp;assert.notEqual(next.multiplier,previous.multiplier);kill(s);assert.equal(s.xp-before,next.normal);assert.equal(next.safeRange,8);
});
test('map monsters keep fixed stats when the character level changes',()=>{
  const a=mapFixture(68,8),b=mapFixture(100,8);advanceGame(a,.25);advanceGame(b,.25);
  for(const key of ['maxHp','damage','interval'])assert.equal(a.enemy[key],b.enemy[key]);
  assert.equal(a.activeMap.item.level,82);assert.equal(b.activeMap.item.level,82);assert.notEqual(experienceRewards(a).multiplier,experienceRewards(b).multiplier);
});
test('penalized skill and character XP stay identical across online and offline map combat',()=>{
  const a=mapFixture(90,1);a.autoMaps=true;assert.ok(perform(a,'support',{id:'haste'}).ok);const b=structuredClone(a),c=structuredClone(a);
  advanceGame(a,600);for(let i=0;i<2400;i++)advanceGame(b,.25);claimOffline(c,600);
  assert.deepEqual(a,b);assert.deepEqual(a,c);assert.ok(a.kills>0);assert.ok(a.gems.split.xp>0);
});
