import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,estimateOffline,claimOffline,offlineModelExpectedKills,OFFLINE_SETTLEMENT_THRESHOLD_SECONDS} from '../src/core/engine.mjs';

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

test('encounter model prices pack pools and rarity life, not one normal monster',()=>{
  const s=createGame('ranger',12345);s.running=true;
  const expected=offlineModelExpectedKills(s,600);
  // Old model priced an encounter at one normal monster's base life
  // and expected ~800 kills here; pack pool at original member life
  // (memberHpFactor=1, 2026-12-30) with combined DPS (Burning Arrow
  // ignite included, 2026-12-31) lands near the real rate (~49).
  assert.ok(expected>40&&expected<100,`expected ${expected}`);
});

test('calibrated offline rewards track the real simulation rate',()=>{
  const real=createGame('ranger',12345);real.running=true;
  const est=structuredClone(real);
  const realReport=claimOffline(real,300);
  const estReport=estimateOffline(est,300);
  const ratio=(a,b)=>a/Math.max(1,b);
  assert.ok(ratio(estReport.kills,realReport.kills)>.55
    &&ratio(estReport.kills,realReport.kills)<1.6,
    `kills est ${estReport.kills} real ${realReport.kills}`);
  assert.ok(ratio(estReport.xp,realReport.xp)>.5
    &&ratio(estReport.xp,realReport.xp)<1.8,
    `xp est ${estReport.xp} real ${realReport.xp}`);
  assert.ok(ratio(estReport.currency,realReport.currency)>.4
    &&ratio(estReport.currency,realReport.currency)<2.2,
    `currency est ${estReport.currency} real ${realReport.currency}`);
  assert.ok(ratio(estReport.drops,realReport.drops)>.4
    &&ratio(estReport.drops,realReport.drops)<2.2,
    `drops est ${estReport.drops} real ${realReport.drops}`);
  // Clock advances by the real absence, not the calibrated duration.
  assert.ok(Math.abs(est.elapsed-300)<1,`elapsed ${est.elapsed}`);
});

test('zero-rate sample calibrates to zero rewards but time still passes',()=>{
  const s=createGame('ranger',5);s.running=true;s.zoneId=80;
  const report=estimateOffline(s,600);
  assert.equal(report.kills,0);
  assert.equal(report.xp,0);
  assert.ok(Math.abs(s.elapsed-600)<1,`elapsed ${s.elapsed}`);
});

test('app routes tab return and long frames through offline settlement at the threshold',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.match(app,/visibilitychange[\s\S]*?delta>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state\.running[\s\S]*?estimateOffline\(state,delta\)/);
  assert.match(app,/seconds>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state\.running[\s\S]*?estimateOffline\(state,seconds\)/);
  // No unbounded synchronous catch-up remains in the main loop.
  assert.doesNotMatch(app,/delta>30&&state\.running/);
});
