import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,perform,serializeGame,tacticState} from '../src/core/engine.mjs';

function boss(){
  const s=createGame('warrior',742);
  s.zoneKills[0]=19;perform(s,'toggle');advanceGame(s,.25);
  assert.ok(s.enemy.isBoss);return s;
}
test('战术仅在探索时启动，独立冷却，暂停和存读档均不刷新',()=>{
  const s=createGame();assert.equal(perform(s,'ward').ok,false);perform(s,'toggle');
  assert.ok(perform(s,'ward').ok);assert.ok(perform(s,'flare').ok);advanceGame(s,2);
  assert.equal(perform(s,'ward').ok,false);perform(s,'toggle');advanceGame(s,60);
  const copy=deserializeGame(serializeGame(s));
  assert.deepEqual(tacticState(copy).ward,{remaining:1,cooldown:10});
  assert.deepEqual(tacticState(copy).flare,{remaining:2,cooldown:16});
  perform(copy,'toggle');advanceGame(copy,10);assert.ok(perform(copy,'ward').ok);assert.equal(perform(copy,'flare').ok,false);
  copy.recovery=1;advanceGame(copy,12);copy.recovery=1;assert.equal(perform(copy,'flare').ok,false);
});
test('首领读条考虑眩晕，护幕实减八成，燃烬提高直接命中',()=>{
  const a=boss(),b=structuredClone(a);assert.ok(tacticState(a).danger);a.enemy.stun=2;assert.equal(tacticState(a).danger,false);a.enemy.stun=0;
  const start=a.playerHp;
  a.attackTimer=10;b.attackTimer=10;
  perform(b,'ward');
  advanceGame(a,1);advanceGame(b,1);
  assert.ok(a.playerHp<start);
  // Compare the actual hit; passive recovery between impacts changes HP loss.
  assert.ok(Math.abs(b.lastWound.amount/a.lastWound.amount-.2)<1e-6);
  const c=boss(),d=structuredClone(c);c.enemy.interval=100;d.enemy.interval=100;c.enemy.hp=1e9;d.enemy.hp=1e9;
  perform(d,'flare');advanceGame(c,1);advanceGame(d,1);
  assert.ok(tacticState(d).flare.remaining>0);
  assert.ok(d.lastHit.amount>c.lastHit.amount*1.55);
});
test('离线与在线推进战术结果一致，倒下即失效，拒绝伪造计时',()=>{
  const a=boss();perform(a,'ward');perform(a,'flare');const b=structuredClone(a);
  advanceGame(a,60);claimOffline(b,60);assert.deepEqual(tacticState(a),tacticState(b));assert.equal(a.seed,b.seed);assert.equal(a.playerHp,b.playerHp);
  const c=boss();perform(c,'ward');c.enemy.damage=1e6;advanceGame(c,1);
  assert.equal(c.deaths,1);assert.equal(c.running,false);assert.equal(tacticState(c).ward.remaining,0);
  c.wardReadyAt=c.elapsed+999;assert.throws(()=>deserializeGame(serializeGame(c)),/战术/);
});

test('冻结与部分冻结的预警跟随行动速度，完整冻结阻止已蓄满的攻击',()=>{
  const frozen=boss(),plain=tacticState(frozen).impactIn;
  frozen.enemy.frozen=2;frozen.enemy.freezeActionLess=.5;
  const partial=tacticState(frozen).impactIn;
  frozen.enemy.freezeActionLess=1;
  assert.ok(tacticState(frozen).impactIn>partial);
  assert.ok(partial>plain);
  frozen.enemyTimer=frozen.enemy.interval*2;
  const swings=frozen.enemy.swings||0;
  advanceGame(frozen,.25);
  assert.equal(frozen.enemy.swings||0,swings);
});


