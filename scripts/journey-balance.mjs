// node scripts/journey-balance.mjs [--base=work/ember-v2-original] [--hours=12] [--seed=931]
//   [--classes=warrior,ranger] [--modes=managed,auto,idle] [--json]
// No save files, invented drops or head starts. The clock only moves via advanceGame.
// managed = periodic build & travel decisions; auto = toggle travel only; idle = start only.
// Times are first observations (15 s cadence for the first two hours up to L20,
// 15 s on managed campaign pushes and 5 s inside maps). --json prints one row per run.
import { parseArgs } from 'node:util';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const options = { base:{type:'string'}, hours:{type:'string',default:'12'}, seed:{type:'string',default:'931'},
  classes:{type:'string'}, modes:{type:'string',default:'managed,auto,idle'}, json:{type:'boolean'} };
const {values:args} = parseArgs({options});
const source = args.base ? pathToFileURL(resolve(args.base) + '/') : new URL('../src/',import.meta.url);
const modulePaths={engine:'core/engine.mjs',data:'core/data.mjs','class-rules':'core/class-rules.mjs','skill-data':'skills/skill-data.mjs',systems:'core/systems.mjs'};
const load = name => import(new URL(args.base ? name+'.mjs' : modulePaths[name],source));
const {createGame,advanceGame,perform,getStats,passivePoints,monsterStats,craftPreflight,xpForLevel} = await load('engine');
const {CLASSES,ZONES,TREE_NODES,SKILLS,SUPPORTS} = await load('data');
const {canUseWeapon} = await load('class-rules');
const {canUseSkill,canSupport,SUPPORT_LIMIT,supportsConflict} = await load('skill-data');
const {experienceMultiplier,experienceRewards,atlasPoints} = await load('systems');
const ids = CLASSES.map(c=>c.id), classes = args.classes?.split(',') ?? ids, modes = args.modes.split(',');
const seed = Number(args.seed), end = Math.round(Number(args.hours)*3600);
if (!Number.isInteger(seed) || seed < 1 || seed > 0xffffffff || !(end>=1 && end<=72*3600) ||
    !classes.every(id=>ids.includes(id)) || !modes.every(id=>['managed','auto','idle'].includes(id)))
  throw Error('Expected a nonzero uint32 seed, 1 second to 72 hours, known classes and managed,auto,idle modes.');
const nodes = new Map(TREE_NODES.map(n=>[n.id,n]));
const gems = new Map(SUPPORTS.map(g=>[g.id,g]));
const lastZone = ZONES.length-1;
const round = x=>Math.round(x*100)/100;
const marks = [60,300,480,600,1800,3600,7200,14400,28800,43200,86400,172800,259200].filter(t=>t<end).concat(end);

