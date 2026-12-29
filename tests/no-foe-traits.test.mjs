import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {enemyDefense,outgoing} from '../src/combat/defense.mjs';

// 自创敌人特性机制已删除（用户拍板按原版）：高层裂隙/高阶地图的敌人
// 不再带特性/弱点/阶段，怪物词缀（魔法/金怪）保留。
function encounter(area,tier,boss=false){
  const s=createGame('ranger',84);
  s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  if(area==='map'){
    const map=generateMap(s,tier);
    s.maps.push(map);
    assert.ok(perform(s,'map-start',{id:map.id}).ok);
    if(boss)s.activeMap.kills=39;
  }else{
    assert.ok(perform(s,'rift',{tier}).ok);
    if(boss)s.zoneKills[11]=9;
  }
  s.running=true;
  advanceGame(s,.25);
  assert.equal(s.enemy.isBoss,boss);
  s.enemy.damage=1;
  return s;
}

for(const [area,tier] of [['rift',10],['rift',30],['map',8],['map',16]]){
  for(const boss of [false,true]){
    test(`${area} ${tier} ${boss?'首领':'普通敌人'}不再带自创特性`,()=>{
      const s=encounter(area,tier,boss);
      assert.equal(s.enemy.foe,undefined);
      // 掉血过 2/3、1/3 也不换阶段/特性
      s.enemy.hp=s.enemy.maxHp*.2;
      advanceGame(s,1);
      if(s.enemy)assert.equal(s.enemy.foe,undefined);
      // 存读不报错且不带 foe 字段
      const reloaded=deserializeGame(serializeGame(s));
      if(reloaded.enemy)assert.equal(reloaded.enemy.foe,undefined);
    });
  }
}

test('伤害结算不再有弱点 ×1.35，怪物词缀抗性仍生效',()=>{
  const s=encounter('map',16);
  const stats=getStats(s);
  s.enemy.monsterMods=[];
  const plain=enemyDefense(s,s.enemy,stats);
  const hit=outgoing(s,s.enemy,1000,{fire:1},undefined,stats);
  const dot=outgoing(s,s.enemy,1000,null,'ignite',stats,undefined,false,0,'fire');
  assert.ok(Math.abs(hit-1000*(1-plain.resistance.fire))<1e-6,`hit ${hit}`);
  assert.ok(Math.abs(dot-1000*(1-plain.resistance.fire))<1e-6,`dot ${dot}`);
  s.enemy.monsterMods=['flame-touched'];
  const modded=enemyDefense(s,s.enemy,stats);
  assert.ok(Math.abs(modded.resistance.fire-plain.resistance.fire-.3)<1e-9);
});

test('策略不再提供首领阶段条件',()=>{
  const s=createGame('witch',732);
  const result=perform(s,'strategy',{enabled:true,rules:[{when:'phase',value:1,action:'flask',id:''}]});
  assert.equal(result.ok,false);
});
