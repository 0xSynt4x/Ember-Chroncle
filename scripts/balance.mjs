import {CLASSES,SKILLS,SLOTS,TREE_NODES,ZONES,VERSION} from '../src/core/data.mjs';
import {createGame,getStats,advanceGame,generateItem,perform,previewEquipment,passivePoints} from '../src/core/engine.mjs';
import {CLASS_RULES} from '../src/core/class-rules.mjs';
import {pathToFileURL} from 'node:url';

export function benchmark({seeds=10,seconds=600}={}){
  const rows=[];
  for(const level of [1,20,50,80]){
    const zone=[0,3,7,11][[1,20,50,80].indexOf(level)];
    for(const cls of CLASSES){
      let kills=0,deaths=0,dps=0;
      for(let seed=1;seed<=seeds;seed++){
        // Class-specific basic skills/weapons now form part of class identity.
        // These rows compare legal starter archetypes, not isolated class bonuses.
        const s=createGame(cls.id,seed*971);s.level=level;s.zoneId=zone;s.highestZone=zone;
        for(const slot of SLOTS)s.equipment[slot.id]=generateItem(s,level,level===1?'normal':'rare',slot.id,slot.id==='weapon'?CLASS_RULES[cls.id].weapon:undefined);
        const budget=passivePoints(s);let spent=0;
        for(let step=0;step<11&&spent<budget;step++)for(const c of CLASSES)for(let route=0;route<3&&spent<budget;route++){
          const nodeId=`${c.id}-${route}-${step}`;if(perform(s,'allocate',{nodeId}).ok)spent++;
        }
        s.playerHp=getStats(s).maxHp;dps+=getStats(s).dps;s.running=true;advanceGame(s,seconds);kills+=s.kills;deaths+=s.deaths;
      }
      rows.push({level,zone:ZONES[zone].name,classId:cls.id,class:cls.name,meanDps:+(dps/seeds).toFixed(2),meanKills:+(kills/seeds).toFixed(1),meanDeaths:+(deaths/seeds).toFixed(1)});
    }
  }
  return rows;
}
export function progression(seed=931){
  const s=createGame('ranger',seed);s.running=true;s.autoSalvage='off';
  const snapshots=[];
  // A simple transparent gearing bot, not an optimal solver. Every minute,
  // equip candidates that improve a mixed offense/defense score by >0.5%.
  const score=stats=>stats.dps*Math.sqrt(stats.maxHp)*(1+stats.evasion)*Math.sqrt(1/(1-stats.reduction));
  for(let minute=1;minute<=240;minute++){
    advanceGame(s,60);
    for(const candidate of [...s.inventory]){
      if(candidate.level>s.level+8)continue;
      const preview=previewEquipment(s,candidate);if(!preview)continue;
      const before=score(getStats(s)),after=score(preview);
      if(after>before*1.005)perform(s,'equip',{id:candidate.id});
    }
    for(const item of [...s.inventory])perform(s,'salvage',{id:item.id});
    const available=passivePoints(s);
    for(let i=0;i<available;i++){
      const options=TREE_NODES.filter(n=>n.id!=='root'&&!s.allocated.includes(n.id)&&n.connections.some(id=>s.allocated.includes(id)));
      const pick=options.find(n=>n.branch===(i%3?'ranger':'warrior'))||options[0];if(pick)perform(s,'allocate',{nodeId:pick.id});
    }
    // Advance only if the current zone is comfortable. Retreat after
    // repeated deaths rather than counting suicides as meaningful progress.
    if(s.level>=20&&!s.ascendancy)perform(s,'ascend',{id:'deadeye'});
    const enemy=ZONES[Math.min(11,s.zoneId+1)];
    if(s.highestZone>s.zoneId&&s.level>=enemy.level-3&&getStats(s).dps>=(60+enemy.level*13)*Math.pow(1.025,enemy.level)/6)perform(s,'zone',{zoneId:s.zoneId+1});
    if([10,30,60,120,240].includes(minute))snapshots.push({minutes:minute,level:s.level,zone:s.zoneId+1,zoneName:ZONES[s.zoneId].name,kills:s.kills,deaths:s.deaths,dps:+getStats(s).dps.toFixed(1),hp:getStats(s).maxHp});
  }
  return snapshots;
}
export function specializationBenchmarks(){
  const ascensions=[],skills=[],rifts=[],pressure=[];
  function fixture(classId,seed,level=50){
    const s=createGame(classId,seed*971);s.level=level;s.zoneId=8;s.highestZone=11;
    for(const slot of SLOTS)s.equipment[slot.id]=generateItem(s,level,'rare',slot.id,slot.id==='weapon'?CLASS_RULES[classId].weapon:undefined);
    // Same breadth-first passive allocation for every option at this level.
    for(let step=0;step<11&&passivePoints(s)>0;step++)for(const cls of CLASSES)for(let route=0;route<3&&passivePoints(s)>0;route++)perform(s,'allocate',{nodeId:`${cls.id}-${route}-${step}`});
    s.playerHp=getStats(s).maxHp;return s;
  }
  for(const cls of CLASSES)for(const asc of cls.ascendancies){
    let kills=0,deaths=0;
    for(let seed=1;seed<=5;seed++){const s=fixture(cls.id,seed);perform(s,'ascend',{id:asc.id});s.running=true;advanceGame(s,600);kills+=s.kills;deaths+=s.deaths;}
    ascensions.push({class:cls.name,ascendancy:asc.name,meanKills:kills/5,meanDeaths:deaths/5});
  }
  for(const skill of SKILLS){
    let kills=0,deaths=0;
    for(let seed=1;seed<=5;seed++){const s=fixture('scion',seed);s.equipment.weapon=generateItem(s,50,'rare','weapon',skill.weapons[0]);if(!perform(s,'skill',{skillId:skill.id}).ok)throw Error(`Invalid skill fixture: ${skill.id}`);s.playerHp=getStats(s).maxHp;s.running=true;advanceGame(s,600);kills+=s.kills;deaths+=s.deaths;}
    skills.push({skill:skill.name,meanKills:kills/5,meanDeaths:deaths/5});
  }
  for(const tier of [0,5,10,15,20,30]){
    let kills=0,deaths=0;
    let paused=0;
    for(let seed=1;seed<=5;seed++){
      const s=fixture('ranger',seed,100);s.bosses[11]=1;perform(s,'rift',{tier});perform(s,'ascend',{id:'deadeye'});
      s.playerHp=getStats(s).maxHp;s.running=true;advanceGame(s,600);
      if(s.riftTier!==tier||s.zoneId!==11)throw Error(`Rift ${tier}: benchmark left the target area`);
      kills+=s.zoneKills[11];deaths+=s.deaths;if(!s.running)paused++;
    }
    rifts.push({tier,meanKills:kills/5,meanDeaths:deaths/5,paused});
  }
  for(const cls of CLASSES)for(const asc of cls.ascendancies){
    let kills=0,deaths=0;
    for(let seed=1;seed<=5;seed++){const s=fixture(cls.id,seed,100);s.bosses[11]=1;perform(s,'rift',{tier:10});perform(s,'ascend',{id:asc.id});s.playerHp=getStats(s).maxHp;s.running=true;advanceGame(s,600);kills+=s.kills;deaths+=s.deaths;}
    pressure.push({class:cls.name,ascendancy:asc.name,meanKills:kills/5,meanDeaths:deaths/5});
  }
  return {seeds:5,seconds:600,ascensions,skills,rifts,pressure};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=benchmark(),growth=progression(),specializations=specializationBenchmarks();console.table(rows);console.log('Progression (4 hours):');console.table(growth);
  const spreads=[1,20,50,80].map(level=>{const r=rows.filter(r=>r.level===level),kills=r.map(r=>r.meanKills);return {level,killSpreadPct:+((Math.max(...kills)/Math.min(...kills)-1)*100).toFixed(2),maxMeanDeaths:Math.max(...r.map(r=>r.meanDeaths))};});
  console.log('Ascendancies:');console.table(specializations.ascensions);console.log('Skills:');console.table(specializations.skills);console.log('Rift difficulty:');console.table(specializations.rifts);
  const spread=list=>+((Math.max(...list.map(r=>r.meanKills))/Math.min(...list.map(r=>r.meanKills))-1)*100).toFixed(2);
  const specializationSpreads={ascendancyPct:spread(specializations.ascensions),skillsPct:spread(specializations.skills),pressureAscendancyPct:spread(specializations.pressure)};
  const gates={allClassesPlayable:rows.every(r=>r.meanKills>0&&Number.isFinite(r.meanDps)),starterClassesSurvive:rows.filter(r=>r.level===1).every(r=>r.meanDeaths===0),allSkillsPlayable:specializations.skills.every(r=>r.meanKills>0),riftDifficultyMonotonic:specializations.rifts.every((r,i,a)=>i===0||r.meanKills<=a[i-1].meanKills)};
  const report={version:'2.0.0',saveSchema:VERSION,method:'Legal class-specific basic weapons/skills with seeded full benchmark gear; skill rows use scion and a compatible weapon. Spreads describe different archetypes and are informational. Fresh one-weapon starts are tested separately.',seeds:10,seconds:600,rows,spreads,specializationSpreads,gates,progression:growth,specializations};
  if(process.argv.includes('--json')){const {writeFile}=await import('node:fs/promises');await writeFile(new URL('../reports/balance-results.json',import.meta.url),JSON.stringify(report,null,2));}
  console.log(JSON.stringify(report,null,2));
  console.log('Balance gates:',gates);
  if(Object.values(gates).some(passed=>!passed))process.exitCode=1;
}
