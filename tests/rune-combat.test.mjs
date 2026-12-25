import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';

// mechanic-rune-* 自创符阵辅助已删（符阵 defer）：整文件 skip，待原版陷阱/地雷来源接线后重写。
const SKIP='mechanic-rune-* 已删，符阵系统无来源（defer）';
const reload=s=>deserializeGame(serializeGame(s));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function source(s,id){return grantMechanicGem(s,'rune',id);}
function encounter(id){
  const s=createGame('ranger',732);s.running=true;s.autoFlask=false;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10});
  s.stunTimer=10;
  source(s,id);
  return s;
}
function checkHit(s,ratio){
  const {hp}=s.enemy,{hits,damage}=s.runes,r=getStats(s);
  const expected=outgoing(s,s.enemy,r.triggerBase*ratio,r.damageParts,undefined,r);
  assert.ok(expected>0);
  advanceGame(s,.25);
  assert.equal(s.runes.hits,hits+1);
  near(hp-s.enemy.hp,expected);near(s.runes.damage-damage,expected);
}

test('rune mode is absent without a source and is derived as soon as one is linked',{skip:SKIP},()=>{
  const s=createGame('ranger',732);s.running=true;advanceGame(s,.25);
  assert.equal(s.runes.mode,'off');assert.equal(s.runes.hits,0);
  assert.equal(perform(s,'rune',{id:'trap'}).ok,false);
  advanceGame(s,.5);assert.equal(s.runes.hits,0);
  source(s,'trap');assert.equal(s.runes.mode,'trap');
  advanceGame(s,.5);assert.equal(s.runes.hits,1);
});

test('traps spend one every half second, with no banked refill time at full stock',{skip:SKIP},()=>{
  const s=encounter('trap');
  advanceGame(s,.25);assert.equal(s.runes.stock,3);assert.equal(s.runes.regen,0);
  for(let stock=2;stock>=0;stock--){
    checkHit(s,.45);assert.equal(s.runes.stock,stock);
    advanceGame(s,.25);assert.equal(s.runes.hits,3-stock);
  }
  assert.equal(s.runes.stock,0);assert.equal(s.runes.regen,1.25);
  advanceGame(s,.25);assert.equal(s.runes.stock,1);assert.equal(s.runes.regen,0);
  assert.equal(s.runes.hits,3);
  checkHit(s,.45);assert.equal(s.runes.stock,0);
  advanceGame(s,1.25);assert.equal(s.runes.hits,4);
  checkHit(s,.45);assert.equal(s.runes.chains,0);
});

test('three placements arm a chain; each quarter second releases one hit without placing more',{skip:SKIP},()=>{
  const s=encounter('mine');
  for(let i=1;i<=2;i++){
    advanceGame(s,.5);assert.equal(s.enemy.rune.placed,i);assert.equal(s.runes.stock,3-i);
  }
  advanceGame(s,.5);assert.equal(s.runes.hits,0);assert.equal(s.enemy.rune.remaining,3);
  for(const [i,ratio] of [.40,.65,.90].entries()){
    checkHit(s,ratio);assert.equal(s.enemy.rune.remaining,2-i);
  }
  assert.equal(s.runes.chains,1);assert.equal(s.runes.stock,1);assert.equal(s.enemy.rune.placed,0);
  advanceGame(s,.25);assert.equal(s.runes.stock,1);
  advanceGame(s,.25);assert.equal(s.enemy.rune.placed,1);assert.equal(s.runes.stock,0);
});

for(const id of ['trap','mine']){
  test(`${id} spends no mana and does not count as a main action or fire follow-ups`,{skip:SKIP},()=>{
    const s=encounter(id);
    for(const key of ['attack','spent']){
      grantMechanicGem(s,'trigger',key);
      assert.ok(s.triggers.active.includes(key));
    }
    s.mana=getStats(s).manaCap/2;const start=s.mana;
    advanceGame(s,2.25);
    assert.ok(s.runes.hits>0);assert.equal(s.actionCount,0);assert.equal(s.enemy.actions,0);
    near(s.mana,Math.min(getStats(s).manaCap,start+2.25*getStats(s).manaRegen));
    assert.equal(s.triggers.counts.attack??0,0);assert.equal(s.triggers.counts.spent??0,0);
  });

  test(`${id} offline simulation matches live combat through multiple enemies`,{skip:SKIP},()=>{
    const live=createGame('ranger',732);source(live,id);live.running=true;
    if(id==='mine'){
      live.stunTimer=120;
      advanceGame(live,.25);
      Object.assign(live.enemy,{hp:100,maxHp:100,damage:0,interval:10});
    }
    const away=structuredClone(live);
    for(let i=0;i<240;i++)advanceGame(live,.25);
    claimOffline(away,60);
    assert.ok(live.kills>1&&live.runes.damage>0);
    for(const key of ['runes','enemy','kills','elapsed','seed','mana','actionCount','playerHp'])
      assert.deepEqual(away[key],live[key],key);
  });
}

