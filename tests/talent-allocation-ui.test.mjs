import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {talentClickOutcome,canUnstageTalent} from '../src/ui/talent-view.mjs';
import {shortestTalentRoute,CLASS_START_NODES} from '../src/core/talent-tree.mjs';
import {createGame} from '../src/core/engine.mjs';

test('天赋规划去掉：远节点点击只选中，不定终点不暂存路线',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:5,availablePoints:10,removable:false}),'select');
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:2,availablePoints:10,removable:false}),'select');
  const src=readFileSync(new URL('../src/ui/talent-view.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/规划|描线|clear-plan|planSegments/);
});

test('原版加点保留：相邻逐点暂存，点数不足不暂存',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:1,availablePoints:1,removable:false}),'stage');
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:1,availablePoints:0,removable:false}),'select');
  assert.equal(talentClickOutcome({active:true,staged:false,routeLength:0,availablePoints:1,removable:false}),'select');
});

test('暂存点逐点撤销不破链',()=>{
  const s=createGame('witch',44);
  const route=shortestTalentRoute(s.allocated,s.classId,'witch-0-10');
  assert.ok(route.length>=3);
  const staged=route.slice(0,3);
  assert.equal(canUnstageTalent(s.allocated,staged,staged[1]),false);
  assert.equal(canUnstageTalent(s.allocated,staged,staged[2]),true);
  assert.equal(talentClickOutcome({active:false,staged:true,routeLength:0,availablePoints:1,removable:false}),'select');
  assert.equal(talentClickOutcome({active:false,staged:true,routeLength:0,availablePoints:1,removable:true}),'unstage');
  assert.ok(CLASS_START_NODES.witch);
});

test('确认加点按钮保留，无整条路线分配入口',()=>{
  const src=readFileSync(new URL('../src/ui/talent-view.mjs',import.meta.url),'utf8');
  assert.match(src,/确认加点/);
  assert.doesNotMatch(src,/分配路线|加入试点|试点模式/);
  assert.equal(src.match(/act\('allocate-path'/g).length,1);
});
