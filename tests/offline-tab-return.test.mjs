import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,estimateOffline,claimOffline,OFFLINE_SETTLEMENT_THRESHOLD_SECONDS} from '../src/core/engine.mjs';

test('offline settlement threshold is early (10s) so tab return cannot freeze',()=>{
  assert.equal(OFFLINE_SETTLEMENT_THRESHOLD_SECONDS,10);
});

test('within threshold estimateOffline is the real simulation, identical to online',()=>{
  const a=createGame('duelist',11),b=structuredClone(a);
  a.running=b.running=true;
  const ra=estimateOffline(a,OFFLINE_SETTLEMENT_THRESHOLD_SECONDS);
  const rb=claimOffline(b,OFFLINE_SETTLEMENT_THRESHOLD_SECONDS);
  assert.equal(ra.kills,rb.kills);
  assert.deepEqual(a,b);
});

test('beyond threshold settlement is bounded: 10 minutes costs no more than the capped sample',()=>{
  const s=createGame('ranger',12345);s.running=true;
  const started=performance.now();
  const report=estimateOffline(s,600);
  const cost=performance.now()-started;
  assert.equal(report.seconds,600);
  assert.ok(report.kills>0);
  assert.ok(s.elapsed>=599&&s.elapsed<=601,`elapsed ${s.elapsed}`);
  // Fast model leaves no live enemy (settled, not tick-simulated).
  assert.equal(s.enemy,null);
  // Real-simulating 600s took ~6s on this VM class before the fix;
  // capped sample + model must stay far below that.
  assert.ok(cost<3000,`settlement cost ${Math.round(cost)}ms`);
});

test('long absence cost does not grow with absence length',()=>{
  const costs=[];
  for(const seconds of [120,3600,28800]){
    const s=createGame('witch',777);s.running=true;s.level=25;s.zoneId=4;
    const started=performance.now();
    const report=estimateOffline(s,seconds);
    costs.push(performance.now()-started);
    assert.equal(report.seconds,seconds);
    assert.ok(report.kills>0);
  }
  assert.ok(Math.max(...costs)<3000,`costs ${costs.map(c=>Math.round(c))}ms`);
});

test('app routes tab return and long frames through offline settlement at the threshold',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.match(app,/visibilitychange[\s\S]*?delta>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state\.running[\s\S]*?estimateOffline\(state,delta\)/);
  assert.match(app,/seconds>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state\.running[\s\S]*?estimateOffline\(state,seconds\)/);
  // No unbounded synchronous catch-up remains in the main loop.
  assert.doesNotMatch(app,/delta>30&&state\.running/);
});