test('陷阱和地雷伤害各自生效，连爆中途读档后按每段伤害结算',{skip:SKIP},()=>{
  const s=encounter('trap');s.level=60;
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-36877'}).ok);
  near(getStats(s).trapPct,.12);
  advanceGame(s,.25);checkHit(s,.45*1.12);
  assert.ok(perform(s,'support',{id:'mechanic-rune-trap'}).ok);
  source(s,'mine');
  assert.equal(s.runes.mode,'mine');
  advanceGame(s,1.75);assert.equal(s.enemy.rune.remaining,3);
  checkHit(s,.4);
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-17849'}).ok);
  near(getStats(s).minePct,.12);
  s.stunTimer=0;
  const restored=reload(s);
  assert.deepEqual(restored.runes,s.runes);
  assert.deepEqual(restored.enemy.rune,s.enemy.rune);
  restored.stunTimer=4;
  checkHit(restored,.65*1.12);checkHit(restored,.9*1.12);
});

test('a deployed mine chain keeps its mine mode after the source disappears and does not start another chain',{skip:SKIP},()=>{
  const s=encounter('mine');advanceGame(s,1.5);
  assert.equal(s.enemy.rune.remaining,3);
  assert.equal(s.enemy.rune.mode,'mine');
  s.stunTimer=0;s.attackTimer=10;s.enemyTimer=0;
  assert.ok(perform(s,'support',{id:'mechanic-rune-mine'}).ok);
  assert.equal(getStats(s).mechanicAccess.runes.active,'off');
  assert.equal(s.enemy.rune.mode,'mine');
  const away=reload(s),online=structuredClone(s);
  assert.equal(away.enemy.rune.mode,'mine');

  const expected=[.40,.65,.90].reduce((sum,ratio)=>sum+outgoing(s,s.enemy,getStats(s).triggerBase*ratio*(1+(getStats(s).minePct||0)),getStats(s).damageParts,undefined,getStats(s)),0);
  const startHits=s.runes.hits,startDamage=s.runes.damage;
  for(let i=0;i<4;i++)advanceGame(s,.25);
  assert.equal(s.runes.hits,startHits+3);
  near(s.runes.damage-startDamage,expected);
  assert.equal(s.enemy.rune,undefined,'completed pending sequence is removed from the encounter');
  const doneHits=s.runes.hits;advanceGame(s,1);assert.equal(s.runes.hits,doneHits);

  claimOffline(away,2);
  for(let i=0;i<4;i++)advanceGame(online,.25);
  advanceGame(online,1);
  assert.deepEqual(away.runes,online.runes);assert.deepEqual(away.enemy,online.enemy);
});

test('saving and pausing mid-chain freezes the next release and the shared recharge clock',{skip:SKIP},()=>{
  const s=encounter('mine');advanceGame(s,1.75);s.running=false;s.stunTimer=0;
  const restored=reload(s);advanceGame(restored,60);claimOffline(restored,60);
  assert.equal(restored.elapsed,s.elapsed);assert.deepEqual(restored.runes,s.runes);
  assert.deepEqual(restored.enemy.rune,s.enemy.rune);
  restored.running=true;restored.stunTimer=2;
  checkHit(restored,.65);checkHit(restored,.90);
});

test('a lethal first release records actual damage once, skips kill triggers and loses the tail on respawn',{skip:SKIP},()=>{
  const s=encounter('mine');grantMechanicGem(s,'trigger','kill');assert.ok(s.triggers.active.includes('kill'));
  advanceGame(s,1.5);s.enemy.hp=.01;
  advanceGame(s,.25);assert.equal(s.kills,1);assert.equal(s.runes.hits,1);near(s.runes.damage,.01);
  assert.equal(s.triggers.counts.kill??0,0);assert.equal(s.runes.stock,0);
  advanceGame(s,.5);assert.ok(s.enemy);assert.equal(s.kills,1);assert.equal(s.runes.hits,1);
  assert.equal(s.enemy.hp,s.enemy.maxHp);assert.equal(s.enemy.rune.remaining,0);
  assert.equal(s.enemy.rune.placed,1);assert.equal(s.runes.stock,0);
});
