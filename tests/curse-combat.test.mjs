import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {cursePower} from '../src/skills/curses.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function placeGem(s,slot,index,definitionId){
  const instance=createGemInstance(s,definitionId,{level:20});
  const result=perform(s,'gem-socket',{slot,index,id:instance.id});
  assert.ok(result.ok,result.message);
  return instance;
}

function equipSkillGroup(s,skillId){
  const socketCount=6;
  if(s.equipment.weapon.sockets.gemIds[0]!==null){
    const result=perform(s,'gem-unsocket',{slot:'weapon',index:0});
    assert.ok(result.ok,result.message);
  }
  if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
  s.equipment.body.sockets=createSocketLayout(
    Array(socketCount).fill('白'),
    [Array.from({length:socketCount},(_,index)=>index)],
  );
  s.socketSlot='body';
  placeGem(s,'body',0,skillId);
}

// curse-support-* 自创诅咒辅助已删，目录里暂无原版诅咒宝石：诅咒来源顺序/自动施加
// 无来源（相关用例 skip），结算通道以已施加的诅咒状态（s.curses + curseUntil）为夹具。
function applyCurseState(s,...ids){
  s.curses=[...ids];
  if(s.enemy)s.enemy.curseUntil=s.elapsed+6;
}
function dummy(isBoss=false,skillId='fireball',curseIds=[]){
  const s=createGame('witch',732);
  s.level=100;equipGemAttributes(s);s.zoneId=s.highestZone=6;
  equipSkillGroup(s,skillId);
  s.running=true;advanceGame(s,.25);
  // Fireball's seeded first hit critically strikes and ignites the target.
  s.seed=1;
  Object.assign(s.enemy,{isBoss,hp:1e6,maxHp:1e6,interval:10});
  if(curseIds.length)applyCurseState(s,...curseIds);
  return s;
}
function strike(s){
  const stats=getStats(s);
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=stats.interval;
  s.mana=stats.manaCap;
  advanceGame(s,.25);
  assert.equal(s.lastHit?.at,s.elapsed);
  return s.lastHit;
}
function close(actual,expected){
  assert.ok(Math.abs(actual-expected)<1e-7,`${actual} vs ${expected}`);
}

test('two curse slots derive from effective source order; only one mark-class curse can fit',
  {skip:'curse-support-* 已删，诅咒来源顺序无来源'},()=>{
  const s=dummy(false,'fireball',['frailty','chains','rot','hunt','abyss']);
  assert.deepEqual(getStats(s).mechanicAccess.curseOrder,['frailty','chains']);
  assert.deepEqual(getStats(s).mechanicAccess.blockedCurses,['rot','hunt','abyss']);
  strike(s);
  assert.deepEqual(s.curses,['frailty','chains']);
  assert.equal(s.enemy.curseUntil,s.elapsed+6);

  const frailty=equippedGemGroups(s).flatMap(group=>group.supports)
    .find(member=>member.definition?.id==='curse-support-frailty');
  assert.ok(frailty);
  assert.ok(perform(s,'gem-unsocket',{slot:frailty.equipmentSlot,index:frailty.socketIndex}).ok);
  assert.deepEqual(getStats(s).mechanicAccess.curseOrder,['chains','rot']);
  assert.equal(s.enemy.curseUntil,s.elapsed+6,'an applied curse keeps its deadline when its source disappears');
  strike(s);
  assert.deepEqual(s.curses,['chains','rot']);

  const marked=dummy(false,'fireball',['hunt','abyss','frailty','chains']);
  assert.deepEqual(getStats(marked).mechanicAccess.curseOrder,['hunt','frailty']);
  assert.deepEqual(getStats(marked).mechanicAccess.blockedCurses,['abyss','chains']);
});

