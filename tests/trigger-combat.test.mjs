import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,baseDefinition} from '../src/items/item-bases.mjs';
import {applyPobUnique,POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {trigger} from '../src/skills/triggers.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {grantMechanicGem,grantMechanicTalent} from './mechanic-sources.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// mechanic-trigger-* 自创触发辅助已删：旧触发系统无来源，整文件除存档校验外 skip；
// 原版触发辅助（暴击施放等）由 trigger-totem-supports.test.mjs 覆盖。
const SKIP='mechanic-trigger-* 已删，旧触发系统无来源';
function attach(s,id){return grantMechanicGem(s,'trigger',id);}
function encounter(cls,...ids){
  const s=createGame(cls,732);
  s.level=100;
  for(const id of ids)attach(s,id);
  s.autoFlask=false;s.running=true;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10});
  return s;
}
function mainRuntime(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(s,active.instance.id);
}
function strike(s,seed=1){
  s.seed=seed;mainRuntime(s).actionTimer=getStats(s).interval;
  advanceGame(s,.25);
}
const count=(s,id)=>s.triggers.counts[id]??0;

test('triggered killing blow credits exactly one kill but cannot fire a kill trigger',{skip:SKIP},()=>{
  const s=encounter('witch','period','kill');s.elapsed=2.75;s.enemy.hp=.01;s.playerHp=30;
  advanceGame(s,.25);assert.equal(s.kills,1);assert.equal(count(s,'period'),1);assert.equal(count(s,'kill'),0);
  assert.equal(s.combatTelemetry.at(-1).direct,.01);
});
test('forged skills, cooldowns, counts and duplicate selections fail validation',()=>{
  for(const patch of [{ready:{crit:100}},{counts:{crit:-1}},{failure:{id:'crit',at:0,reason:'bad'}}]){
    const s=createGame('witch',42);Object.assign(s.triggers,patch);
    assert.throws(()=>deserializeGame(serializeGame(s)),/触发技能/);
  }
});

test('trigger sources fill two ordered slots automatically and removing one promotes the next source',{skip:SKIP},()=>{
  const s=createGame('ranger',732);
  assert.deepEqual(s.triggers.active,[]);
  attach(s,'attack');attach(s,'crit');attach(s,'spent');
  assert.deepEqual(getStats(s).mechanicAccess.triggerOrder,['attack','crit']);
  assert.deepEqual(getStats(s).mechanicAccess.blockedTriggers,['spent']);
  assert.deepEqual(s.triggers.active,['attack','crit']);
  assert.ok(perform(s,'support',{id:'mechanic-trigger-attack'}).ok);
  assert.deepEqual(getStats(s).mechanicAccess.triggerOrder,['crit','spent']);
  assert.deepEqual(s.triggers.active,['crit','spent']);
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(restored.triggers.active,['crit','spent']);
});

test('attack and critical follow-ups add direct damage without extra main actions',{skip:SKIP},()=>{
  const plain=encounter('ranger'),single=encounter('ranger','attack'),both=encounter('ranger','attack','crit');
  for(const s of [plain,single,both]){
    strike(s);
    assert.equal(s.actionCount,1);assert.equal(s.enemy.actions,1);
  }
  assert.equal(plain.lastHit.crit,true);
  assert.ok(single.enemy.hp<plain.enemy.hp);assert.ok(both.enemy.hp<single.enemy.hp);
  assert.ok(both.mana<single.mana&&single.mana<plain.mana);
  assert.equal(count(both,'attack'),1);assert.equal(count(both,'crit'),1);
  const spell=encounter('witch','attack','crit');
  strike(spell,10000);
  assert.equal(spell.lastHit.crit,false);
  assert.equal(count(spell,'attack'),0);assert.equal(count(spell,'crit'),0);
});

test('trigger costs cannot trigger spent; a paid main skill heals once, an unaffordable one never does',{skip:SKIP},()=>{
  const s=encounter('witch','spent','crit');
  s.playerHp=getStats(s).maxHp/2;
  const control=encounter('witch','crit');control.playerHp=s.playerHp;
  const empty=structuredClone(s);empty.mana=0;
  strike(empty);assert.equal(empty.actionCount,0);assert.equal(count(empty,'spent'),0);
  strike(control);strike(s);
  assert.equal(count(s,'spent'),1);assert.equal(count(s,'crit'),1);
  assert.ok(s.playerHp>control.playerHp);
});

test('a failed critical trigger keeps the main hit and consumes neither cooldown nor extra mana',{skip:SKIP},()=>{
  const s=encounter('witch','crit'),plain=encounter('witch');
  const a=getStats(s);
  s.mana=plain.mana=a.manaCost+.01;
  strike(s);strike(plain);
  assert.equal(s.actionCount,1);assert.equal(s.lastHit.crit,true);
  assert.equal(s.enemy.hp,plain.enemy.hp);assert.equal(s.mana,plain.mana);
  assert.equal(count(s,'crit'),0);assert.ok((s.triggers.ready.crit??0)<=s.elapsed);
  assert.equal(s.triggers.failure.id,'crit');assert.ok(s.triggers.failure.reason);
  assert.equal(s.triggers.failure.at,s.elapsed);assert.equal(s.triggers.last,null);
});

