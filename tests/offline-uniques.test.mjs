import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,estimateOffline,claimOffline,serializeGame,deserializeGame} from '../src/core/engine.mjs';

function farmer(seed){
  const s=createGame('witch',seed*7919);
  s.running=true;s.level=25;s.zoneId=4;
  return s;
}

test('long offline settlement rolls uniques at the online share and reports them',()=>{
  let uniques=0,drops=0;
  for(let seed=1;seed<=20;seed++){
    const s=farmer(seed);
    const report=estimateOffline(s,28800);
    // Calibrated rate: a sample with zero kills (died to the first
    // pack) settles zero; surviving samples generate at the cap.
    assert.ok(report.drops===0||report.drops>=200,`drops ${report.drops}`);
    // Report count is the actual generated count, auto-sold included.
    assert.equal(report.uniques,s.lootStats.uniques);
    uniques+=report.uniques;drops+=report.drops;
  }
  // Online member loot gives uniques ~3.7% of equipment; the offline
  // segment weighting must land in the same band, not at zero.
  const share=uniques/drops;
  assert.ok(share>.02&&share<.06,`offline unique share ${share}`);
});

test('offline uniques obey tier auto-sell like online drops',()=>{
  let generated=0,retained=0;
  for(let seed=1;seed<=20;seed++){
    const s=farmer(seed); // default: auto-sell T4 and below
    const report=estimateOffline(s,28800);
    generated+=report.uniques;
    retained+=s.inventory.filter(item=>item.rarity==='unique').length;
  }
  assert.ok(generated>0);
  // Most uniques are T4/T5 and must be auto-sold, not pile up.
  assert.ok(retained<generated/2,`retained ${retained} of ${generated}`);
});

test('claimOffline report uniques equals lootStats increment',()=>{
  const s=farmer(3);
  const before=s.lootStats.uniques;
  const report=claimOffline(s,120);
  assert.equal(report.uniques,s.lootStats.uniques-before);
});

test('old saves without lootStats.uniques load with zero',()=>{
  const s=createGame('witch',5);
  const raw=JSON.parse(serializeGame(s));
  delete raw.lootStats.uniques;
  const restored=deserializeGame(JSON.stringify(raw));
  assert.equal(restored.lootStats.uniques,0);
});
