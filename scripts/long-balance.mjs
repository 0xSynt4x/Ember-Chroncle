import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {CLASSES,SLOTS,TREE_NODES,ZONES,CURRENCIES} from '../src/core/data.mjs';
import {createGame,getStats,advanceGame,generateItem,perform,previewEquipment,compatibleHands,craftingFee,salvageValue,monsterStats,xpForLevel,passivePoints} from '../src/core/engine.mjs';
import {rollCurrencyDrops} from '../src/core/systems.mjs';
import {makePobMod,pobModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';

const rounded=n=>+n.toFixed(3);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const mitigation=st=>(.65*(1-st.reduction)+.35*(1-st.resistance))*(1-st.evasion);
export const buildScore=st=>st.dps*Math.sqrt(st.maxHp/mitigation(st))*(1+Math.min(.3,st.regen/st.maxHp*12));

export function manage(s,{craft=false}={}){
  let upgrades=0,spent=0;
  if(s.level>=8&&!s.supports.includes('force'))perform(s,'support',{id:'force'});
  if(s.level>=15&&!s.supports.includes('precision'))perform(s,'support',{id:'precision'});
  function consider(item){
    if(item.level>s.level+8)return;
    const preview=previewEquipment(s,item);if(!preview)return;
    const before=buildScore(getStats(s)),better=buildScore(preview)>before*1.002;
    if(better&&perform(s,'equip',{id:item.id}).ok)upgrades++;
  }
  for(const item of [...s.inventory])consider(item);
  for(const item of [...s.inventory])perform(s,'salvage',{id:item.id});
  while(passivePoints(s)>0){
    const options=TREE_NODES.filter(n=>n.id!=='root'&&!s.allocated.includes(n.id)&&n.connections.some(id=>s.allocated.includes(id)));
    const before=getStats(s);
    // Deterministic greedy allocation values offense and survival together.
    let best=null,bestGain=-Infinity;
    for(const node of options){s.allocated.push(node.id);const gain=buildScore(getStats(s))/buildScore(before);s.allocated.pop();if(gain>bestGain){best=node;bestGain=gain;}}
    if(!best||!perform(s,'allocate',{nodeId:best.id}).ok)break;
  }
  if(s.level>=20&&!s.ascendancy)perform(s,'ascend',{id:CLASSES.find(c=>c.id===s.classId).ascendancies[0].id});
  if(craft&&s.level>=20){
    // Spend at most one reroll per check and keep a 20% reserve. Failure is
    // retained: this policy cannot peek at RNG or restore a rejected reroll.
    const item=Object.values(s.equipment).filter(i=>i?.rarity==='rare').sort((a,b)=>a.level-b.level)[0];
    if(item){
      const price=CURRENCIES.find(c=>c.id==='chaos').price;
      if(s.currency.chaos===0&&s.gold>5*(price+craftingFee(item,'chaos')))perform(s,'buy',{currency:'chaos'});
      const before=s.gold;if(s.currency.chaos>0&&s.gold>5*craftingFee(item,'chaos'))perform(s,'craft',{id:item.id,currency:'chaos'});spent+=before-s.gold;
    }
  }
  return {upgrades,spent};
}

export function longProgression(seed=931,days=30,{cadence=600,craft=false,classId='ranger'}={}){
  const s=createGame(classId,seed);s.running=true;
  let upgrades=0,spent=0,highestRift=0,lastDeaths=0;
  const snapshots=[],checkpoints=[3600,14400,86400,7*86400,30*86400,90*86400].filter(t=>t<=days*86400);
  manage(s);
  for(let t=0;t<days*86400;){
    const dt=Math.min(t<14400?60:cadence,days*86400-t,checkpoints.find(c=>c>t)-t||Infinity);
    const beforeDeaths=s.deaths;advanceGame(s,dt);t+=dt;
    const result=manage(s,{craft});upgrades+=result.upgrades;spent+=result.spent;
    const stats=getStats(s);
    if(s.deaths>beforeDeaths){
      if(s.riftTier>0)perform(s,'rift',{tier:s.riftTier-1});
      else if(s.zoneId>0)perform(s,'zone',{zoneId:s.zoneId-1});
      lastDeaths=t;
    }else if(t-lastDeaths>=3600){
      const next=ZONES[Math.min(11,s.zoneId+1)],enemy=monsterStats(next,false,s.riftTier),boss=monsterStats(next,true,s.riftTier);
      const fightTime=enemy.maxHp/stats.dps;
      const incoming=enemy.damage/enemy.interval*mitigation(stats);
      const sustainable=incoming<=stats.regen+stats.maxHp*.035/Math.max(.25,fightTime);
      const bossLoss=Math.max(0,boss.damage/boss.interval*mitigation(stats)-stats.regen)*boss.maxHp/stats.dps;
      if(s.zoneId<11&&s.highestZone>s.zoneId&&s.level>=next.level-5&&sustainable&&bossLoss<stats.maxHp*.75)perform(s,'zone',{zoneId:s.zoneId+1});
      else if(s.zoneId===11&&s.bosses[11]>0&&s.riftTier<30){
        const e=monsterStats(next,false,s.riftTier+1),b=monsterStats(next,true,s.riftTier+1);
        const loss=Math.max(0,b.damage/b.interval*mitigation(stats)-stats.regen)*b.maxHp/stats.dps;
        if(e.damage/e.interval*mitigation(stats)<=stats.regen+stats.maxHp*.035/(e.maxHp/stats.dps)&&loss<stats.maxHp*.6){perform(s,'rift',{tier:s.riftTier+1});highestRift=Math.max(highestRift,s.riftTier);}
      }
    }
    if(checkpoints.includes(t))snapshots.push({hours:t/3600,level:s.level,xpProgress:rounded(s.xp/xpForLevel(s.level)),zone:s.zoneId+1,rift:s.riftTier,highestRift,kills:s.kills,deaths:s.deaths,dps:rounded(stats.dps),hp:stats.maxHp,gems:structuredClone(s.gems),supports:[...s.supports],gold:s.gold,currency:{...s.currency},upgrades,craftingGoldSpent:spent});
    if(!Object.values(stats).every(Number.isFinite)||s.gold<0||s.inventory.length>80)throw Error('Long simulation invariant failed');
  }
  return {seed,days,classId,cadence,craft,snapshots};
}

export function equipmentSample(perLevel=20000){
  const rows=[];const s=createGame('ranger',48191);
  for(const level of [1,28,48,68,85,100]){
    const slots=Object.fromEntries(SLOTS.map(x=>[x.id,0])),counts={4:0,5:0,6:0},tiers={1:0};let affixes=0,invalid=0,perfect=0;
    for(let i=0;i<perLevel;i++){
      const item=generateItem(s,level,'rare');slots[item.slot]++;
      const list=[...item.prefixes,...item.suffixes];
      counts[list.length]=(counts[list.length]||0)+1;
      if(list.length<4||list.length>6||item.prefixes.length>3||item.suffixes.length>3||affixesHaveGroupConflict(list))invalid++;
      for(const side of ['prefixes','suffixes'])for(const a of item[side]){
        affixes++;tiers[a.tier]=(tiers[a.tier]||0)+1;
        try { validatePobMod(item,side,a); }
        catch { invalid++; }
      }
      if(list.length===6&&list.every(a=>a.tier===1))perfect++;
    }
    rows.push({level,items:perLevel,slots,affixCounts:counts,tiers,totalAffixes:affixes,t1Rate:rounded(tiers[1]/affixes*100),sixAffixRate:rounded(counts[6]/perLevel*100),invalid,perfect});
  }
  return rows;
}

export function actualDropSample(){
  const s=createGame('ranger',615715);s.level=100;s.running=true;s.inventory=[];s.inventoryLimit=1000000;
  const initial={...s.currency},rarities={normal:0,magic:0,rare:0,unique:0},slots=Object.fromEntries(SLOTS.map(x=>[x.id,0]));
  // Level-100 player farming coast: only drop RNG is measured, not difficulty.
  while(s.kills<100000){advanceGame(s,3600);for(const i of s.inventory){rarities[i.rarity]++;slots[i.slot]++;}s.inventory=[];}
  return {kills:s.kills,bossKills:s.bossKills,drops:Object.values(rarities).reduce((a,b)=>a+b,0),rarities,slots,currency:Object.fromEntries(Object.entries(s.currency).map(([id,n])=>[id,n-initial[id]]))};
}

export function marginalAffixes(){
  const rows=[];
  for(const level of [20,50,100])for(const seed of [1,2,3,4,5]){
    const s=createGame('ranger',seed*819);s.level=level;s.skillId='split';
    for(const {id} of SLOTS){
      const item=generateItem(s,level,'rare',id,id==='weapon'?'bow':undefined);
      if(id!=='offhand'||compatibleHands(s.equipment.weapon,item))s.equipment[id]=item;
    }
    manage(s);
    const seen=new Set();
    for(const [slot,item] of Object.entries(s.equipment)){
      if(!item)continue;
      const probe={...item,prefixes:[],suffixes:[]};s.equipment[slot]=probe;
      const before=getStats(s);
      for(const def of pobModsForItem(probe).sort((a,b)=>a.tier-b.tier)){
        if(seen.has(def.series))continue;
        seen.add(def.series);
        const affix=makePobMod(probe,def.id,()=>.5);
        validatePobMod(probe,def.side,affix);
        probe[def.side].push(affix);
        const after=getStats(s);
        probe[def.side].pop();
        rows.push({level,seed,slot,id:def.id,series:def.series,stat:def.stat,tier:def.tier,values:affix.values,
          dpsGainPct:rounded((after.dps/before.dps-1)*100),
          ehpGainPct:rounded(((after.maxHp/mitigation(after))/(before.maxHp/mitigation(before))-1)*100),
          regenAdded:rounded(after.regen-before.regen),regenHpPerSecondPct:rounded((after.regen-before.regen)/before.maxHp*100)});
      }
      s.equipment[slot]=item;
    }
  }
  return rows;
}

export function economyAudit(){
  const rows=[];
  for(const level of [1,20,50,85,100]){
    const s=createGame('ranger',level);const item=generateItem(s,level,'normal');
    for(const currency of ['transmute','alchemy']){
      const rarity=currency==='alchemy'?'rare':'magic';
      const cost=CURRENCIES.find(c=>c.id===currency).price+craftingFee(item,currency),salvage=salvageValue({...item,rarity});
      rows.push({level,currency,cost,salvage,profit:salvage-cost});
    }
  }
  return rows;
}

export function currencySample(draws=10000000){
  const s=createGame('ranger',615779);for(const c of CURRENCIES)s.currency[c.id]=0;
  for(let i=0;i<draws;i++)rollCurrencyDrops(s,100);
  return {draws,areaLevel:100,quantity:0,inMap:false,rows:CURRENCIES.map(c=>({id:c.id,expected:draws*c.rate,observed:s.currency[c.id],z:(s.currency[c.id]-draws*c.rate)/Math.sqrt(draws*c.rate*(1-c.rate))}))};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
if(process.argv.includes('--probe')){
  console.log(JSON.stringify(longProgression(931,30),null,2));
}else{
  const equipment=equipmentSample(),drops=actualDropSample(),currencies=currencySample(),affixes=marginalAffixes(),economy=economyAudit();
  console.log('Equipment/drop/marginal samples complete. Starting long trajectories.');
  const trajectories=[];
  for(const seed of [931,1251,3821]){trajectories.push(longProgression(seed,30));console.log('30-day seed complete',seed);}
  trajectories.push(longProgression(931,90,{cadence:28800}));console.log('90-day unattended buffer trajectory complete');
  trajectories.push(longProgression(1251,30,{craft:true}));console.log('30-day crafting trajectory complete');
  const highest=equipment.at(-1),dropRate=drops.drops/drops.kills;
  const gates={
    noInvalidEquipment:equipment.every(r=>r.invalid===0),
    slotDistribution:equipment.every(r=>Object.values(r.slots).every(n=>Math.abs(n/r.items-.1)<.012)),
    highestItemLevelReachesTierOne:highest.tiers[1]>0,
    sixAffixNearEightPercent:equipment.every(r=>r.sixAffixRate>7&&r.sixAffixRate<9),
    actualDropRate:dropRate>.395&&dropRate<.417,
    currencyDistribution:currencies.rows.filter(r=>r.expected>=20).every(r=>Math.abs(r.z)<4.5),
    coastCannotDropGatedCurrency:CURRENCIES.filter(c=>c.minLevel>1).every(c=>drops.currency[c.id]===0),
    gemsHaveLongGrowthAndCap:trajectories.every(r=>r.snapshots.find(x=>x.hours===24).gems.split.level<20&&r.snapshots.find(x=>x.hours===720).gems.split.level<=20&&r.snapshots.find(x=>x.hours===720).gems.split.level>=15),
    noCraftSalvageArbitrage:economy.every(r=>r.profit<0),
    firstDayNotMaxed:trajectories.every(r=>r.snapshots.find(x=>x.hours===24).level<70),
    monthStillGrowing:trajectories.every(r=>r.snapshots.find(x=>x.hours===720).level<100),
    sustainedProgress:trajectories.every(r=>r.snapshots.find(x=>x.hours===720).level>r.snapshots.find(x=>x.hours===24).level),
    boundedPower:trajectories.every(r=>r.snapshots.every(x=>x.dps<10000*1.342*1.04*1.12*1.12&&x.hp<20000&&x.level<=100&&x.rift<=30)),
    noDeadOffensiveAffix:affixes.filter(r=>['damage','damagePct','attackSpeed','critChance','critMulti'].includes(r.stat)).every(r=>r.dpsGainPct>0&&r.dpsGainPct<20),
    noDeadDefensiveAffix:affixes.filter(r=>['maxHp','hpPct','armor','resistance','evasion'].includes(r.stat)).every(r=>r.ehpGainPct>0&&r.ehpGainPct<25),
  };
  const marginalSummary=Array.from(Map.groupBy(affixes,a=>a.series),([series,rows])=>({
    series,stat:rows[0].stat,
    ...Object.fromEntries(Array.from(Map.groupBy(rows,a=>a.level),([level,group])=>[`level${level}`,{
      dpsGainPct:rounded(mean(group.map(x=>x.dpsGainPct))),
      ehpGainPct:rounded(mean(group.map(x=>x.ehpGainPct))),
      regenHpPerSecondPct:rounded(mean(group.map(x=>x.regenHpPerSecondPct)))
    }]))
  }));
  const report={version:'1.3.1',method:{equipmentItems:equipment.reduce((n,r)=>n+r.items,0),actualKillSample:drops.kills,continuousDays:'3 × 30d @ 10min management; 1 × 90d @ 8h; 1 × 30d with crafting',strategy:'Greedy mixed offense/survival, legal adjacent talents, actual RNG retained. No optimal-build claim. 24h active simulation/day; real offline is capped at 8h per return.'},gates,equipment,drops,currencies,marginalSummary,affixes,economy,trajectories};
  await writeFile(new URL('../reports/long-balance-results.json',import.meta.url),JSON.stringify(report,null,2));
  console.log(JSON.stringify({gates,trajectories:trajectories.map(r=>({seed:r.seed,days:r.days,cadence:r.cadence,craft:r.craft,snapshots:r.snapshots}))},null,2));
  if(Object.values(gates).some(v=>!v))process.exitCode=1;
}

}
