import test from 'node:test';
import assert from 'node:assert/strict';
import {incoming,outgoing,enemyDefense} from '../src/combat/defense.mjs';
import {mitigationText} from '../src/ui/defense-view.mjs';
import {createGame,perform,advanceGame,deserializeGame,serializeGame} from '../src/core/engine.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

test('area rotation, spell block, chaos immunity and boss penetration affect only their own channels',()=>{
  const s=createGame('witch',10),r={reduction:.2,fireResistance:.5,coldResistance:.1,lightningResistance:.6,chaosResistance:.25};
  close(incoming(s,r,100,false,false),52+17.5);
  s.zoneId=1;close(incoming(s,r,100,false,false),52+31.5);
  s.zoneId=8;s.enemy={isBoss:true};close(incoming(s,r,100,true,false),25*.45+7.5);
  close(incoming(s,{...r,chaosImmune:true},100,true,false),25*.45);
  close(incoming(s,r,100,false,true),52);
});
test('mixed hits respect physical and fire shares, crush halves only physical reduction',()=>{
  const s=createGame('warrior',5);s.zoneId=9;grantMechanicGem(s,'counter','crush');
  const e={isBoss:true},d=enemyDefense(s,e);
  close(outgoing(s,e,100,{physical:3,fire:1}),100-75*d.physicalReduction-25*d.resistance.fire);
  perform(s,'counter',{id:'crush'});
  close(outgoing(s,e,100,{physical:3,fire:1}),100-37.5*d.physicalReduction-25*d.resistance.fire);
  close(outgoing(s,e,100,null,'bleed'),100-50*d.physicalReduction);
});
test('exposure expires on combat time, cannot stack with pierce, invalid time is rejected',()=>{
  const s=createGame('witch',1);grantMechanicGem(s,'counter','expose');perform(s,'counter',{id:'expose'});s.running=true;advanceGame(s,.5);
  s.enemy.resistUntil=s.elapsed+5;assert.throws(()=>deserializeGame(serializeGame(s)),/曝露/);
  s.enemy.resistUntil=s.elapsed+.25;close(outgoing(s,s.enemy,10,null,'ignite'),11);
  s.elapsed+=.25;close(outgoing(s,s.enemy,10,null,'ignite'),10);
  grantMechanicGem(s,'counter','pierce');perform(s,'counter',{id:'pierce'});assert.equal(s.enemy.resistUntil,undefined);
  close(outgoing(s,s.enemy,10,{fire:1}),11.5);
  assert.match(mitigationText({lastHit:{raw:10,mitigated:11.5,amount:1}}),/增伤 15%.*实际扣血 1/);
});