test('removing and restoring a trigger source cannot bypass its absolute cooldown',{skip:SKIP},()=>{
  const s=encounter('witch','crit');strike(s);
  const deadline=s.triggers.ready.crit;
  assert.ok(deadline>s.elapsed+.25);assert.deepEqual(s.triggers.last,{id:'crit',at:s.elapsed});
  s.running=false;
  assert.ok(perform(s,'support',{id:'mechanic-trigger-crit'}).ok);
  assert.deepEqual(s.triggers.active,[]);
  attach(s,'crit');
  assert.deepEqual(s.triggers.active,['crit']);
  assert.equal(s.triggers.ready.crit,deadline);
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(restored.triggers,s.triggers);
  const snapshot=structuredClone(restored.triggers);
  advanceGame(restored,60);claimOffline(restored,60);
  assert.equal(restored.elapsed,s.elapsed);assert.deepEqual(restored.triggers,snapshot);
  assert.equal(restored.triggers.ready.crit,deadline);
  restored.running=true;strike(restored);assert.equal(count(restored,'crit'),1);
  while(restored.elapsed+.25<deadline){restored.attackTimer=0;advanceGame(restored,.25);}
  strike(restored);assert.equal(count(restored,'crit'),2);
});

test('periodic direct damage every three seconds never emits an attack event',{skip:SKIP},()=>{
  const s=encounter('ranger','period','attack');
  const hp=s.enemy.hp;
  for(let i=0;i<24;i++){mainRuntime(s).actionTimer=0;advanceGame(s,.25);}
  assert.equal(s.actionCount,0);assert.equal(count(s,'period'),2);
  assert.equal(count(s,'attack'),0);assert.ok(s.enemy.hp<hp);
});

for(const id of ['low','kill'])test(`${id} heals beyond natural recovery`,{skip:SKIP},()=>{
  const s=encounter('witch',id),plain=encounter('witch');
  for(const state of [s,plain]){
    if(id==='kill'){
      state.playerHp=getStats(state).maxHp/2;state.enemy.hp=1;strike(state);
      assert.equal(state.kills,1);
    }else{
      state.playerHp=getStats(state).maxHp*.36;
      state.enemy.damage=35;state.enemyTimer=state.enemy.interval;state.seed=10000;
      advanceGame(state,.5);
    }
  }
  assert.equal(count(s,id),1);assert.ok(s.playerHp>plain.playerHp);
});

for(const [id,seed] of [['dodge',1],['block',10006],['hurt',20000]])test(`${id} reacts to the matching incoming event`,{skip:SKIP},()=>{
  const s=encounter('witch',id,id==='hurt'?'dodge':'hurt');
  if(id==='block'){
    s.level=100;equipGemAttributes(s);
    const unique=POB_UNIQUES.find(def=>def.english==="Emperor's Vigilance");
    const shield=generateItem(s,90,'normal','offhand');
    applyBase(shield,baseDefinition(unique));
    applyPobUnique(shield,unique);
    s.equipment.offhand=shield;
    assert.ok(getStats(s).block>0);
  }
  s.playerHp=getStats(s).maxHp*.75;
  s.seed=seed;s.enemyTimer=s.enemy.interval;s.enemy.damage=10;
  advanceGame(s,.25);
  assert.equal(count(s,id),1);
  assert.equal(count(s,id==='hurt'?'dodge':'hurt'),0);
});

test('先祖魂约阻止来源派生的伤害触发技，但治疗触发技仍可用',{skip:SKIP},()=>{
  for(const id of ['period','block','dodge','crit','attack']){
    const s=encounter('witch',id,'hurt');grantMechanicTalent(s,'ancestralBond');
    const stats=getStats(s),{hp}=s.enemy,mana=s.mana;
    assert.deepEqual(s.triggers.active,[id,'hurt']);
    trigger(s,stats,[id],()=>assert.fail('角色触发技不应造成伤害'));
    assert.equal(count(s,id),0);assert.equal(s.enemy.hp,hp);assert.equal(s.mana,mana);
    assert.equal(s.triggers.ready[id],undefined);assert.match(s.triggers.failure.reason,/先祖魂约/);
  }
  const s=encounter('witch','period','hurt');grantMechanicTalent(s,'ancestralBond');s.playerHp=1;
  trigger(s,getStats(s),['period','hurt'],()=>assert.fail('角色触发技不应造成伤害'));
  assert.ok(s.playerHp>1);assert.equal(count(s,'hurt'),1);
  const loaded=deserializeGame(serializeGame(s));assert.deepEqual(loaded.triggers,s.triggers);
  advanceGame(loaded,6);assert.equal(count(loaded,'period'),0);assert.ok(loaded.allies.hits>0);
});

test('offline and quarter-second combat agree on trigger history, damage, mana and randomness',{skip:SKIP},()=>{
  const live=encounter('ranger','attack','period'),offline=structuredClone(live);
  claimOffline(offline,30);
  for(let i=0;i<120;i++)advanceGame(live,.25);
  assert.ok(count(live,'period')>0&&count(live,'attack')>0);
  assert.deepEqual(offline.triggers,live.triggers);
  assert.equal(offline.enemy.hp,live.enemy.hp);
  for(const key of ['mana','playerHp','seed','actionCount','elapsed'])assert.equal(offline[key],live[key],key);
});
