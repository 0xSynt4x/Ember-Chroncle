import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {AILMENT_RULES} from '../src/combat/ailment-rules.mjs';
import {outgoing,incoming,enemyDefense} from '../src/combat/defense.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function source(s,id){
  const gem=grantMechanicGem(s,'mark',id);
  if(id==='puncture')assert.equal(perform(s,'mark',{id}).ok,true,id);
  return gem;
}
function mainRuntime(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(s,active.instance.id);
}
test('marks alter only their intended channels and stack with existing defenses',()=>{
  const s=target();s.zoneId=9;const e=s.enemy,stats=getStats(s);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
  const normal=enemyDefense(s,e).physicalReduction,hit=incoming(s,stats,100,false,false);
  const chaos=outgoing(s,e,100,null,'poison'),fire=outgoing(s,e,100,null,'ignite');
  for(const id of ['armorBreak','weaken','wither','brittle']){
    const isolated=target();isolated.zoneId=9;source(isolated,id);casts(isolated,12);
    const a=isolated.enemy.marks.find(mark=>mark.kind===id),power=a.strength*a.stacks;
    const e=isolated.enemy,stats=getStats(isolated);
    close(enemyDefense(isolated,e).physicalReduction,normal*(id==='armorBreak'?1-power:1));
    close(incoming(isolated,stats,100,false,false),hit*(id==='weaken'?1-power:1));
    close(outgoing(isolated,e,100,null,'poison'),chaos*(id==='wither'?1+power:1));
    close(outgoing(isolated,e,100,null,'ignite'),fire);
    close(outgoing(isolated,e,100,{fire:1}),fire*(id==='brittle'?1+power:1));
  }
});
test('a kill passes one layer only once, survives reload and cannot carry to another zone',()=>{
  const s=target();source(s,'burn');
  for(let i=0;i<32&&!s.enemy.marks?.some(mark=>mark.kind==='burn');i++)casts(s,1);
  assert.ok(s.enemy.marks?.some(mark=>mark.kind==='burn'));
  s.enemy.interval=10;s.enemy.hp=.01;
  s.running=true;s.attackTimer=0;advanceGame(s,.25);assert.equal(s.enemy,null);assert.equal(s.markCarry.mark.stacks,1);
  const next=deserializeGame(serializeGame(s));advanceGame(next,.25);
  const a=next.enemy.marks[0];assert.equal(a.remaining,1.75);assert.ok(a.inherited);
  next.enemy.hp=.001;advanceGame(next,.25);assert.equal(next.enemy,null);assert.equal(next.markCarry,null);
  s.highestZone=1;perform(s,'zone',{zoneId:1});advanceGame(s,.25);assert.ok(!s.enemy.marks?.length);
});
test('reject mismatched kinds, invalid stack counts and invented damaging status',()=>{
  const s=target(true);source(s,'weaken');casts(s,10);s.enemy.interval=10;
  for(const patch of [{kind:'burn'},{stacks:4},{rate:20},{remaining:100},{strength:1}]){
    const bad=structuredClone(s);Object.assign(bad.enemy.marks[0],patch);
    assert.throws(()=>deserializeGame(serializeGame(bad)),/刻印/);
  }
});
function target(isBoss=false){
  const s=createGame('witch',732);
  s.running=true;
  advanceGame(s,.25);
  s.running=false;
  Object.assign(s.enemy,{isBoss,hp:1e8,maxHp:1e8,interval:10});
  return s;
}
// Keep the seeded combat rolls; only shorten the wait between casts and refill mana.
function casts(s,count){
  const {interval,manaCap}=getStats(s);
  s.running=true;
  for(let i=0;i<count;i++){
    mainRuntime(s).actionTimer=interval;s.mana=manaCap;
    advanceGame(s,.25);
  }
  s.running=false;
}

for(const [id,rule] of Object.entries(AILMENT_RULES)){
  if(id==='puncture')continue; // Impales store physical hit damage in independent layers.
  test(`${id}: real witch hits trigger only the selected mark and respect normal and boss caps`,()=>{
    for(const boss of [false,true]){
      const s=target(boss),cap=boss?rule.bossStacks:rule.maxStacks;
      source(s,id);
      let peak=0;
      for(let i=0;i<32;i++){
        casts(s,1);
        const marks=s.enemy.marks;
        if(!marks?.length)continue;
        assert.equal(marks.length,1);
        const a=marks[0];
        assert.equal(a.kind,id);
        assert.equal(a.strength,rule.strength);
        assert.ok(a.remaining>0&&a.remaining<=rule.duration);
        assert.ok(Number.isInteger(a.stacks)&&a.stacks>0&&a.stacks<=cap);
        peak=Math.max(peak,a.stacks);
      }
      assert.equal(peak,cap,boss?'boss':'normal');
    }
  });
}

test('different mark supports run together; removing one source stops refresh but lets its current effect expire',()=>{
  const s=target();
  const burn=source(s,'burn');source(s,'armorBreak');casts(s,12);
  assert.deepEqual(new Set(s.enemy.marks.map(mark=>mark.kind)),new Set(['burn','armorBreak']));
  const oldBurn=s.enemy.marks.find(mark=>mark.kind==='burn'),deadline=s.elapsed+oldBurn.remaining;
  assert.ok(perform(s,'support',{id:burn}).ok);
  assert.deepEqual(getStats(s).mechanicAccess.markOrder,['armorBreak']);
  casts(s,1);
  const retained=s.enemy.marks.find(mark=>mark.kind==='burn');
  assert.ok(retained);assert.ok(retained.remaining<=oldBurn.remaining);
  for(let i=0;i<40&&s.elapsed<deadline+.25;i++)casts(s,1);
  assert.equal(s.enemy.marks.some(mark=>mark.kind==='burn'),false);
  assert.ok(s.enemy.marks.some(mark=>mark.kind==='armorBreak'));
});

test('puncture remains an explicit configuration; automatic marks and target effects survive reload',()=>{
  const s=target();source(s,'wither');source(s,'puncture');
  assert.equal(s.mark,'puncture');casts(s,12);
  s.enemy.hp=s.enemy.maxHp;
  assert.ok(s.enemy.marks.some(mark=>mark.kind==='wither'));
  const restored=deserializeGame(serializeGame(s));
  assert.equal(restored.mark,'puncture');
  assert.deepEqual(getStats(restored).mechanicAccess.markOrder,['wither']);
  assert.deepEqual(restored.enemy.marks,s.enemy.marks);
});

test('pause freezes marks; offline burn ticks and expires on the same clock as online',()=>{
  const s=target();source(s,'burn');casts(s,12);
  const before=structuredClone(s.enemy.marks);
  assert.equal(before[0].kind,'burn');
  advanceGame(s,10);claimOffline(s,10);
  assert.deepEqual(s.enemy.marks,before);
  // Isolate burn from native ignite and prevent fresh hits from refreshing it.
  s.enemy.ailments=[];s.stunTimer=10;s.running=true;
  const offline=structuredClone(s),hp=s.enemy.hp;
  advanceGame(s,.25);claimOffline(offline,.25);
  assert.ok(s.enemy.hp<hp);
  assert.equal(s.enemy.marks[0].remaining,before[0].remaining-.25);
  assert.deepEqual(offline.enemy,s.enemy);
  advanceGame(s,5);claimOffline(offline,5);
  assert.deepEqual(s.enemy.marks??[],[]);
  assert.deepEqual(offline.enemy,s.enemy);
});
