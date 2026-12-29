import test from 'node:test';
import assert from 'node:assert/strict';
import {incoming,outgoing,enemyDefense,ENEMY_BASE_DEFENSE} from '../src/combat/defense.mjs';
import {mitigationText,defenseView} from '../src/ui/defense-view.mjs';
import {createGame,perform,advanceGame,deserializeGame,serializeGame,getStats} from '../src/core/engine.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

test('area rotation, spell block, chaos immunity and boss penetration affect only their own channels',()=>{
  const s=createGame('witch',10),r={reduction:.2,fireResistance:.5,coldResistance:.1,lightningResistance:.6,chaosResistance:.25};
  close(incoming(s,r,100,false,false),52+17.5);
  s.zoneId=1;close(incoming(s,r,100,false,false),52+31.5);
  s.zoneId=8;s.enemy={isBoss:true};close(incoming(s,r,100,true,false),25*.45+7.5);
  close(incoming(s,{...r,chaosImmune:true},100,true,false),25*.45);
  close(incoming(s,r,100,false,true),52);
});

// Enemy base defence follows Path of Building (vendor v2.67.2
// ConfigOptions "Is the enemy a Boss?"): ordinary monsters 0, standard
// boss 40% elemental / 25% chaos, no zone/rift/map-tier scaling.
test('enemy base defence does not scale with zone, rift tier or map tier',()=>{
  const s=createGame('warrior',5);
  for(const zoneId of [0,1,5,11]){
    s.zoneId=zoneId;
    for(const riftTier of [0,10,30]){
      s.riftTier=riftTier;
      const d=enemyDefense(s,{hp:1,maxHp:1,ailments:[]},{});
      assert.deepEqual(d.resistance,{fire:0,cold:0,lightning:0,chaos:0});
      assert.equal(d.physicalReduction,0);
    }
  }
  s.activeMap={item:{tier:16,layout:2}};
  const mapped=enemyDefense(s,{hp:1,maxHp:1,ailments:[]},{});
  assert.deepEqual(mapped.resistance,{fire:0,cold:0,lightning:0,chaos:0});
  assert.equal(mapped.physicalReduction,0);
});

test('standard boss base is 40% elemental and 25% chaos, monster mods stack on top',()=>{
  const s=createGame('warrior',5);s.zoneId=s.bosses.length-1;s.riftTier=30;
  const boss=enemyDefense(s,{hp:1,maxHp:1,isBoss:true,ailments:[]},{});
  assert.deepEqual(boss.resistance,{fire:.4,cold:.4,lightning:.4,chaos:.25});
  assert.equal(boss.physicalReduction,0);
  assert.equal(ENEMY_BASE_DEFENSE.boss.fire,.4);
  const modded=enemyDefense(s,{hp:1,maxHp:1,ailments:[],monsterMods:['empowered-elements','steel-infused','corrupter']},{});
  close(modded.resistance.fire,.3);close(modded.resistance.cold,.3);
  close(modded.resistance.lightning,.3);close(modded.resistance.chaos,.3);
  close(modded.physicalReduction,.25);
  // Mixed hit against a boss: physical unreduced, fire at 40%.
  close(outgoing(s,{hp:1,maxHp:1,isBoss:true,ailments:[],startedAt:0},100,{physical:.75,fire:.25}),75+15);
  close(outgoing(s,{hp:1,maxHp:1,isBoss:true,ailments:[],startedAt:0},100,null,'ignite'),60);
});

test('invented tactic/mark/trigger/rune/legacy-curse state is gone',()=>{
  const s=createGame('witch',1);
  for(const key of ['counter','mark','markCarry','triggers','runes','curses'])
    assert.equal(key in s,false,key);
  assert.equal(perform(s,'counter',{id:'pierce'}).ok,false);
  assert.equal(perform(s,'mark',{id:'puncture'}).ok,false);
  s.running=true;advanceGame(s,5);
  const reloaded=deserializeGame(serializeGame(s));
  for(const key of ['counter','mark','markCarry','triggers','runes','curses'])
    assert.equal(key in reloaded,false,key);
  const view=defenseView(s,getStats(s));
  assert.doesNotMatch(view,/透锋|揭弱|碎甲|data-action="counter"/);
  assert.match(mitigationText({lastHit:{raw:10,mitigated:11.5,amount:1}}),/增伤 15%.*实际扣血 1/);
});
