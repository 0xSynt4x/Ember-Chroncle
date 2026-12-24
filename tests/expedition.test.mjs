import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {ensureExpedition,expeditionAction,expeditionArea,expeditionMods,expeditionOptions,expeditionKill,expeditionDeath} from '../src/game/expedition.mjs';

function game(){
  const s={bosses:[...Array(11).fill(0),1],zoneId:4,highestZone:11,zoneKills:Array(12).fill(7),maps:[{id:'keep'}],activeMap:null,riftTier:0,
    running:false,equipment:{weapon:{}},recovery:0,playerHp:800,gold:1200,currency:Object.fromEntries(CURRENCIES.map(c=>[c.id,0])),
    enemy:null,attackTimer:0,enemyTimer:0,timeRemainder:0,seed:42};
  ensureExpedition(s);return s;
}
function act(s,action,route){const result=expeditionAction(s,{action,route});assert.ok(result.ok,result.message);}
function denied(s,action,route){
  const before=structuredClone(s);assert.equal(expeditionAction(s,{action,route}).ok,false);assert.deepEqual(s,before);
}
function clear(s){
  for(let i=0;i<9;i++)assert.equal(expeditionKill(s,false),'');
  assert.match(expeditionKill(s,true),/封存/);
}
function roundTrip(s){const restored=JSON.parse(JSON.stringify(s));ensureExpedition(restored);assert.deepEqual(restored,s);return restored;}

test('legacy saves gain only empty expedition records; other areas keep their own rules',()=>{
  const s=game();delete s.expedition;s.activeMap={kills:12};s.bosses[11]=0;
  const before=structuredClone(s);
  assert.equal(expeditionArea(s),null);assert.equal(expeditionMods(s),null);
  assert.deepEqual(ensureExpedition(s),{best:0,clears:0,returns:0,run:null});
  assert.equal(expeditionKill(s,true),'');assert.equal(expeditionDeath(s),'');
  assert.deepEqual(s,{...before,expedition:{best:0,clears:0,returns:0,run:null}});
});

test('entry checks unlock, independent modes, readiness and route without consuming a map',()=>{
  for(const change of [{bosses:Array(12).fill(0)},{activeMap:{kills:1}},{riftTier:1},{equipment:{weapon:null}},{playerHp:0},{recovery:2}]){
    denied(Object.assign(game(),change),'start','safe');
  }
  const s=game();for(const route of ['unknown',undefined,'__proto__',1])denied(s,'start',route);
  s.enemy={isBoss:true};s.attackTimer=2;s.enemyTimer=1;s.running=true;
  act(s,'start','safe');
  assert.equal(s.zoneId,11);assert.equal(s.activeMap,null);assert.deepEqual(s.maps,[{id:'keep'}]);
  assert.equal(s.enemy,null);assert.equal(s.attackTimer+s.enemyTimer,0);assert.equal(s.running,true);
  assert.equal(expeditionArea(s).level,78);assert.equal(expeditionArea(s).id,11);
  denied(s,'start','abyss');denied(s,'continue','forge');denied(s,'return');
});

test('nine ordinary kills and exactly one guardian pause the batch; clicks cannot clear or claim twice',()=>{
  const s=game();act(s,'start','safe');
  const run=s.expedition.run;
  assert.equal(expeditionKill(s,true),'');assert.equal(run.kills,0);
  for(let i=1;i<=9;i++){
    expeditionKill(s,false);assert.equal(run.kills,i);assert.equal(run.camp,false);assert.equal(run.loot.gold,0);
  }
  expeditionKill(s,false);assert.equal(run.kills,9);denied(s,'return');
  s.running=false;expeditionKill(s,true);assert.equal(run.kills,9);roundTrip(s);
  s.running=true;s.timeRemainder=28800;s.enemy={isBoss:true};
  assert.match(expeditionKill(s,true),/战斗暂停/);
  assert.equal(run.kills,10);assert.equal(run.camp,true);assert.equal(s.enemy,null);
  assert.equal(s.running,false);assert.equal(s.timeRemainder,0);assert.equal(s.gold,1200);assert.equal(s.currency.alteration,0);
  const camp=roundTrip(s);
  expeditionKill(s,true);expeditionDeath(s);denied(s,'start','safe');denied(s,'continue','unknown');denied(s,'abandon');
  assert.deepEqual(s,camp);
  act(s,'return');assert.equal(s.gold,1200+run.loot.gold);assert.equal(s.currency.alteration,1);
  assert.deepEqual(s.expedition,{best:1,clears:1,returns:1,run:null});assert.equal(s.running,false);
  denied(s,'continue','safe');denied(s,'return');denied(s,'claim');
  const before=roundTrip(s);for(let i=0;i<10;i++){act(s,'start','abyss');act(s,'abandon');}
  assert.deepEqual(s,before);
});

test('route previews are deterministic, isolate risk types, and match actual modifiers and payouts',()=>{
  const s=game(),before=structuredClone(s),options=expeditionOptions(s),[safe,forge,abyss]=options;
  assert.deepEqual(s,before);assert.deepEqual(expeditionOptions(s),options);
  assert.ok(forge.mods.hp>safe.mods.hp&&forge.mods.lessRegen>safe.mods.lessRegen);
  assert.ok(abyss.mods.damage>forge.mods.damage&&abyss.mods.speed>forge.mods.speed&&abyss.mods.boss>forge.mods.boss);
  for(const key of ['quantity','reward'])assert.ok(safe.mods[key]<forge.mods[key]&&forge.mods[key]<abyss.mods[key]);
  assert.ok(safe.loot.gold<forge.loot.gold&&forge.loot.gold<abyss.loot.gold);
  for(const option of options){
    const copy=game();act(copy,'start',option.id);
    assert.deepEqual(expeditionMods(copy),option.mods);assert.ok(expeditionArea(copy).name.includes(option.name));
    clear(copy);assert.deepEqual(copy.expedition.run.loot,option.loot);
    assert.deepEqual(copy.zoneKills,before.zoneKills);assert.deepEqual(copy.bosses,before.bosses);
    assert.deepEqual(copy.maps,before.maps);assert.equal(copy.seed,before.seed);
  }
});

