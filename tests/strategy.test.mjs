import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {strategyView} from '../src/ui/strategy-view.mjs';

const rule=(when,action='flask',id='',value=1)=>({when,value,action,id});
function configure(s,rules,enabled=true){
  const result=perform(s,'strategy',{enabled,rules});
  assert.ok(result.ok,result.message);
  assert.equal(s.strategy.enabled,enabled);
  assert.deepEqual(s.strategy.rules,rules);
}
function fight(){
  const s=createGame('witch',732);s.level=100;s.running=true;s.autoFlask=false;
  const stats=getStats(s);s.playerHp=stats.maxHp;s.mana=stats.manaCap;
  advanceGame(s,.25);
  Object.assign(s.enemy,{isBoss:false,hp:1e7,maxHp:1e7,interval:10,damage:0});
  s.playerHp=getStats(s).maxHp;s.mana=getStats(s).manaCap;
  return s;
}

test('策略只允许生命药剂动作，并以原子方式拒绝技能和机制开关',()=>{
  const s=createGame('witch',732),first=rule('hp','flask','',40);
  configure(s,[first,rule('always')]);
  const before=structuredClone(s.strategy);
  for(const badRule of [rule('normal','skill','frost'),rule('always','aura','prism'),rule('normal','curse','hunt'),rule('normal','off','prism')]){
    assert.equal(perform(s,'strategy',{enabled:true,rules:[first,badRule]}).ok,false);
    assert.deepEqual(s.strategy,before);
  }
  for(const edit of [{enabled:1,rules:[first]},{enabled:true,rules:null},{enabled:true,rules:Array(9).fill(first)},
    {enabled:true,rules:[rule('phase','flask','',4)]},{enabled:true,rules:[rule('hp','flask','',0)]},
    {enabled:true,rules:[rule('mana','flask','',101)]},{enabled:true,rules:[rule('phase','flask','',1.5)]}]){
    assert.equal(perform(s,'strategy',edit).ok,false,JSON.stringify(edit));
    assert.deepEqual(s.strategy,before);
  }
  configure(s,[first],false);
});

test('战斗策略界面不提供主技能切换，说明装备中的主动技能组都会自动释放',()=>{
  const html=strategyView(createGame('witch',732),value=>String(value));
  assert.doesNotMatch(html,/切换主技能|value=\"skill:/);
  assert.match(html,/战斗策略 · 关 · 0\/8/);
  assert.match(html,/喝生命药剂/);
});

test('生命阈值策略使用药剂，自动药剂设置独立于策略开关',()=>{
  const s=fight();
  configure(s,[rule('hp','flask','',70)]);
  const chargesBefore=s.flaskCharges;
  advanceGame(s,.25);
  assert.equal(s.flaskCharges,chargesBefore);
  const stats=getStats(s);s.playerHp=stats.maxHp*.6;s.mana=stats.manaCap*.5;
  advanceGame(s,.25);
  assert.equal(s.flaskCharges,chargesBefore-10);
  advanceGame(s,2); // 药剂持续回复：小型生命药剂约 2.25 秒回过 80%
  assert.ok(s.playerHp>stats.maxHp*.8);

  const automatic=fight();automatic.autoFlask=true;automatic.playerHp=1;
  configure(automatic,[],false);
  // Slot flasks drink on their own setting/charges, independent of the
  // strategy switch (and of the legacy global flaskCharges pool).
  const slotBefore=automatic.flasks[0].charges;
  advanceGame(automatic,.25);
  assert.ok(automatic.flasks[0].charges<slotBefore);
  assert.ok(automatic.flasks[0].lifeRateUntil>automatic.elapsed);
  assert.deepEqual(automatic.strategy.log,[]);
});

test('当前策略和药剂冷却可存档读取，技能动作与畸形记录会被拒绝',()=>{
  const s=fight();configure(s,[rule('always')]);advanceGame(s,.25);
  assert.ok(s.strategy.log.length);
  assert.deepEqual(deserializeGame(serializeGame(s)).strategy,s.strategy);
  for(const patch of [
    {rules:[rule('phase','skill','frost',9)]},
    {log:[{at:999,text:'future'}]},
    {ready:{skill:999}},
    {rules:[rule('always','curse','hunt')]},
  ]){
    const bad=JSON.parse(serializeGame(s));Object.assign(bad.strategy,patch);
    assert.throws(()=>deserializeGame(serializeGame(bad)),/策略/);
  }
  const missing=JSON.parse(serializeGame(s));delete missing.strategy;
  assert.throws(()=>deserializeGame(serializeGame(missing)),/策略/);
});

test('暂停策略不产生动作，在线与离线结算保持相同药剂决策',()=>{
  const s=fight();configure(s,[rule('hp','flask','',80)]);
  s.running=false;const paused=structuredClone(s);
  advanceGame(s,60);assert.equal(claimOffline(s,60).seconds,0);assert.deepEqual(s,paused);

  s.running=true;s.playerHp=1;
  const online=structuredClone(s);claimOffline(s,120);
  for(let i=0;i<480;i++)advanceGame(online,.25);
  assert.ok(s.strategy.log.length>0);
  assert.deepEqual(s,online);
});
