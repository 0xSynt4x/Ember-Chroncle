import test from 'node:test';
import assert from 'node:assert/strict';
import {awaken,guardFoe,tickFoe} from '../src/combat/foe-rules.mjs';
import {enemyDefense,outgoing} from '../src/combat/defense.mjs';
import {createGame,advanceGame,claimOffline,serializeGame,deserializeGame,perform,getStats} from '../src/core/engine.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';

function target(index){
  const s={riftTier:10,kills:25+index,enemy:{hp:1000,maxHp:1000,isBoss:false}};
  awaken(s);return s.enemy;
}
test('终局盾与再生均有限，格挡不影响持续伤害',()=>{
  const shield=target(2),regen=target(3),block=target(4);
  assert.equal(guardFoe(shield,90,true),0);assert.equal(guardFoe(shield,60,false),30);
  regen.hp=200;for(let i=0;i<100;i++)tickFoe(regen);assert.equal(regen.hp,300);
  assert.deepEqual([false,false,true,false,false].map(dot=>guardFoe(block,80,dot)),[80,80,80,40,80]);
});
test('碎甲、抗性、弱点按伤害类型计算，不放大无关通道',()=>{
  const s={zoneId:0},armor=target(0),resist=target(1);
  assert.equal(enemyDefense(s,armor).physicalReduction,.25);
  assert.equal(enemyDefense({counter:'crush'},armor).physicalReduction,.125);
  assert.equal(enemyDefense(s,resist).resistance.chaos,.2);
  assert.equal(outgoing(s,resist,100,{cold:1}),80);
  assert.equal(outgoing(s,resist,100,null,'ignite'),108);
  assert.equal(outgoing(s,resist,100,{cold:1,fire:1}),94);
});
test('同种子削暴降低暴击伤害，限吸只减实际偷取，不降低伤害',()=>{
  const original=createGame('witch',931);original.level=90;grantMechanicTalent(original,'siphon');original.running=true;original.autoFlask=false;
  function run(index,seed){
    const s=structuredClone(original);s.seed=seed;s.enemy={...target(index),interval:10,damage:0,actions:0,ailments:[],hp:1e6,maxHp:1e6};
    s.playerHp=50;
    const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
    gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
    for(let i=0;i<12&&!s.lastHit;i++)advanceGame(s,.25);
    return s;
  }
  let hit=false;
  for(let seed=1;seed<500;seed++){
    const control=run(4,seed);if(!control.lastHit?.crit)continue;
    const crit=run(19,seed),drain=run(34,seed); hit=true; // 三组均为混沌弱点，排除火焰增伤干扰。
    assert.ok(crit.lastHit.amount<control.lastHit.amount);assert.equal(drain.lastHit.amount,control.lastHit.amount);
    assert.ok(control.lifeLog.lifeLeech>0);assert.ok(Math.abs(drain.lifeLog.lifeLeech*2-control.lifeLog.lifeLeech)<1e-7);break;
  }assert.ok(hit);
});
test('高层实战存读后一小时对照',()=>{
  const s=createGame('witch',931);s.level=100;s.bosses.fill(1);s.highestZone=s.zoneId=11;s.riftTier=10;s.running=true;
  advanceGame(s,.25);const a=deserializeGame(serializeGame(s)),b=structuredClone(a);
  advanceGame(a,3600);claimOffline(b,3600);assert.deepEqual(a,b);assert.ok(a.kills||a.deaths);
});
