import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {atlasPoints,atlasEffects,mapBonuses} from '../src/core/systems.mjs';

function mapped(){
  const s=createGame('witch',7);
  s.bosses[11]=1;s.highestZone=11;s.mapCompletions=Array(16).fill(true);
  return s;
}
test('异界天赋从中心连通分配，点数来自稀有地图首通',()=>{
  const s=mapped();
  assert.equal(atlasPoints(s),16);
  assert.equal(perform(s,'atlas',{id:'q3'}).ok,false,'不能跳过相邻节点');
  assert.ok(perform(s,'atlas',{id:'q1'}).ok);
  assert.ok(perform(s,'atlas',{id:'q2'}).ok);
  assert.equal(atlasPoints(s),14);
  assert.equal(atlasEffects(s).quantity,.02);
  assert.equal(perform(s,'atlas-refund',{id:'q1'}).ok,false,'不能断开后续节点');
  assert.ok(perform(s,'atlas-refund',{id:'q2'}).ok);
  assert.deepEqual(s.atlas,['q1']);
  assert.ok(perform(s,'atlas-reset').ok);
  assert.deepEqual(s.atlas,[]);
});
test('数量轮、鉴定者与漫游之径按原版结算',()=>{
  const s=mapped();
  for(const id of ['q1','q2','q3'])assert.ok(perform(s,'atlas',{id}).ok);
  assert.equal(atlasEffects(s).quantity,.03);
  assert.equal(atlasEffects(s).rarity,.03);
  assert.ok(perform(s,'atlas',{id:'meticulous'}).ok);
  const fx=atlasEffects(s);
  assert.equal(fx.quantity,0);
  assert.ok(Math.abs(fx.rarity-(.03+.03*3))<1e-9);
  const w=mapped();
  for(const id of ['q1','q2','q3','q4','q5','wandering'])assert.ok(perform(w,'atlas',{id}).ok);
  assert.equal(atlasEffects(w).quantity,.10,'小点效果 +100%');
});
test('塑山升阶与词缀效果进入地图结算',()=>{
  const s=mapped();
  for(const id of ['t1','t2','mountains'])assert.ok(perform(s,'atlas',{id}).ok);
  assert.equal(atlasEffects(s).tierChance,.25);
  for(const id of ['m1','m2','mounting'])assert.ok(perform(s,'atlas',{id}).ok);
  const map={tier:5,quality:0,mods:[{id:'fortified',value:.2},{id:'ferocious',value:.1}],atlasExtraMod:{id:'hasty',value:.05}};
  const bonuses=mapBonuses(s,map);
  assert.ok(Math.abs(bonuses.hp-(1+.2*1.06))<1e-9,'每条显式词缀 +2% 效果，含塑谷额外词缀');
});
test('异界存档校验拒绝断开或超点',()=>{
  const s=mapped();
  s.atlas=['q2'];
  assert.throws(()=>deserializeGame(serializeGame(s)),/异界天赋无效/);
  const over=mapped();
  over.mapCompletions=Array(16).fill(false);
  over.atlas=['q1'];
  assert.throws(()=>deserializeGame(serializeGame(over)),/异界天赋无效/);
});
