import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,estimateOffline,claimOffline} from '../src/core/engine.mjs';

const total=s=>Object.values(s.currency).reduce((a,b)=>a+b,0);

test('offline report currency equals actual stock increment incl. salvage shards',()=>{
  const s=createGame('witch',12345);
  s.running=true;s.level=25;s.zoneId=4;
  const before=total(s);
  const report=estimateOffline(s,3600);
  assert.ok(report.currency>0);
  assert.equal(report.currency,total(s)-before);
});

test('claimOffline report currency equals actual stock increment',()=>{
  const s=createGame('witch',999);
  s.running=true;
  const before=total(s);
  const report=claimOffline(s,120);
  assert.equal(report.currency,total(s)-before);
});
