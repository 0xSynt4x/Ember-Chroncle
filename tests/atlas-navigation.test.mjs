import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform} from '../src/core/engine.mjs';

test('field offers one atlas link and atlas tools never link back to themselves',async t=>{
  globalThis.window={matchMedia:()=>({matches:true})};
  t.after(()=>{delete globalThis.window;});
  const {field,routeTools}=await import('../src/game/field.mjs');
  const empty=()=>'';
  const view=s=>field(s,{icon:empty,esc:String,hint:empty,landscape:empty,recentLoot:empty,logLines:empty});
  const s=createGame('ranger',42);
  assert.equal(view(s).match(/data-view="maps"/g)?.length,1);
  assert.doesNotMatch(routeTools(s,empty,true),/data-view="maps"/);
  s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  assert.ok(perform(s,'rift',{tier:6}).ok);
  const html=view(s);
  assert.equal(html.match(/data-view="maps"/g)?.length,1);
  assert.match(html,/data-view="maps"><span>裂隙 6 层 · 调整层数<\/span>/);
  assert.doesNotMatch(html,/data-action="zones"/);
});

test('travel from a rift or campaign keeps combat paused or running as chosen',()=>{
  const s=createGame('ranger',42);
  assert.equal(perform(s,'zone',{zoneId:1}).ok,false);
  s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  assert.ok(perform(s,'rift',{tier:5}).ok);
  assert.ok(perform(s,'zone',{zoneId:2}).ok);
  assert.deepEqual([s.zoneId,s.riftTier,s.running],[2,0,false]);
  assert.ok(perform(s,'toggle').ok);
  assert.ok(perform(s,'zone',{zoneId:1}).ok);
  assert.deepEqual([s.zoneId,s.running],[1,true]);
});
