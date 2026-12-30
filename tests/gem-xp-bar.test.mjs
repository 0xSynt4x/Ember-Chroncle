import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {gemInstanceTip} from '../src/ui/gem-loadout-view.mjs';
import {gemXpBarHtml} from '../src/ui/gem-display.mjs';

test('gem xp bar shows per-instance progress and full at cap',()=>{
  assert.match(gemXpBarHtml({level:3,xp:500},20),/经验 500 \/ 1,000/);
  assert.match(gemXpBarHtml({level:3,xp:500},20),/inline-size:50\.0%/);
  assert.match(gemXpBarHtml({level:20,xp:0},20),/经验已满[\s\S]*inline-size:100\.0%/);
  assert.match(gemXpBarHtml({level:5,xp:999999},5),/经验已满/,'低上限宝石满级满条');
  assert.match(gemXpBarHtml({level:2,xp:99999},20),/inline-size:100\.0%/,'超阈值存量钳制不溢出');
});

test('hover card carries xp bar for the exact instance',()=>{
  const s=createGame('ranger',313);
  const inst=Object.values(s.gemInstances)[0];
  inst.level=3;inst.xp=250;
  const html=gemInstanceTip(s,inst.id,()=>'');
  assert.match(html,/gem-progress/);
  assert.match(html,/经验 250 \/ 1,000/);
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(app,/gemMeter|data-gem-bar/,'死代码经验条已删');
});