function act(s,type,params){
  const r = perform(s,type,params);
  if(!r.ok) throw Error(`${s.classId} @${s.elapsed}s: ${type} ${JSON.stringify(params)}: ${r.message}`);
}
// Preview alternative builds without touching live game state. Use effective life as
// a tie-breaker. Only the pre-bounty engine omitted innate hit repeats/double damage.
function score(s){
  const st=getStats(s), fx=s.bounties ? {} : SKILLS.find(k=>k.id===s.skillId).effects;
  const incoming=(1-st.evasion)*(.65*(1-st.reduction)*(1-st.block)+.35*(1-st.resistance)*(1-st.spellBlock));
  const hp=(st.maxHp+st.barrierMax*.6+st.regen*6)/incoming;
  return st.dps*(fx.repeat||1)*(1+(fx.doubleDamage||0))*Math.pow(hp,.45);
}
function bestOf(list,rate){
  let best, high=-Infinity;
  for(const v of list){const value=rate(v); if(value>high){best=v;high=value;}}
  return best;
}
function links(s,skill){
  const priorities=skill.tags.includes('法术') ? 'echo faster-casting controlled elemental-focus added-lightning added-cold combustion precision' :
    skill.tags.includes('近战') ? 'multistrike haste fortify added-fire guard force melee-physical precision' :
    'haste projectiles added-fire added-lightning guard added-cold precision';
  const chosen=[];
  for(const id of priorities.split(' ')){
    const g=gems.get(id);
    if(g && s.level>=g.unlockLevel && canSupport(g,skill) && !supportsConflict([...chosen,id]))chosen.push(id);
    if(chosen.length===SUPPORT_LIMIT)break;
  }
  return chosen;
}
function loadout(s,weapon){
  const state={...s,equipment:{...s.equipment,weapon}};
  const choices=SKILLS.filter(k=>k.unlockLevel<=s.level && canUseSkill(k,weapon.weaponType));
  return bestOf(choices.map(skill=>{
    const supports=links(s,skill);
    return {skillId:skill.id,supports,value:score({...state,skillId:skill.id,supports})};
  }),c=>c.value);
}
function claimFirsts(s,stats){
  if(!s.bounties)return;
  // Explicit first-clear offers only: don't spend marks or gold. Keep class weapon
  // identity; fill missing slots between substantial main-hand upgrades.
  const filled=new Set(Object.keys(s.equipment).filter(slot=>s.equipment[slot]));
  for(const item of s.inventory)filled.add(item.slot);
  let weaponLevel=s.equipment.weapon.level;
  for(const {id:zoneId,level} of ZONES){
    if(!s.bosses[zoneId] || s.bounties[zoneId].firstClaimed || s.inventory.length>=s.inventoryLimit)continue;
    const target=Math.min(level+2,s.level+8);
    const empty=Object.keys(s.equipment).find(slot=>!filled.has(slot));
    const slot=(weaponLevel===1 || target>=weaponLevel+8 || !empty)?'weapon':empty;
    act(s,'bounty',{kind:'first',zoneId,slot});
    filled.add(slot);
    if(slot==='weapon')weaponLevel=target;
    stats.bounties++;
  }
}
function manage(s,stats){
  claimFirsts(s,stats);
  const drops=[...s.inventory].filter(i=>!i.protected && i.level<=s.level+8);
  let weapon=s.equipment.weapon, build=loadout(s,weapon);
  for(const i of drops){
    if(i.slot!=='weapon' || !canUseWeapon(s.classId,i.weaponType))continue;
    const other=loadout(s,i);
    if(other && other.value>build.value*1.005){weapon=i;build=other;}
  }
  if(weapon!==s.equipment.weapon){act(s,'equip',{id:weapon.id});stats.swaps++;}
  if(s.skillId!==build.skillId)act(s,'skill',{skillId:build.skillId});
  for(const id of [...s.supports])if(!build.supports.includes(id))act(s,'support',{id});
  for(const id of build.supports)if(!s.supports.includes(id))act(s,'support',{id});
  if(s.level>=20 && !s.ascendancy){
    const choices=CLASSES.find(c=>c.id===s.classId).ascendancies;
    act(s,'ascend',{id:bestOf(choices,c=>score({...s,ascendancy:c.id})).id});
  }
  while(passivePoints(s)>0){
    const next=new Set(s.allocated.flatMap(id=>nodes.get(id).connections));
    for(const id of s.allocated)next.delete(id);
    const ordinary=[...next].filter(id=>!nodes.get(id).effect);
    const nodeId=bestOf(ordinary.length?ordinary:next,id=>score({...s,allocated:[...s.allocated,id]}));
    act(s,'allocate',{nodeId});
  }
  let current=score(s);
  for(const i of drops){
    if(i.slot==='weapon')continue;
    const slots=i.slot.startsWith('ring')?['ring1','ring2']:[i.slot];
    const preview=slot=>score({...s,equipment:{...s.equipment,[slot]:i}});
    const slot=bestOf(slots,preview), value=preview(slot);
    if(!s.equipment[slot] || value>current*1.005){
      act(s,'equip',{id:i.id,slot});stats.swaps++;current=value;
    }
  }
  // Sell rejects individually (bulk salvage intentionally skips previously worn items).
  for(const i of [...s.inventory])if(!i.protected && i.rarity!=='unique')act(s,'salvage',{id:i.id});
  for(const i of Object.values(s.equipment).filter(Boolean)){
    const choices=i.rarity==='normal'?['alchemy','transmute']:i.rarity==='magic'?['augment','regal']:[];
    if(i.slot==='weapon')choices.push('whetstone');
    else if(i.slot==='body')choices.push('armourer');
    const currency=choices.find(c=>s.currency[c] && !craftPreflight(s,i,c));
    if(currency){act(s,'craft',{id:i.id,currency});stats.crafts++;}
  }
  while(!s.activeMap&&atlasPoints(s)>0){
    const id=['bounty','currency','sustain'].find(id=>s.atlas[id]<(id==='sustain'?6:5));
    act(s,'atlas',{id});
  }
}

