import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,advanceGame,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';

test('PoB 骷髅技能自动召唤至五个单位上限，切换技能后撤回并保留有效存档',()=>{
  const s=createGame('witch',82);s.level=50;
  assert.ok(perform(s,'skill',{skillId:'summon'}).ok);
  s.running=true;advanceGame(s,6);assert.equal(s.allies.units.length,5);
  assert.ok(s.allies.units.every(unit=>unit.actor==='RaisedSkeleton'&&unit.actorLevel===10));
  assert.ok(s.allies.hits>0);
  assert.ok(perform(s,'skill',{skillId:'fireball'}).ok);assert.equal(s.allies.units.length,0);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('two ready allies cannot double-credit a kill or trigger a kill heal',()=>{
  const s=createGame('witch',82);s.level=50;assert.ok(perform(s,'skill',{skillId:'summon'}).ok);
  assert.equal(s.allies.mode,'minion');assert.equal(perform(s,'ally',{id:'pack'}).ok,false);
  grantMechanicGem(s,'trigger','kill');assert.ok(s.triggers.active.includes('kill'));assert.equal(perform(s,'trigger',{id:'kill'}).ok,false);
  s.running=true;advanceGame(s,1.5);s.stunTimer=10;s.enemy.hp=.01;s.playerHp=40;s.autoFlask=false;
  for(const unit of s.allies.units){unit.travel=0;unit.timer=unit.interval-.25;unit.targetAt=s.enemy.startedAt;}
  const hitsBefore=s.allies.hits,damageBefore=s.allies.damage;
  advanceGame(s,.25);assert.equal(s.kills,1);assert.equal(s.allies.hits-hitsBefore,1);assert.ok(Math.abs(s.allies.damage-damageBefore-.01)<1e-9);
  assert.equal(s.triggers.counts.kill,undefined);assert.equal(s.enemy,null);
  const hitsAfterKill=s.allies.hits;
  advanceGame(s,.5);assert.equal(s.allies.hits,hitsAfterKill);
  assert.equal(s.triggers.counts.kill,undefined);
});
test('PoB 骷髅读档拒绝越界和无效的行动进度',()=>{
  const s=createGame('witch',82);s.level=50;
  assert.ok(perform(s,'skill',{skillId:'summon'}).ok);
  s.running=true;advanceGame(s,4);
  assert.equal(s.allies.mode,'minion');
  assert.equal(s.allies.units.length,5);
  for(const timer of [-.01,120,null,'0.5']){
    s.allies.units[0].timer=timer;
    assert.throws(()=>deserializeGame(serializeGame(s)),/随从/);
  }
});
test('reject forged ally timers, quantities and life',()=>{
  const s=createGame('witch',82);grantMechanicGem(s,'ally','totem');
  assert.equal(s.allies.mode,'totem','the linked totem source deploys automatically');
  assert.equal(perform(s,'ally',{id:'totem'}).ok,false);
  s.running=true;advanceGame(s,4);
  const u=s.allies.units[0];assert.ok(u);
  for(const patch of [{units:[u,u]},{units:[{...u,hp:u.maxHp+1}]},{ready:s.elapsed+5},{recallAt:s.elapsed+13},{mode:'off'}]){
    const copy=structuredClone(s);Object.assign(copy.allies,patch);assert.throws(()=>deserializeGame(serializeGame(copy)),/随从/);
  }
  for(const timer of [-.01,1.5,1.6,null,'0.5']){
    u.timer=timer;
    assert.throws(()=>deserializeGame(serializeGame(s)),/随从/);
  }
});
