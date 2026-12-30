import test from 'node:test';
import assert from 'node:assert/strict';
import {incoming,outgoing,enemyDefense,ENEMY_BASE_DEFENSE} from '../src/combat/defense.mjs';
import {mitigationText,defenseView} from '../src/ui/defense-view.mjs';
import {createGame,perform,advanceGame,deserializeGame,serializeGame,getStats} from '../src/core/engine.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

// 怪物数值对齐 3.19 后：基础击中为物理，元素/混沌只来自怪物词缀转换
// 与附加（enemyExtraAs）；区域元素轮转已不存在。各通道互不串扰。
test('physical base, extra-as channels, block and chaos immunity stay separate',()=>{
  const s=createGame('witch',10),r={reduction:.2,fireResistance:.5,coldResistance:.1,lightningResistance:.6,chaosResistance:.25};
  close(incoming(s,r,100,false,false),80);
  s.zoneId=1;close(incoming(s,r,100,false,false),80);
  close(incoming(s,{...r,enemyExtraAs:{fire:.5}},100,false,false),80+25);
  close(incoming(s,{...r,enemyExtraAs:{chaos:.4}},100,false,false),80+30);
  close(incoming(s,{...r,enemyExtraAs:{chaos:.4},chaosImmune:true},100,false,false),80);
  close(incoming(s,r,100,true,false),0);
  close(incoming(s,r,100,false,true),80);
});

// 敌人基础抗性按 3.19 对齐口径：普通怪 0；剧情首领 1–5 章 15/7、
// 6–10 章 30/20；地图首领 40/25（bossResistance）。
test('enemy base defence does not scale with zone, rift tier or map tier',()=>{
  const s=createGame('warrior',5);
  for(const zoneId of [0,1,5,11]){
    s.zoneId=zoneId;
    for(const riftTier of [0,10,30]){
      s.riftTier=riftTier;
      const d=enemyDefense(s,{hp:1,maxHp:1,ailments:[]},{});
      assert.deepEqual(d.resistance,{fire:0,cold:0,lightning:0,chaos:0});
      assert.equal(d.physicalReduction,0);
    }
  }
  s.activeMap={item:{tier:16,layout:2}};
  const mapped=enemyDefense(s,{hp:1,maxHp:1,ailments:[]},{});
  assert.deepEqual(mapped.resistance,{fire:0,cold:0,lightning:0,chaos:0});
  assert.equal(mapped.physicalReduction,0);
});

test('boss base resistance follows act bands and map 40/25, monster mods stack',()=>{
  const s=createGame('warrior',5);s.zoneId=s.bosses.length-1;s.riftTier=30;
  const boss=enemyDefense(s,{hp:1,maxHp:1,isBoss:true,act:10,ailments:[]},{});
  assert.deepEqual(boss.resistance,{fire:.3,cold:.3,lightning:.3,chaos:.2});
  const early=enemyDefense(s,{hp:1,maxHp:1,isBoss:true,act:3,ailments:[]},{});
  assert.deepEqual(early.resistance,{fire:.15,cold:.15,lightning:.15,chaos:.07});
  const mapBoss=enemyDefense(s,{hp:1,maxHp:1,isBoss:true,act:10,inMap:true,ailments:[]},{});
  assert.deepEqual(mapBoss.resistance,{fire:.4,cold:.4,lightning:.4,chaos:.25});
  assert.equal(boss.physicalReduction,0);
  assert.equal(ENEMY_BASE_DEFENSE.boss.fire,.4);
  const modded=enemyDefense(s,{hp:1,maxHp:1,ailments:[],monsterMods:['flameweaver','frostweaver','stormweaver','chaosweaver','steel-infused']},{});
  close(modded.resistance.fire,.5);close(modded.resistance.cold,.5);
  close(modded.resistance.lightning,.5);close(modded.resistance.chaos,.4);
  close(modded.physicalReduction,.3); // 钢铁灌注 3.19 额外物理减伤 30%
  // Mixed hit against a boss: physical unreduced, fire at 40%.
  close(outgoing(s,{hp:1,maxHp:1,isBoss:true,inMap:true,ailments:[],startedAt:0},100,{physical:.75,fire:.25}),75+15);
  close(outgoing(s,{hp:1,maxHp:1,isBoss:true,inMap:true,ailments:[],startedAt:0},100,null,'ignite'),60);
});

test('invented tactic/mark/trigger/rune/legacy-curse state is gone',()=>{
  const s=createGame('witch',1);
  for(const key of ['counter','mark','markCarry','triggers','runes','curses'])
    assert.equal(key in s,false,key);
  assert.equal(perform(s,'counter',{id:'pierce'}).ok,false);
  assert.equal(perform(s,'mark',{id:'puncture'}).ok,false);
  s.running=true;advanceGame(s,5);
  const reloaded=deserializeGame(serializeGame(s));
  for(const key of ['counter','mark','markCarry','triggers','runes','curses'])
    assert.equal(key in reloaded,false,key);
  const view=defenseView(s,getStats(s));
  assert.doesNotMatch(view,/透锋|揭弱|碎甲|data-action="counter"/);
  assert.match(mitigationText({lastHit:{raw:10,mitigated:11.5,amount:1}}),/增伤 15%.*实际扣血 1/);
});