test('continuation accumulates only completed stations, with repeating five-station milestones',()=>{
  let s=game(),gold=0;const currency={...s.currency};
  for(let depth=1;depth<=12;depth++){
    const option=expeditionOptions(s)[(depth-1)%3];
    assert.equal(option.depth,depth);assert.equal(option.milestone,depth%5===0);
    assert.equal(option.loot.currency.chisel||0,depth%5===0?1:0);
    act(s,depth===1?'start':'continue',option.id);
    assert.equal(s.expedition.run.kills,0);assert.equal(s.expedition.run.loot.gold,gold);
    assert.deepEqual(expeditionMods(s),option.mods);assert.equal(expeditionArea(s).level,option.level);
    assert.equal(expeditionArea(s).boss.includes('陨星守门人'),depth%5===0);
    assert.equal(s.expedition.best,depth-1);denied(s,'return');
    clear(s);gold+=option.loot.gold;
    for(const [id,value] of Object.entries(option.loot.currency)){
      assert.ok(CURRENCIES.find(c=>c.id===id).price!==null);currency[id]+=value;
    }
    s=roundTrip(s);assert.equal(s.expedition.best,depth);assert.equal(s.expedition.run.loot.gold,gold);
    assert.equal(s.gold,1200);assert.deepEqual(s.currency,game().currency);
  }
  act(s,'return');assert.equal(s.gold,1200+gold);assert.deepEqual(s.currency,currency);
  assert.equal(currency.chisel,2);assert.equal(currency.chaos,6);assert.equal(s.expedition.returns,1);
  act(s,'start','safe');assert.equal(s.expedition.run.depth,1);clear(s);act(s,'return');
  assert.deepEqual(s.expedition,{best:12,clears:13,returns:2,run:null});roundTrip(s);
});

test('death or abandonment loses only the sealed chest and preserves the furthest cleared station',()=>{
  for(const exit of ['death','abandon']){
    const s=game();act(s,'start','forge');clear(s);act(s,'continue','abyss');clear(s);
    act(s,'continue','safe');expeditionKill(s,false);s.gold+=39;s.currency.chaos++;s.timeRemainder=42;
    s.enemy={isBoss:false};
    if(exit==='death')assert.match(expeditionDeath(s),/遗失/);else act(s,'abandon');
    assert.equal(s.running,false);assert.equal(s.enemy,null);assert.equal(s.timeRemainder,0);
    assert.equal(s.gold,1239);assert.equal(s.currency.chaos,1);assert.equal(s.currency.alchemy,0);
    assert.deepEqual(s.expedition,{best:2,clears:2,returns:0,run:null});
    denied(s,'return');act(s,'start','safe');assert.deepEqual(s.expedition.run.loot,{gold:0,currency:{}});roundTrip(s);
  }
});

test('deep stations keep scaling after item level 100 without runaway loot or stat overflow',()=>{
  const s=game();let previous=null;
  for(let depth=1;depth<=400;depth++){
    const option=expeditionOptions(s)[0];
    if(previous){
      assert.ok(option.mods.hp>previous.mods.hp&&option.mods.damage>previous.mods.damage);
      assert.ok(option.mods.hp/previous.mods.hp<1.06&&option.mods.damage/previous.mods.damage<1.04);
    }
    assert.ok(option.level<=100);assert.ok(option.mods.quantity<1&&option.mods.reward<2);
    assert.ok(option.loot.gold<800);act(s,depth===1?'start':'continue',option.id);clear(s);previous=option;
  }
  assert.equal(previous.level,100);assert.equal(s.expedition.best,400);roundTrip(s);
});

test('malformed progress, impossible combat state and forged chest contents fail validation',()=>{
  const s=game();act(s,'start','safe');clear(s);
  for(const mutate of [
    t=>t.expedition=null,t=>t.expedition.best=0,t=>t.expedition.returns++,t=>t.expedition.clears=Infinity,
    t=>t.bosses[11]=0,t=>t.zoneId=1,t=>t.riftTier=3,t=>t.activeMap={},t=>t.running=true,t=>t.enemy={isBoss:true},
    (_,r)=>r.depth=1.5,(_,r)=>r.route='bogus',(_,r)=>r.kills=9,(_,r)=>r.camp=false,(_,r)=>r.visits.safe=0,
    (_,r)=>r.visits.abyss++,(_,r)=>r.loot.gold++,(_,r)=>r.loot.currency.mirror=1,(_,r)=>r.loot.currency.alteration=-1,
    (_,r)=>r.loot.currency=[],(_,r)=>delete r.loot
  ]){
    const t=structuredClone(s);mutate(t,t.expedition.run);assert.throws(()=>ensureExpedition(t),/远征/);
  }
  act(s,'continue','abyss');s.enemy={isBoss:false};roundTrip(s);
  s.enemy.isBoss=true;assert.throws(()=>ensureExpedition(s),/远征/);
});

test('withdrawal is atomic when a wallet is full',()=>{
  const s=game();act(s,'start','abyss');clear(s);
  s.currency.chaos=1e9;denied(s,'return');s.currency.chaos=0;s.gold=1e12;denied(s,'return');
  s.gold=0;act(s,'return');assert.equal(s.currency.chaos,1);
});
