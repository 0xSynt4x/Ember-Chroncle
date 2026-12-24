import {writeFile} from 'node:fs/promises';
import {createGame,generateItem,perform,getStats,advanceGame,deserializeGame,serializeGame} from '../src/core/engine.mjs';
import {SLOTS,CURRENCIES,VERSION} from '../src/core/data.mjs';
import {generateMap,gemXpForLevel,mapBonuses,rollCurrencyDrops} from '../src/core/systems.mjs';
import {manage} from './long-balance.mjs';

function build(seed){const s=createGame('ranger',seed);s.level=100;s.highestZone=11;s.zoneId=11;s.bosses[11]=1;s.mapGiftClaimed=true;s.gold=10000000;
  for(const slot of SLOTS)s.equipment[slot.id]=generateItem(s,100,'rare',slot.id,slot.id==='weapon'?'bow':undefined);
  for(const gem of Object.values(s.gems))gem.level=20;manage(s);s.playerHp=getStats(s).maxHp;return s;}
function mapRun(tier,rarity,seed){
  const s=build(seed),map=generateMap(s,tier,rarity);map.quality=20;s.maps=[map];perform(s,'map-start',{id:map.id});const stats=getStats(s),quantity=mapBonuses(s).quantity;
  while(s.activeMap&&s.elapsed<7200)advanceGame(s,1);
  return {tier,rarity,seed,seconds:s.elapsed,kills:s.kills,deaths:s.deaths,complete:!s.activeMap&&s.kills>=20,quantity,dps:stats.dps,returnedSameTier:s.maps.some(m=>m.tier===tier),atlas:s.mapCompletions[tier-1]};
}
function mapMarathon(seed,hours=72){
  const s=build(seed);s.maps=[generateMap(s,5)];s.autoMaps=true;perform(s,'map-start',{id:s.maps[0].id});const checkpoints=[];
  for(let h=1;h<=hours;h++){advanceGame(s,3600);if([1,8,24,72].includes(h)){const st=getStats(s);checkpoints.push({hours:h,kills:s.kills,deaths:s.deaths,maps:s.maps.length,inventory:s.inventory.length,active:!!s.activeMap,dps:st.dps,hp:st.maxHp,gold:s.gold,currency:{...s.currency}});deserializeGame(serializeGame(s));}}
  return {seed,hours,checkpoints};
}
function thresholdDraw(id,draw){
  const undo=(value,shift,left)=>{let x=value;for(let k=shift;k<32;k+=shift)x^=left?value<<k:value>>>k;return x>>>0;};
  const inverse=x=>undo(undo(undo(x,5,true),17,false),13,true);
  let seed=draw;const count=CURRENCIES.findIndex(c=>c.id===id)+1;for(let i=0;i<count;i++)seed=inverse(seed);
  const s=createGame('ranger',1);s.seed=seed;s.currency[id]=0;rollCurrencyDrops(s,100);return s.currency[id]===1;
}
const maps=[];for(const tier of [1,8,16])for(const rarity of ['normal','rare'])for(const seed of [615,819,1171])maps.push(mapRun(tier,rarity,seed));
const marathons=[615,819,1171].map(seed=>mapMarathon(seed));
const curve=Array.from({length:19},(_,i)=>({level:i+1,nextLevelXp:gemXpForLevel(i+1)}));
const rareBoundaries=['exalt','divine','mirror','lock','fracture'].map(id=>{const c=CURRENCIES.find(c=>c.id===id),threshold=c.rate*4294967296;return {id,rate:c.rate,below:thresholdDraw(id,Math.max(1,Math.floor(threshold)-1)),above:thresholdDraw(id,Math.ceil(threshold)+1)};});
const gates={
  allMapTiersPlayable:maps.every(r=>r.complete),
  completionSustainsMaps:maps.every(r=>!r.complete||r.returnedSameTier),
  rareMapsMoreRiskReward:maps.filter(r=>r.rarity==='rare').every(r=>r.quantity>=.6&&r.seconds>=maps.find(n=>n.tier===r.tier&&n.seed===r.seed&&n.rarity==='normal').seconds),
  rareAtlasOnly:maps.every(r=>r.atlas===(r.rarity==='rare'&&r.complete)),
  longMapLoopBounded:marathons.every(r=>r.checkpoints.every(p=>p.maps<=48&&p.inventory<=80&&p.active&&p.dps<18000&&p.hp<20000)),
  exactRareThresholds:rareBoundaries.every(r=>r.below&&!r.above),
  substantialGemXp:curve.reduce((n,r)=>n+r.nextLevelXp,0)>100000000,
};
const report={version:'1.3.1',saveSchema:VERSION,method:'Actual quarter-second combat, seeded level-100 mixed gear/tree fixture; three seeds per T1/T8/T16 normal/rare. Three 72-hour automatic map chains. Exact xorshift inversion around ultra-rare thresholds; no claim that a zero-count sample proves rarity.',gates,curve,totalGemXp:curve.reduce((n,r)=>n+r.nextLevelXp,0),maps,marathons,rareBoundaries};
await writeFile(new URL('../reports/progression-balance-results.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify({gates,maps,rareBoundaries,totalGemXp:report.totalGemXp},null,2));if(Object.values(gates).some(v=>!v))process.exitCode=1;
