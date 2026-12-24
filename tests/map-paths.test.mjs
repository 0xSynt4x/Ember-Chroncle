import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {atlasPoints,experienceRewards,unlockMaps} from '../src/core/systems.mjs';
import {createTestGame} from './helpers.mjs';

const branches=['clear','slayer','study','guard','relic'];
function ready(){
  const s=createTestGame('ranger',719);
  s.level=68;s.highestZone=s.zoneId=11;s.bosses[11]=1;s.mapCompletions.fill(true);
  unlockMaps(s);return s;
}
function invest(s,id,rank){
  for(let i=1;i<=rank;i++){
    const result=perform(s,'atlas',{id});assert.ok(result.ok,`${id} ${i}: ${result.message}`);
    assert.equal(s.atlas[id],i);
  }
}
function enter(s){assert.ok(perform(s,'map-start',{id:s.maps[0].id}).ok);}
function spawn(s,boss){
  if(s.activeMap)s.activeMap.kills=boss?19:0;
  else s.zoneKills[s.zoneId]=boss?9:0;
  s.running=true;advanceGame(s,.25);assert.equal(s.enemy.isBoss,boss);
  return s.enemy;
}
function finish(s){
  const kills=s.kills;s.enemy.hp=0;s.attackTimer=2;advanceGame(s,.25);assert.equal(s.kills,kills+1);
}

test('five paths cost one point per rank, stop at three, round trip and reset',()=>{
  const s=ready();
  for(const id of branches){
    invest(s,id,3);const left=atlasPoints(s);assert.ok(left>0);
    assert.equal(perform(s,'atlas',{id}).ok,false);assert.equal(atlasPoints(s),left);
  }
  assert.equal(atlasPoints(s),1);
  const saved=deserializeGame(serializeGame(s));assert.deepEqual(saved.atlas,s.atlas);
  assert.ok(perform(saved,'atlas-reset').ok);assert.equal(atlasPoints(saved),16);
  for(const id of branches)assert.equal(saved.atlas[id],0);
});

for(const boss of [false,true])test(`map ${boss?'boss':'monster'}: life, damage and XP scale independently at every rank`,()=>{
  const control=ready();enter(control);const base=spawn(control,boss);
  for(const rank of [1,2,3]){
    const s=ready();for(const id of ['clear','slayer','study','guard'])invest(s,id,rank);
    enter(s);const enemy=spawn(s,boss);
    assert.equal(enemy.maxHp,Math.round(base.maxHp*(1-rank*(boss ? .06 : .05))));
    assert.ok(Math.abs(enemy.damage-base.damage*(1-rank*.04))<1e-8);
    const preview=experienceRewards(s),xp=Math.round((9+preview.areaLevel*3.1)*(boss?4:1)*(1+rank*.05));
    assert.equal(boss?preview.boss:preview.normal,xp);
    finish(s);assert.equal(s.xp,xp);
  }
});

test('map paths leave campaign enemies and XP unchanged',()=>{
  for(const boss of [false,true]){
    const a=ready(),b=ready();for(const id of branches)invest(b,id,3);
    const base=spawn(a,boss),enemy=spawn(b,boss);
    assert.equal(enemy.maxHp,base.maxHp);assert.equal(enemy.damage,base.damage);
    assert.deepEqual(experienceRewards(b),experienceRewards(a));
  }
});

test('map hunt requires the final boss and relic, and cannot change during a map',()=>{
  const s=ready(),select=id=>perform(s,'map-hunt',{id}).ok;
  assert.equal(select('tide'),false);invest(s,'relic',1);
  s.bosses[11]=0;assert.equal(select('tide'),false);s.bosses[11]=1;
  assert.equal(select('unknown'),false);assert.ok(select('tide'));enter(s);
  assert.equal(select('choir'),false);assert.equal(select(''),false);assert.equal(select('tide'),false);
  spawn(s,true);finish(s);assert.equal(s.hunt.seals.tide,1);
  assert.ok(perform(s,'atlas-reset').ok);assert.equal(s.mapHunt,'');
});

test('saved map hunt pays only the chosen seals once on the twentieth encounter',()=>{
  for(const rank of [1,2,3]){
    const original=ready();invest(original,'relic',rank);original.hunt.seals={tide:2,nova:1};
    assert.ok(perform(original,'map-hunt',{id:'tide'}).ok);enter(original);
    const s=deserializeGame(serializeGame(original));
    for(let i=0;i<20;i++){
      if(!s.enemy)advanceGame(s,.25);
      assert.equal(s.enemy.isBoss,i===19);finish(s);
      assert.deepEqual(s.hunt.seals,{tide:2+(i===19?rank:0),nova:1});
    }
    assert.equal(s.activeMap,null);
    assert.deepEqual(deserializeGame(serializeGame(s)).hunt.seals,s.hunt.seals);
  }
});

test('old three-path saves keep spent points and reject invalid new ranks',()=>{
  const old=ready();old.atlas={sustain:2,currency:1,bounty:3};delete old.mapHunt;
  const s=deserializeGame(serializeGame(old));assert.equal(atlasPoints(s),10);
  assert.equal(s.mapHunt,'');
  assert.throws(()=>deserializeGame(serializeGame({...s,mapHunt:'tide'})));
  for(const [id,value] of Object.entries(old.atlas))assert.equal(s.atlas[id],value);
  for(const id of branches){
    assert.equal(s.atlas[id],0);
    const invalid=structuredClone(s);invalid.atlas[id]=4;
    assert.throws(()=>deserializeGame(serializeGame(invalid)));
  }
  invest(s,'clear',1);assert.equal(atlasPoints(s),9);
});
