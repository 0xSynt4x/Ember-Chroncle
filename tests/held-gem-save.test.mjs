import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,
  serializeGame,validateSaveState} from '../src/core/engine.mjs';
import {CHARACTER_KEY,CharacterStore} from '../src/core/character-store.mjs';
import {applyBase,baseDefinition} from '../src/items/item-bases.mjs';
import {POB_UNIQUES,applyPobUnique} from '../src/items/pob-uniques.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {beginHeld,restoreHeld,stageHeld,unstageHeld} from '../src/ui/held-slot.mjs';

function blightCharacter(){
  const state=createGame('witch',2079);
  const definition=POB_UNIQUES.find(item=>item.english==='Tabula Rasa');
  const body=generateItem(state,definition.dropLevel,'normal','body');
  applyBase(body,baseDefinition(definition));
  applyPobUnique(body,definition.id,()=>0);
  state.inventory.push(body);
  assert.ok(perform(state,'equip',{id:body.id}).ok);
  const blight=createGemInstance(state,'pob-vaal-blight');
  const surge=createGemInstance(state,'pob-support-arcane-surge');
  for(const [index,gem] of [blight,surge].entries())
    assert.ok(perform(state,'gem-socket',{slot:'body',index,id:gem.id}).ok);
  state.running=true;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e8,maxHp:1e8,damage:0,interval:10});
  state.enemy.pack.lastHp=1e8;
  gemRuntimeFor(state,blight.id).actionTimer=100;
  advanceGame(state,.25);
  state.running=false;
  assert.ok(state.pobActiveSkillState[blight.id].stage>0);
  assert.ok(state.enemy.ailments.some(effect=>effect.instanceId===blight.id));
  validateSaveState(state);
  return {state,body,blight,surge};
}

const pick=(state,body,gem,index)=>beginHeld(state,
  {kind:'gem',id:gem.id,from:'socket',itemId:body.id,slot:'body',index});

test('白袍瓦尔枯萎与秘术增强，手持卸回仓库后可立即保存并读取',()=>{
  const {state,body,blight}=blightCharacter();
  const held=pick(state,body,blight,0);
  assert.equal(body.sockets.gemIds[0],null,'拿起后原孔确实为空');
  stageHeld(state,held);
  assert.equal(body.sockets.gemIds[0],blight.id,'提交前恢复来源，卸石走完整事务');
  assert.ok(perform(state,'gem-unsocket',{itemId:body.id,index:0}).ok);
  assert.equal(state.pobActiveSkillState[blight.id],undefined);
  assert.ok(state.enemy.ailments.every(effect=>effect.instanceId!==blight.id));
  const values=new Map();
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const store=new CharacterStore(storage),id=store.create(state,'枯萎卸石');
  store.save(id,state);
  const loaded=new CharacterStore(storage).load(id);
  assert.equal(loaded.equipment.body.sockets.gemIds[0],null);
  assert.ok(loaded.gemInstances[blight.id]);
  assert.ok(values.get(CHARACTER_KEY));
  const corrupted=structuredClone(state);
  corrupted.pobActiveSkillState[blight.id]={};
  assert.throws(()=>validateSaveState(corrupted),/主动技能/,
    '仍拒绝真的无装备来源主动状态，不放宽写读校验');
});

test('孔内主动与辅助经光标交换仍在原孔互换，保存不丢石或动作来源',()=>{
  const {state,body,blight,surge}=blightCharacter();
  const held=pick(state,body,blight,0);
  stageHeld(state,held);
  assert.ok(perform(state,'gem-socket',{itemId:body.id,index:1,id:blight.id}).ok);
  assert.deepEqual(body.sockets.gemIds.slice(0,2),[surge.id,blight.id]);
  validateSaveState(state);
  const loaded=deserializeGame(serializeGame(state));
  assert.deepEqual(loaded.equipment.body.sockets.gemIds,body.sockets.gemIds);
  assert.deepEqual(loaded.pobActiveSkillState[blight.id],state.pobActiveSkillState[blight.id]);
  assert.equal(Object.values(loaded.equipment).filter(Boolean)
    .flatMap(item=>item.sockets?.gemIds||[]).filter(id=>id===blight.id).length,1);
});

test('手持宝石提交失败撤回临时来源，取消仍可原位还原并保存',()=>{
  const {state,body,blight}=blightCharacter();
  const held=pick(state,body,blight,0);
  const active=structuredClone(state.pobActiveSkillState[blight.id]);
  stageHeld(state,held);
  const result=perform(state,'gem-socket',{itemId:body.id,index:99,id:blight.id});
  assert.equal(result.ok,false);
  unstageHeld(state,held);
  assert.equal(body.sockets.gemIds[0],null);
  assert.deepEqual(state.pobActiveSkillState[blight.id],active);
  restoreHeld(state,held);
  assert.equal(body.sockets.gemIds[0],blight.id);
  validateSaveState(state);
});

test('主动石经光标移入未装备物品的孔，清除旧动作且对换的石头仍装备',()=>{
  const {state,body,blight}=blightCharacter();
  const helmet=generateItem(state,1,'normal','helmet');
  helmet.sockets=createSocketLayout(['白'],[[0]]);
  state.inventory.push(helmet);
  const fireball=createGemInstance(state,'fireball');
  assert.ok(perform(state,'gem-socket',{itemId:helmet.id,index:0,id:fireball.id}).ok);
  const held=pick(state,body,blight,0);
  stageHeld(state,held);
  assert.ok(perform(state,'gem-socket',{itemId:helmet.id,index:0,id:blight.id}).ok);
  assert.equal(body.sockets.gemIds[0],fireball.id);
  assert.equal(helmet.sockets.gemIds[0],blight.id);
  assert.equal(state.pobActiveSkillState[blight.id],undefined);
  assert.ok(state.enemy.ailments.every(effect=>effect.instanceId!==blight.id));
  validateSaveState(state);
  const loaded=deserializeGame(serializeGame(state));
  assert.equal(loaded.inventory.find(item=>item.id===helmet.id).sockets.gemIds[0],blight.id);
});
