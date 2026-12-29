import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,deserializeGame,perform,serializeGame} from '../src/core/engine.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {forecast,planAction} from '../src/game/forecast.mjs';

function endgame(){
  const s=createGame('witch',732);
  s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  return s;
}
function act(s,action,arg,ok=true){
  const before=ok?null:structuredClone(s),result=planAction(s,action,arg);
  assert.equal(result.ok,ok,result.message);
  assert.equal(typeof result.message,'string');
  if(!ok)assert.deepEqual(s,before);
}

test('forecast is reproducible and isolates the live encounter, strategy, loot and RNG',()=>{
  const s=createGame('witch',732);s.running=true;
  assert.ok(perform(s,'strategy',{enabled:true,rules:[{when:'hp',action:'flask',id:'',value:40}]}).ok);
  advanceGame(s,.25);
  const before=structuredClone(s),f=forecast(s);
  assert.deepEqual(s,before);
  assert.deepEqual(forecast(structuredClone(before)),f);
  assert.ok(typeof f.name==='string'&&f.name.length>0);
  assert.equal(f.stopped,0);
  assert.ok(f.bosses>0&&Number.isFinite(f.bossSeconds)&&f.bossSeconds>0);
  assert.ok(f.hour.kills>0&&f.hour.xp>0);assert.equal('gold' in f.hour,false);
  for(const k of ['kills','xp','currency','drops','deaths']){
    const lo=f.low[k],avg=f.hour[k],hi=f.high[k];
    assert.ok(Number.isFinite(hi)&&0<=lo&&lo<=avg&&avg<=hi,k);
    assert.equal(f.eight[k],avg*8,k);
    // Three 300-second counts: each sample scales by 12, their sum by 4.
    assert.ok(Number.isInteger(lo/12)&&Number.isInteger(hi/12)&&Number.isInteger(avg/4),k);
    const middle=3*avg-lo-hi;
    assert.ok(lo<=middle&&middle<=hi,k);
  }
});

test('three failed rift samples report early stops and no invented boss time',()=>{
  const s=endgame();assert.ok(perform(s,'rift',{tier:30}).ok);s.running=true;
  const before=structuredClone(s),f=forecast(s);
  assert.equal(f.stopped,3);assert.equal(f.bosses,0);assert.equal(f.bossSeconds,null);
  const actual=structuredClone(s);advanceGame(actual,28800);
  assert.equal(actual.running,false);assert.equal(actual.deaths,2);
  assert.equal(f.hour.deaths,actual.deaths);assert.equal(f.eight.deaths,actual.deaths);
  assert.equal(f.hour.kills,0);assert.deepEqual(s,before);
});

test('saved plans switch between campaign and rift without sharing rules or restoring old progress',()=>{
  const s=endgame();assert.ok(perform(s,'zone',{zoneId:2}).ok);
  const rules=[{when:'hp',value:70,action:'flask',id:''}];
  assert.ok(perform(s,'strategy',{enabled:true,rules:structuredClone(rules)}).ok);
  Object.assign(s,{autoAdvance:true,autoMaps:false,autoFlask:false,autoSalvage:'magic'});
  act(s,'save','练级');s.strategy.rules[0].value=35;
  assert.ok(perform(s,'rift',{tier:7}).ok);
  Object.assign(s,{autoAdvance:false,autoMaps:true,autoFlask:true,autoSalvage:'off'});
  assert.ok(perform(s,'strategy',{enabled:false,rules:[]}).ok);
  act(s,'save','裂隙');s.currency.chaos=1234;
  const loaded=deserializeGame(serializeGame(s));assert.deepEqual(loaded.idlePlans,s.idlePlans);
  const campaign=loaded.idlePlans.findIndex(p=>p.name==='练级');
  const rift=loaded.idlePlans.findIndex(p=>p.name==='裂隙');
  const settings=()=>[loaded.zoneId,loaded.riftTier,loaded.autoAdvance,loaded.autoMaps,loaded.autoFlask,
    loaded.autoSalvage,loaded.strategy.enabled,loaded.strategy.rules,loaded.currency.chaos];
  act(loaded,'load',campaign);
  assert.deepEqual(settings(),[2,0,true,false,false,'magic',true,rules,1234]);
  loaded.strategy.rules[0].value=10;
  loaded.running=true;advanceGame(loaded,.25);assert.ok(loaded.enemy);
  act(loaded,'load',rift);assert.equal(loaded.enemy,null);
  assert.deepEqual(settings(),[s.bosses.length-1,7,false,true,true,'off',false,[],1234]);
  act(loaded,'load',campaign);assert.deepEqual(loaded.strategy.rules,rules);
});

test('plan library rejects overflow and invalid indices atomically; removal frees a slot',()=>{
  const s=createGame('witch',732);
  for(let i=0;i<4;i++)act(s,'save',`方案${i}`);
  assert.equal(s.idlePlans.length,4);act(s,'save','第五套',false);
  for(const op of ['load','remove'])for(const i of [-1,1.5,4])act(s,op,i,false);
  const names=s.idlePlans.map(p=>p.name);names.splice(1,1);
  act(s,'remove',1);assert.deepEqual(s.idlePlans.map(p=>p.name),names);
  act(s,'save','替补');assert.equal(s.idlePlans.length,4);
});

test('active map blocks saving and loading without consuming portals or replacing the run',()=>{
  const s=endgame();act(s,'save','营地');s.maps.push(generateMap(s,1));
  assert.ok(perform(s,'map-start',{id:s.maps[0].id}).ok);
  act(s,'save','远征',false);act(s,'load',0,false);
});

test('legacy saves start empty; malformed or oversized plan libraries cannot be imported',()=>{
  const raw=JSON.parse(serializeGame(createGame('witch',732)));delete raw.idlePlans;
  const s=deserializeGame(serializeGame(raw));assert.deepEqual(s.idlePlans,[]);
  act(s,'save','初始');const [plan]=s.idlePlans;
  for(const idlePlans of [{},[null],Array(5).fill(plan),[{...plan,zoneId:12}],
    [{...plan,riftTier:31}],[{...plan,autoMaps:1}],[{...plan,autoSalvage:'invalid'}]]){
    assert.throws(()=>deserializeGame(serializeGame({...raw,idlePlans})),JSON.stringify(idlePlans));
  }
});
