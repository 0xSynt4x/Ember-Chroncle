import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {allyView} from '../src/ui/ally-view.mjs';
import {DEFAULT_SPECTRE_ID, SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

function character(seed=4501){
  const state=createGame('scion',seed);
  state.level=100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  const selected=perform(state,'skill',{skillId:'raise-spectre'});
  assert.ok(selected.ok,selected.message);
  state.running=true;
  state.autoFlask=false;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:900_000_000,maxHp:900_000_000,damage:0,interval:10});
  return state;
}

test('PoB 的 244 种幽魂配置可选，并按选择的怪物档案自动召唤',()=>{
  assert.equal(SPECTRE_CATALOG.length,244);
  assert.equal(new Set(SPECTRE_CATALOG.map(entry=>entry.id)).size,244);
  const state=character();
  const id='Metadata/Monsters/Axis/AxisCaster';
  const profile=SPECTRE_CATALOG.find(entry=>entry.id===id);
  assert.ok(profile);
  const selected=perform(state,'ally',{id:'spectre',spectreId:id});
  assert.ok(selected.ok,selected.message);
  advanceGame(state,5);
  const spectre=state.allies.units.find(unit=>unit.family==='raise-spectre');
  assert.ok(spectre);
  assert.equal(spectre.actor,id);
  assert.equal(spectre.baseLife,profile.life);
  // Raise Spectre constantStats grant minions +30% elemental resistance on
  // top of the monster profile's own resistance.
  assert.equal(spectre.resistances.lightning,profile.lightningResist/100+.3);
  assert.ok(profile.skillList.some(skillId=>spectre.actionRules.some(action=>action.id===skillId)));
});

test('幽魂选择在存档读取后保留，并能继续自动召唤',()=>{
  const state=character(4502);
  const id='Metadata/Monsters/Axis/AxisCasterArc';
  assert.ok(perform(state,'ally',{id:'spectre',spectreId:id}).ok);
  const restored=deserializeGame(serializeGame(state));
  assert.equal(restored.allies.selectedSpectreId,id);
  assert.ok(restored.allies.units.every(unit=>unit.actor===id));
  advanceGame(restored,2);
  assert.equal(restored.allies.selectedSpectreId,id);
});

test('幽魂界面显示 PoB 怪物选择器和已选怪物',()=>{
  const state=character(4503);
  assert.ok(perform(state,'ally',{id:'spectre',spectreId:DEFAULT_SPECTRE_ID}).ok);
  const html=allyView(state,{},getStats(state));
  assert.match(html,/id="ally-spectre"/);
  assert.ok(html.includes('value="'+DEFAULT_SPECTRE_ID+'" selected'));
});