// Fireball hits and ignites with fire; Soulrend hits and applies native chaos DoT.
for(const boss of [false,true])for(const skill of ['fireball','soul-drain']){
  test(`${boss?'boss':'normal'} ${skill}: only curses halve; first hit, follow-up and tick use distinct channels`,()=>{
    const baseline=dummy(boss,skill),first=strike(baseline),second=strike(baseline),dot=baseline.lastDot;
    assert.equal(dot.at,baseline.elapsed);
    for(const id of ['frailty','abyss','rot','hunt']){
      const s=dummy(boss,skill);
      assert.deepEqual(strike(s),first);
      applyCurseState(s,id);
      const deadline=s.enemy.curseUntil;
      const hit=strike(s);
      assert.equal(s.enemy.curseUntil,deadline,'no curse source refreshes the deadline');
      const loss=(id==='frailty'&&skill==='fireball'||id==='abyss'&&skill==='soul-drain')
        ?cursePower(s,s.enemy,id,getStats(s)):0;
      close(hit.amount,second.amount*(id==='hunt'?1.12:1)+second.raw*loss);
      const rotPower=id==='rot'?cursePower(s,s.enemy,id,getStats(s)):0;
      close(s.lastDot.amount,dot.amount*(1+rotPower)+dot.raw*loss);
      close(s.enemy.hp,1e6-first.amount-hit.amount-s.lastDot.amount);
    }
  });
}

for(const boss of [false,true])test(`chains slows ${boss?'boss':'normal'} wind-up until the exact six-second boundary`,()=>{
  const s=dummy(boss,'fireball',['chains']);strike(s);
  applyCurseState(s,'chains');
  const start=s.enemyTimer;s.stunTimer=8;
  advanceGame(s,5.75);
  close(s.enemyTimer-start,5.75*(boss?.9:.8));
  const before=s.enemyTimer;advanceGame(s,.25);
  close(s.enemyTimer-before,.25);
});

test('periodic triggers cannot apply an automatic curse; a later main hit can',
  {skip:'mechanic-trigger-* 与 curse-support-* 已删，无自动施咒来源'},()=>{
  const s=dummy(false,'fireball',['hunt']);
  grantMechanicGem(s,'trigger','period');
  s.elapsed=2.75;s.deployments.elapsed=s.elapsed;s.attackTimer=0;advanceGame(s,.25);
  assert.equal(s.triggers.counts.period,1);assert.ok(!(s.enemy.curseUntil>s.elapsed));
  strike(s);assert.equal(s.enemy.curseUntil,s.elapsed+6);
  s.enemy.hp=.01;s.attackTimer=0;advanceGame(s,.25);assert.equal(s.enemy,null);
  advanceGame(s,.25);assert.deepEqual(s.curses,['hunt']);assert.ok(!(s.enemy.curseUntil>s.elapsed));
});

test('player death clears the target deadline while applied curses remain recorded',()=>{
  const s=dummy(false,'fireball',['chains','hunt']);strike(s);
  applyCurseState(s,'chains','hunt');
  assert.equal(s.enemy.curseUntil,s.elapsed+6);
  s.enemy.damage=1e6;s.enemyTimer=s.enemy.interval;s.seed=20000;
  advanceGame(s,.25);assert.equal(s.deaths,1);assert.equal(s.enemy,null);
  advanceGame(s,s.recovery+.25);
  assert.deepEqual(s.curses,['chains','hunt']);assert.ok(!(s.enemy.curseUntil>s.elapsed));
});

test('applied curses and deadlines survive reload and expire on the combat clock',()=>{
  const s=dummy(false,'fireball',['hunt','rot']);strike(s);
  applyCurseState(s,'hunt','rot');
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(getStats(restored).mechanicAccess.curseOrder,[]);
  assert.deepEqual(restored.curses,['hunt','rot']);
  assert.equal(restored.enemy.curseUntil,s.enemy.curseUntil);
  restored.running=false;claimOffline(restored,30);assert.equal(restored.elapsed,s.elapsed);
  restored.running=true;restored.stunTimer=8;advanceGame(restored,8);
  assert.ok(!(restored.enemy.curseUntil>restored.elapsed));
});

test('applied curse expiry and offline simulation match online combat',()=>{
  const live=dummy(false,'fireball',['hunt','rot']);strike(live);
  applyCurseState(live,'hunt','rot');
  const offline=deserializeGame(serializeGame(live));
  assert.deepEqual(offline.curses,['hunt','rot']);assert.equal(offline.enemy.curseUntil,live.elapsed+6);
  offline.running=false;claimOffline(offline,30);assert.equal(offline.elapsed,live.elapsed);
  offline.running=true;claimOffline(offline,8);
  for(let i=0;i<32;i++)advanceGame(live,.25);
  assert.ok(!(live.enemy.curseUntil>live.elapsed),'no source refreshes the curse');
  assert.deepEqual(offline.enemy,live.enemy);
  for(const key of ['lastHit','lastDot','seed','elapsed','mana'])assert.deepEqual(offline[key],live[key],key);
});
