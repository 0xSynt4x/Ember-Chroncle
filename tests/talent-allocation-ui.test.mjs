import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {talentClickOutcome,canUnstageTalent} from '../src/ui/talent-view.mjs';
import {shortestTalentRoute,CLASS_START_NODES} from '../src/core/talent-tree.mjs';
import {createGame} from '../src/core/engine.mjs';

test('clicking a distant node only previews its shortest route, never stages the route',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:5,availablePoints:10,removable:false}),'preview');
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:2,availablePoints:10,removable:false}),'preview');
});

test('only an adjacent node stages exactly one point, and only with points left',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:1,availablePoints:1,removable:false}),'stage');
  assert.equal(talentClickOutcome({active:false,staged:false,routeLength:1,availablePoints:0,removable:false}),'preview');
  assert.equal(talentClickOutcome({active:true,staged:false,routeLength:0,availablePoints:1,removable:false}),'select');
});

test('staged points unstage one at a time without breaking the staged chain',()=>{
  const s=createGame('witch',44);
  const route=shortestTalentRoute(s.allocated,s.classId,'witch-0-10');
  assert.ok(route.length>=3);
  const staged=route.slice(0,3);
  // Middle point carries the chain: removing it would strand the third.
  assert.equal(canUnstageTalent(s.allocated,staged,staged[1]),false);
  assert.equal(canUnstageTalent(s.allocated,staged,staged[2]),true);
  assert.equal(talentClickOutcome({active:false,staged:true,routeLength:0,availablePoints:1,removable:false}),'select');
  assert.equal(talentClickOutcome({active:false,staged:true,routeLength:0,availablePoints:1,removable:true}),'unstage');
  assert.ok(CLASS_START_NODES.witch);
});

test('talent view has a confirm button and no whole-route allocate entry',()=>{
  const src=readFileSync(new URL('../src/ui/talent-view.mjs',import.meta.url),'utf8');
  assert.match(src,/确认加点/);
  assert.match(src,/最短路线/);
  assert.doesNotMatch(src,/分配路线|加入试点|试点模式/);
  // The only allocate-path call is the confirm-apply of staged points.
  assert.equal(src.match(/act\('allocate-path'/g).length,1);
});
