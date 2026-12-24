import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,perform,serializeGame} from '../src/core/engine.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {foeProfile} from '../src/combat/foes.mjs';

const reload=s=>deserializeGame(serializeGame(s));
function encounter(area,tier,boss=false){
  const s=createGame('ranger',84);
  s.highestZone=11;s.bosses[11]=1;
  if(area==='map'){
    const map=generateMap(s,tier);
    s.maps.push(map);
    assert.ok(perform(s,'map-start',{id:map.id}).ok);
    if(boss)s.activeMap.kills=19;
  }else{
    assert.ok(perform(s,'rift',{tier}).ok);
    if(boss)s.zoneKills[11]=9;
  }
  s.running=true;
  advanceGame(s,.25);
  assert.equal(s.enemy.isBoss,boss);
  s.enemy.damage=1; // Keep the starter alive through multiple weakness rotations.
  return s;
}

for(const [area,min,max] of [['rift',10,30],['map',8,16]]){
  for(const boss of [false,true]){
    test(`${area} ${boss?'boss':'monster'} gains traits starting at tier ${min}`,()=>{
      const below=encounter(area,min-1,boss).enemy;
      assert.ok(!below.foe);
      assert.equal(foeProfile(below),null);
      for(const tier of [min,max]){
        const e=encounter(area,tier,boss).enemy;
        assert.ok(e.foe);
        const p=foeProfile(e);
        assert.equal(p.phase,boss?1:0);
        assert.ok(p.kind && p.weak);
      }
    });
  }
  test(`${area} boss changes trait at each third while ordinary monsters keep theirs`,()=>{
    for(const boss of [false,true]){
      const s=encounter(area,min,boss);
      let prev=foeProfile(s.enemy);
      for(const [thirds,offset,phase] of [[2,1,1],[2,0,2],[1,1,2],[1,0,3]]){
        s.enemy.hp=s.enemy.maxHp*thirds/3+offset;
        s.attackTimer=0; // Avoid hitting through the one-HP margin this tick.
        advanceGame(s,.25);
        const p=foeProfile(s.enemy);
        assert.equal(p.phase,boss?phase:0);
        if(p.phase===prev.phase)assert.equal(p.kind,prev.kind);
        else assert.notEqual(p.kind,prev.kind);
        prev=p;
      }
      assert.deepEqual(foeProfile(reload(s).enemy),prev);
    }
  });
}

for(const [area,tier,boss] of [['rift',10,false],['map',8,true]]){
  test(`${area} weakness rotates every four seconds across reloads and offline combat`,()=>{
    const s=encounter(area,tier,boss);
    const initial=foeProfile(s.enemy);
    advanceGame(s,3.5);
    assert.equal(foeProfile(s.enemy).weak,initial.weak);
    const offline=reload(s);
    assert.deepEqual(offline.enemy.foe,s.enemy.foe);
    assert.deepEqual(foeProfile(offline.enemy),foeProfile(s.enemy));
    const switches=[];
    let weak=initial.weak;
    for(let tick=0;tick<36;tick++){
      advanceGame(s,.25);
      const p=foeProfile(s.enemy);
      assert.equal(p.kind,initial.kind);
      if(p.weak!==weak){switches.push(s.elapsed);weak=p.weak;}
    }
    assert.deepEqual(switches,[4,8,12]);
    assert.equal(claimOffline(offline,9).seconds,9);
    assert.deepEqual(offline.enemy,s.enemy);
    assert.equal(offline.playerHp,s.playerHp);
    assert.equal(offline.seed,s.seed);
  });
}

test('legacy encounters remain readable but malformed saved traits are rejected',()=>{
  const s=encounter('rift',10,true);
  const valid=s.enemy.foe;
  delete s.enemy.foe;
  assert.equal(foeProfile(reload(s).enemy),null);
  const corrupt=[{index:35},{ticks:-1},{ticks:1.5},{hits:-1},{phase:0},{kind:'unknown'},
    {shield:-1},{shield:s.enemy.maxHp},{heal:-1},{heal:s.enemy.maxHp}];
  for(const invalid of [null,false,'unknown',[],{},...corrupt.map(change=>({...valid,...change}))]){
    s.enemy.foe=invalid;
    assert.throws(()=>reload(s),/终局敌人/);
  }
  const below=encounter('rift',9,true);
  below.enemy.foe=valid;
  assert.throws(()=>reload(below),/终局敌人/);
});
