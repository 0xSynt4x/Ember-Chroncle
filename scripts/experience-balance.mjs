import {writeFile} from 'node:fs/promises';
import {createGame,generateItem,getStats,advanceGame,perform} from '../src/core/engine.mjs';
import {SLOTS,VERSION} from '../src/core/data.mjs';
import {generateMap,experienceSafeRange,experienceMultiplier,experienceRewards} from '../src/core/systems.mjs';
import {manage} from './long-balance.mjs';

const seconds=900,seeds=[615,819,1171],levels=[68,80,90,100];
function build(level,seed){
  const s=createGame('ranger',seed);s.level=level;s.highestZone=11;s.zoneId=11;s.bosses[11]=1;s.mapGiftClaimed=true;
  for(const slot of SLOTS)s.equipment[slot.id]=generateItem(s,Math.min(100,level+4),'rare',slot.id,slot.id==='weapon'?'bow':undefined);
  for(const gem of Object.values(s.gems))gem.level=20;manage(s);s.playerHp=getStats(s).maxHp;s.autoMaps=true;return s;
}
function run(playerLevel,tier,seed){
  const s=build(playerLevel,seed);s.maps=[generateMap(s,tier)];perform(s,'map-start',{id:s.maps[0].id});
  const reward=experienceRewards(s);let xp=0;
  for(let t=0;t<seconds;t+=10){
    // Hold the comparison character level fixed; bank the actual earned XP.
    // Gem levels/gear/tree are also fixed, not a progression or optimal build.
    s.xp=0;advanceGame(s,10);if(s.level!==playerLevel)throw Error('Benchmark level changed');xp+=s.xp;
    if(!s.activeMap)break;
  }
  return {playerLevel,tier,areaLevel:68+(tier-1)*2,seed,seconds,kills:s.kills,deaths:s.deaths,activeAtEnd:!!s.activeMap,xp,xpPerHour:Math.round(xp*3600/seconds),multiplier:reward.multiplier,normalXp:reward.normal};
}
const rows=[];for(const level of levels)for(let tier=1;tier<=16;tier++)for(const seed of seeds)rows.push(run(level,tier,seed));
const average=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const summary=levels.map(playerLevel=>{
  const tiers=Array.from({length:16},(_,i)=>{const samples=rows.filter(r=>r.playerLevel===playerLevel&&r.tier===i+1);return {tier:i+1,areaLevel:samples[0].areaLevel,meanXpPerHour:Math.round(average(samples.map(r=>r.xpPerHour))),meanDeaths:average(samples.map(r=>r.deaths)),survivingSeeds:samples.filter(r=>r.activeAtEnd).length};});
  const suitable=tiers.filter(r=>Math.abs(r.areaLevel-playerLevel)<=experienceSafeRange(playerLevel));
  const best=[...tiers].sort((a,b)=>b.meanXpPerHour-a.meanXpPerHour)[0];
  const bestSuitable=[...suitable].sort((a,b)=>b.meanXpPerHour-a.meanXpPerHour)[0];
  return {playerLevel,safeRange:experienceSafeRange(playerLevel),best,bestSuitable,t1:tiers[0],tiers};
});
const gates={
  fullExperienceNearLevel:levels.every(p=>Array.from({length:100},(_,i)=>i+1).filter(a=>Math.abs(a-p)<=experienceSafeRange(p)).every(a=>experienceMultiplier(p,a)===1)),
  t1OverlevelAtMostOnePercent:experienceMultiplier(100,68)===.01,
  distantUnderlevelAlsoReduced:experienceMultiplier(1,98)===.01&&experienceMultiplier(50,98)<.02,
  suitableMapsBeatLowTierAt90And100:summary.filter(s=>s.playerLevel>=90).every(s=>s.bestSuitable.meanXpPerHour>s.t1.meanXpPerHour*3),
  optimumNotFarBelowPlayer:summary.every(s=>s.best.areaLevel>=Math.min(98,s.playerLevel)-experienceSafeRange(s.playerLevel)-2),
  lowTierStillViableForItsLevel:summary.find(s=>s.playerLevel===68).t1.survivingSeeds===3,
  allActualRewardsFinite:rows.every(r=>Number.isFinite(r.xpPerHour)&&r.xpPerHour>=0&&r.normalXp>=0),
};
const report={version:'1.3.1',saveSchema:VERSION,method:'192 actual 15-minute fixed-build map comparisons: four character levels, all 16 tiers, three seeds. Normal maps, zero quality/atlas. Banking real XP every 10 seconds holds character level fixed; max-level gems and deterministic legal gear/tree are comparison fixtures. XP/hour includes deaths; a consumed six-portal map stops earning for the rest of the window. Not an optimal-build or drop-rate claim.',seconds,seeds,gates,summary,rows};
await writeFile(new URL('../reports/experience-balance-results.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({gates,summary:summary.map(({tiers,...row})=>row)},null,2));if(Object.values(gates).some(v=>!v))process.exitCode=1;