// Try newly opened bosses if their forecast damage is tolerable. Otherwise farm near
// full XP. Death stops pushes for two minutes; no tactical clicks or free healing.
function route(s,plan){
  if(s.activeMap || s.recovery)return;
  const st=getStats(s), canPush=s.elapsed>=plan.retry;
  const viable=area=>{
    const boss=monsterStats(area,true);
    const hit=boss.damage*(.65*(1-st.reduction)+.35*(1-st.resistance));
    return hit*Math.max(1,boss.maxHp/st.dps/boss.interval)<.8*(st.maxHp+st.barrierMax);
  };
  const safe=ZONES.filter(z=>z.id<=s.highestZone && (z.id===0 || viable(z)));
  const farm=bestOf(safe,z=>(9+3.1*z.level)*experienceMultiplier(s.level,z.level)/
    Math.max(st.interval,Math.ceil(monsterStats(z).maxHp/(st.dps*st.interval))*st.interval));
  const frontier=ZONES[s.highestZone];
  const cleared=s.bosses[lastZone]>0;
  if(cleared && canPush){
    // One real map trial after the campaign. After that, don't stay in a tier
    // below 70% XP merely to inflate the reported number of maps.
    const pool=s.maps.filter(m=>{
      const {areaLevel,multiplier}=experienceRewards(s,m); // T1 may scale down on entry.
      return viable({level:areaLevel}) && (!plan.started || multiplier>=.7);
    });
    const map=bestOf(pool,m=>m.tier*10+(m.rarity==='rare' && !s.mapCompletions[m.tier-1]?1:0)-m.mods.length*.01);
    if(map){
      const currency=map.rarity==='normal'?'alchemy':'regal';
      if(!s.mapCompletions[map.tier-1] && !craftPreflight(s,map,currency,true))act(s,'map-craft',{id:map.id,currency});
      act(s,'map-start',{id:map.id});plan.started++;return;
    }
  }
  const target=!cleared && canPush && viable(frontier)?frontier:farm;
  if(s.zoneId!==target.id)act(s,'zone',{zoneId:target.id});
}
function snapshot(s,plan){
  const st=getStats(s), xp=experienceRewards(s);
  return {sec:s.elapsed,level:s.level,xpPct:round(100*s.xp/xpForLevel(s.level)),zone:s.zoneId+1,area:xp.areaLevel,
    xpRate:round(xp.multiplier),kills:s.kills,deaths:s.deaths,drops:s.lootStats.drops,equipped:Object.values(s.equipment).filter(Boolean).length,
    dps:Math.round(st.dps),hp:st.maxHp,skill:s.skillId,links:s.supports.length,asc:s.ascendancy,
    bounties:plan.bounties,maps:plan.finished,top:plan.top,atlas:s.mapCompletions.filter(Boolean).length,
    stock:s.maps.length,lowestStoredTier:s.maps.length?Math.min(...s.maps.map(m=>m.tier)):null};
}
let slice=performance.now();
async function run(classId,mode){
  const s=createGame(classId,seed), managed=mode==='managed';
  const plan={retry:0,swaps:0,crafts:0,bounties:0,started:0,finished:0,top:0,failed:0}, milestones={}, checkpoints=[];
  act(s,'toggle');
  if(mode==='auto' && !s.autoAdvance)act(s,'autoAdvance');
  let nextManage=0, nextTravel=0, mark=0;
  while(s.elapsed<end){
    if(managed && s.elapsed>=nextManage){
      manage(s,plan);
      nextManage=s.elapsed+(s.elapsed<1800?30:s.elapsed<7200?120:300);
    }
    if(managed && s.elapsed>=nextTravel){
      route(s,plan);
      if(s.activeMap){
        // Sample XP while inside the map: after the last kill the display is
        // already back on the campaign area, potentially a very different level.
        milestones.mapEntry??=snapshot(s,plan);
        if(plan.started>1)milestones.mapFarming??=snapshot(s,plan);
      }
      nextTravel=s.elapsed+(s.activeMap?5:s.bosses[lastZone]?60:15);
    }
    const before=s.elapsed, deaths=s.deaths, map=s.activeMap;
    const step=Math.min(marks[mark]-before,managed?nextManage-before:600,managed?nextTravel-before:600,
      s.level<20 && before<7200?15:600);
    advanceGame(s,step);
    if(s.elapsed!==before+step || step<=0)throw Error(`Clock stalled at ${before}, ${classId} ${mode}`);
    if(s.deaths>deaths)plan.retry=s.elapsed+120;
    if(map && !s.activeMap){
      if(map.kills>=20){plan.finished++;plan.top=Math.max(plan.top,map.item.tier);}
      else plan.failed++;
    }
    for(const [name,met] of [['firstDrop',s.lootStats.drops],['level20',s.level>=20],['campaign',s.bosses[lastZone]],
      ['firstMap',plan.finished],['level60',s.level>=60],['level68',s.level>=68],['tier16',plan.top>=16]])
      if(met && !milestones[name])milestones[name]=snapshot(s,plan);
    if(s.elapsed===marks[mark]){checkpoints.push(snapshot(s,plan));mark++;}
    // One serial worker; yield regularly even on slow machines. Never skip combat ticks.
    if(performance.now()-slice>45){await pause(35);slice=performance.now();}
  }
  const {retry,...actions}=plan;
  return {seed,classId,mode,milestones,checkpoints,actions,links:s.supports,passives:s.allocated.length};
}
function format(row){
  const m=row.milestones, point=sec=>row.checkpoints.find(x=>x.sec===sec);
  const at=p=>p?`${round(p.sec/60)}m@L${p.level}`:'-';
  const short=p=>p?`L${p.level}/Z${p.zone}/${p.kills}kills/${p.deaths}d/${p.drops}loot/${p.bounties}claims`:'-';
  const last=row.checkpoints.at(-1);
  return `${row.classId} ${row.mode} | drop ${at(m.firstDrop)} | 8m ${short(point(480))} | 20 ${at(m.level20)} | clear ${at(m.campaign)} | 1h ${short(point(3600))} | map ${at(m.firstMap)} | ${round(end/3600)}h ${short(last)} | ${last.maps} maps T${last.top} atlas ${last.atlas} | ${last.asc||'-'} ${last.skill}+${last.links}`;
}
for(const id of classes)for(const mode of modes){
  const row=await run(id,mode);
  console.log(args.json?JSON.stringify(row):format(row));
}
