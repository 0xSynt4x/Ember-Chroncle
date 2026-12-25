import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import * as runes from '../src/skills/runes.mjs';
import {runeText} from '../src/ui/rune-view.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
function field(mode,bonuses){
  const s=createGame('witch',33);
  grantMechanicGem(s,'rune',mode);
  s.enemy={hp:1e6};
  const stats={...getStats(s),...bonuses};
  s.runes.stock=runes.runeCapacity(mode,stats);
  const step=(steps=1)=>{
    for(let i=0;i<steps;i++){
      s.elapsed+=.25;
      runes.tickRunes(s,stats,()=>{});
    }
  };
  return {s,stats,step};
}

test.skip('陷阱投掷和回复保留余量，额外储量随返还收窄',()=>{
  const {s,stats,step}=field('trap',{trapLimit:2,trapThrowSpeed:.2,trapCooldownRecovery:.1});
  assert.equal(s.runes.stock,5);
  assert.match(runeText(s,stats),/5\/5/);
  step(5);
  assert.equal(s.runes.hits,3);
  near(s.enemy.rune.timer,0);
  near(s.runes.regen,.825);
  step(3);
  near(s.runes.regen,.15);
  s.runes.stock=4;
  stats.trapLimit=0;
  assert.throws(()=>runes.validateRuneLimits(s,stats),/符阵/);
  runes.syncRunes(s,stats);
  assert.equal(s.runes.stock,3);
  assert.equal(s.runes.regen,0);
});

test.skip('高速地雷连锁在同一战斗步按顺序引爆多次，目标死亡立即结束',()=>{
  const {s,stats,step}=field('mine',{mineLimit:3,mineThrowSpeed:.2,mineDetonationSpeed:.5,novaFinale:true});
  step(5);
  assert.equal(s.enemy.rune.remaining,3);
  assert.equal(s.runes.stock,3);
  step();
  const copy=structuredClone(s);
  assert.equal(s.runes.hits,1);
  step();
  assert.equal(s.runes.hits,3);
  near(s.runes.damage,stats.triggerBase*(.4*.5+.65*.5+.9*3));
  copy.enemy.hp=.01;
  const recorded=[];
  runes.tickRunes(copy,stats,(_,type,amount)=>recorded.push([type,amount]));
  assert.deepEqual(recorded,[['direct',.01]]);
  assert.equal(copy.enemy.runeKill,true);
});

test.skip('20% 地雷引爆加速会缩短下一批连锁，布置余量跨连锁保留',()=>{
  const {s,step}=field('mine',{mineLimit:3,mineThrowSpeed:.05,mineDetonationSpeed:.2});
  step(6+3);
  assert.equal(s.runes.hits,3);
  step(6+2);
  assert.equal(s.runes.hits,6);
  near(s.enemy.rune.timer,.15);
});

test.skip('关闭再开启符阵不能补回已消耗的额外储量',()=>{
  const {s,step}=field('mine',{});
  const source=s.supports.find(id=>id.includes('rune-mine'));
  step(2);
  assert.equal(s.runes.stock,2);
  assert.ok(perform(s,'support',{id:source}).ok);
  assert.equal(s.runes.mode,'off');
  assert.ok(perform(s,'support',{id:source}).ok);
  assert.equal(s.runes.mode,'mine');
  assert.equal(s.runes.stock,2);
  assert.equal(s.enemy.rune,undefined);
  s.runes.stock=0;
  assert.ok(perform(s,'support',{id:source}).ok);
  assert.equal(s.runes.mode,'off');
  assert.equal(s.runes.stock,0);
  assert.ok(perform(s,'support',{id:source}).ok);
  assert.equal(s.runes.mode,'mine');
  assert.equal(s.runes.stock,0);
});

for(const [mode,nodes] of [['mine',[9055,21602]],['trap',[7136,59556,39814]]]){
  test.skip(`${mode} 真实天赋的布置与回复进度在读档后离线续算`,()=>{
    const live=createGame('shadow',42);
    live.level=90;
    for(const id of nodes){
      const result=perform(live,'allocate-path',{nodeId:`pob-${id}`});
      assert.ok(result.ok,result.message);
    }
    assert.ok(perform(live,'skill',{skillId:'fireball'}).ok);
    grantMechanicGem(live,'rune',mode);
    assert.equal(live.runes.mode,mode);
    live.running=true;
    advanceGame(live,.25);
    Object.assign(live.enemy,{hp:1e6,maxHp:1e6,interval:10});
    advanceGame(live,1.5);
    if(mode==='mine'){
      assert.equal(live.runes.hits,1);
      assert.equal(live.enemy.rune.remaining,2);
      assert.ok(live.enemy.rune.detonation>0&&live.enemy.rune.paused>0);
    }else{
      assert.ok(!Number.isInteger(live.runes.regen*4));
    }
    const away=deserializeGame(serializeGame(live));
    assert.deepEqual(away.enemy.rune,live.enemy.rune);
    for(let i=0;i<120;i++)advanceGame(live,.25);
    claimOffline(away,30);
    for(const key of ['runes','enemy','kills','seed','elapsed'])assert.deepEqual(away[key],live[key],key);
  });
}
