import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {talentClickOutcome,canUnstageTalent,planSegmentFromEndpoints} from '../src/ui/talent-view.mjs';
import {shortestTalentRoute,CLASS_START_NODES,TREE_NODES} from '../src/core/talent-tree.mjs';
import {createGame} from '../src/core/engine.mjs';

test('clicking a distant node sets a planned endpoint, never stages the route',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,planned:false,routeLength:5,availablePoints:10,removable:false}),'plan');
  assert.equal(talentClickOutcome({active:false,staged:false,planned:false,routeLength:2,availablePoints:10,removable:false}),'plan');
  // A node already on the planned route just selects, no duplicate segment.
  assert.equal(talentClickOutcome({active:false,staged:false,planned:true,routeLength:5,availablePoints:10,removable:false}),'select');
});

test('only an adjacent node stages exactly one point, and only with points left',()=>{
  assert.equal(talentClickOutcome({active:false,staged:false,planned:false,routeLength:1,availablePoints:1,removable:false}),'stage');
  assert.equal(talentClickOutcome({active:false,staged:false,planned:false,routeLength:1,availablePoints:0,removable:false}),'plan');
  assert.equal(talentClickOutcome({active:true,staged:false,planned:false,routeLength:0,availablePoints:1,removable:false}),'select');
});

test('staged points unstage one at a time without breaking the staged chain',()=>{
  const s=createGame('witch',44);
  const route=shortestTalentRoute(s.allocated,s.classId,'witch-0-10');
  assert.ok(route.length>=3);
  const staged=route.slice(0,3);
  // Middle point carries the chain: removing it would strand the third.
  assert.equal(canUnstageTalent(s.allocated,staged,staged[1]),false);
  assert.equal(canUnstageTalent(s.allocated,staged,staged[2]),true);
  assert.equal(talentClickOutcome({active:false,staged:true,planned:false,routeLength:0,availablePoints:1,removable:false}),'select');
  assert.equal(talentClickOutcome({active:false,staged:true,planned:false,routeLength:0,availablePoints:1,removable:true}),'unstage');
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

test('next planned target continues from the nearest planned endpoint',()=>{
  const s=createGame('witch',44);
  // A far target and an intermediate planned endpoint on its shortest route.
  let route=null;
  for(const n of TREE_NODES){
    const r=shortestTalentRoute(s.allocated,s.classId,n.id);
    if(r.length>=6){route=r;break;}
  }
  assert.ok(route,'far route exists');
  const endpoint=route[1],target=route.at(-1);
  const already=new Set([...s.allocated,...route.slice(0,2)]);
  const next=planSegmentFromEndpoints([endpoint],s.classId,target,already);
  assert.equal(next.origin,endpoint);
  assert.deepEqual(next.segment,route.slice(2));
  // Chained plan is connected end to end and costs the full route once.
  const chained=[...route.slice(0,2),...next.newNodes];
  assert.deepEqual(chained,route);
  // With several endpoints the nearest one wins, not the first listed.
  const other=TREE_NODES.find(n=>n.id!==endpoint&&shortestTalentRoute([n.id],s.classId,target).length>next.segment.length+3);
  assert.ok(other,'farther endpoint exists');
  const nearest=planSegmentFromEndpoints([other.id,endpoint],s.classId,target,already);
  assert.equal(nearest.origin,endpoint);
  // Target already an endpoint adds nothing.
  assert.deepEqual(planSegmentFromEndpoints([target],s.classId,target,already).segment,[]);
});
