import {mitigateDamage} from './mitigation.mjs';
import {witherPower} from '../skills/marks.mjs';
import {curseResistReduction,curseDamageTakenIncreased,curseFlatPhysicalTaken,curseFlatChaosTaken,cursePhysicalReductionLess,enemyCursed,curseExpiredFraction,enemyMarked} from '../skills/curse-gems.mjs';
import {monsterModEffects} from './monster-mods.mjs';
import {monsterIsLeeching,monsterEnduranceCharges,noteMonsterHit} from './monster-mod-mechanics.mjs';
import {monsterBerserkerEffects,monsterAffinityEffects,monsterDynamicDamageTakenPct} from './monster-dynamic-319.mjs';
import {enemySource} from './enemy-source.mjs';
import {bossResistance,monsterConversionMore} from '../data/monster-data.mjs';
import {capitalize as capType} from '../core/util.mjs';

// Enemy base defence follows Path of Building (vendor v2.67.2,
// src/Modules/ConfigOptions.lua "Is the enemy a Boss?"): ordinary monsters
// have no inherent resistances or physical damage reduction (the config
// placeholders are empty, i.e. 0); a standard boss has 40% elemental and
// 25% chaos resistance. Monster modifiers (magic/rare affixes), map mods
// and player-side reductions stack on top of that base. There is no
// zone/rift/map-tier scaling of enemy defence.
export const ENEMY_BASE_DEFENSE={
  normal:{fire:0,cold:0,lightning:0,chaos:0,physicalReduction:0},
  boss:{fire:.4,cold:.4,lightning:.4,chaos:.25,physicalReduction:0},
};
// Boss base resistance follows the ActBoss/MapBoss resistance group by
// campaign part (acts 1-5: 15/15/15/7, acts 6-10: 30/30/30/20,
// maps: 40/40/40/25). Normal monsters use resistance group None (0)
// unless monster modifiers add resistances.
export const enemyBaseResistance=e=>e?.isBoss
 ?bossResistance(e.act??10,!!e.inMap)
 :{fire:0,cold:0,lightning:0,chaos:0};
const elements=['fire','cold','lightning'];
const damageTypes=['physical','fire','cold','lightning','chaos'];
export const regionElement=s=>elements[(s.activeMap?.item?.layout??s.zoneId??0)%3];
export const suppressionFraction=r=>Math.max(0,Math.min(1,.5+(r.suppressedDamagePrevented||0)));
export function enemyDefense(s,e,stats,ailmentOffset=0,hit=false){
  const base=ENEMY_BASE_DEFENSE[e?.isBoss?'boss':'normal'];
  const resistance={...enemyBaseResistance(e)};
  {const fx=monsterModEffects(e);for(const type in resistance)resistance[type]+=fx.resist[type]||0;}
  for(const type of elements)resistance[type]+=(stats?.enemyElementalResistance||0)+(stats?.mapMonsterResist||0);
  if(stats?.enemyResistDown)for(const type of elements)resistance[type]-=stats.enemyResistDown;
  // Cluster exposure / ash / scorch / cooked-alive channels. Exposure is
  // -10% to the affected resistance for 4 seconds (PoB default).
  const clusterExposure=e?.clusterExposure||{};
  // Your exposure: extra/minimum mastery modifiers apply only to exposure
  // you inflict (cluster/nearby/skill/herald/fire channels), not to
  // Elemental Equilibrium or minion exposure.
  const yourExposure={fire:0,cold:0,lightning:0};
  for(const type of elements)if(clusterExposure[type]>s.elapsed)yourExposure[type]=Math.max(yourExposure[type],.1);
  if(stats?.nearbyFireExposure)yourExposure.fire=Math.max(yourExposure.fire,.1);
  if(stats?.nearbyColdExposure)yourExposure.cold=Math.max(yourExposure.cold,.1);
  if(stats?.nearbyLightningExposure)yourExposure.lightning=Math.max(yourExposure.lightning,.1);
  if(e?.scorchUntil>s.elapsed)for(const type of elements)resistance[type]-=(e.scorchValue||0);
  if(stats?.enemyFireResistanceIfIgnited&&e?.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0&&a.rate>0))
    resistance.fire+=stats.enemyFireResistanceIfIgnited;
  resistance.fire+=stats?.enemyFireResistance||0;
  resistance.cold+=stats?.enemyColdResistance||0;
  resistance.lightning+=stats?.enemyLightningResistance||0;
  resistance.chaos+=(stats?.enemyChaosResistance||0)+(stats?.mapMonsterChaosResist||0);
  {const endurance=monsterEnduranceCharges(e,s.elapsed);
   if(endurance)for(const type of elements)resistance[type]+=.15*endurance;}
  if(stats?.enemyLightningResistanceSet!==undefined)
    resistance.lightning=stats.enemyLightningResistanceSet;
  if(stats?.enemyChaosResistanceSet!==undefined)
    resistance.chaos=stats.enemyChaosResistanceSet;
  const minionExposureActive=e?.minionExposedUntil>s.elapsed;
  const minionExposureType=e?.minionExposureType;
  let combustion=0;
  // mineFireExposure is stored negative (resistance change); exposure
  // here is a positive magnitude subtracted from resistance below.
  let fireExposure=-(stats?.mineFireExposure || 0);
  for(const ailment of e?.ailments||[]){
    if(ailment.remaining<=ailmentOffset)continue;
    if(ailment.kind==='ignite')combustion=Math.min(combustion,ailment.combustionFireResist||0);
    fireExposure=Math.max(fireExposure,ailment.fireExposure||0);
  }
  resistance.fire+=combustion;
  // Crushed: 15% reduced physical damage reduction while crushedUntil
  // runs (same floor-at-zero model as Poacher's Mark above).
  let physicalReduction=Math.max(0,base.physicalReduction+monsterModEffects(e).physicalReduction+(stats?.mapMonsterPhysicalReduction||0)+.15*monsterEnduranceCharges(e,s.elapsed)-cursePhysicalReductionLess(s,e)
    +(stats?.enemyPhysicalReductionPct||0)
    -(e?.crushedUntil>s.elapsed?.15:0));
  // Overwhelm subtracts percentage points from the TOTAL enemy physical
  // damage reduction (armour + additional, after the 75% monster cap)
  // on hits only; mitigation.mjs applies it after capping.
  const overwhelm=hit?(stats?.overwhelmPct||0)
    +(stats?.impaleOverwhelmActive?stats.impaleOverwhelmPct||0:0):0;
  const equilibrium=e?.equilibrium;
  const equilibriumActive=equilibrium?.until>s.elapsed;
  const minionApplies=minionExposureActive;
  for(const [index,type] of elements.entries()){
    // Elemental Equilibrium (3.19, since 3.16): elements NOT present in
    // the triggering hit take -25% exposure; hit elements gain nothing.
    // equilibrium.mask stores the HIT elements. Exposure settles at the
    // strongest source below, like every other exposure.
    const equilibriumHit=equilibriumActive&&(equilibrium.mask&(1<<index));
    const baseExposure=equilibriumActive&&!equilibriumHit?.25:0;
    const minionExposure=minionApplies&&minionExposureType===type?.1:0;
    const exposure = e?.activeExposure;
    const skillExposure = exposure?.until > s.elapsed && exposure.types.includes(type) ? -exposure.resistancePct / 100 : 0;
    // Heraldry: nearby enemies have exposure of the active herald's element.
    const heraldExposure = stats?.[`heraldExposure${type[0].toUpperCase()}${type.slice(1)}`]
      && stats.activeHeralds?.includes({fire:'pob-herald-of-ash',cold:'pob-herald-of-ice',
        lightning:'pob-herald-of-thunder'}[type]) ? .1 : 0;
    yourExposure[type]=Math.max(yourExposure[type],skillExposure,heraldExposure,
      type==='fire'?fireExposure:0);
    if(yourExposure[type]>0){
      if(type==='fire')yourExposure[type]+=stats?.fireExposureExtraPct||0;
      if(type==='cold')yourExposure[type]+=stats?.coldExposureExtraPct||0;
      if(stats?.exposureMinimumPct)
        yourExposure[type]=Math.max(yourExposure[type],stats.exposureMinimumPct);
    }
    resistance[type]-=stats?.cannotExpose?0:Math.max(baseExposure,minionExposure,yourExposure[type]);
  }
  if(e?.curseGems){
    for(const k of [...elements,'chaos'])resistance[k]-=curseResistReduction(s,e,k);
  }
  // Ignoring a resistance settles it at no more than 0 after every
  // other modifier (Equilibrium +25% included); penetration against an
  // ignored resistance no longer applies (zeroed in outgoing()).
  if(stats?.ignoreFireResistance)resistance.fire=Math.min(resistance.fire,0);
  if(stats?.ignoreColdResistance)resistance.cold=Math.min(resistance.cold,0);
  if(stats?.ignoreLightningResistance)resistance.lightning=Math.min(resistance.lightning,0);
  if(stats?.ignoreChaosResistance)resistance.chaos=Math.min(resistance.chaos,0);
  // B8 resistance linkage: Trickster's Smile zeroes resistances after
  // an elemental hit; Rakiata's Dance / Voltaxic Rift invert them; The
  // Admiral resolves elemental hits against the lowest resistance.
  if(stats?.enemyResistZero)for(const k of elements)resistance[k]=0;
  if(stats?.enemyElementalResistInverted)
    for(const k of elements)resistance[k]=-resistance[k];
  if(stats?.enemyChaosResistInverted)resistance.chaos=-resistance.chaos;
  if(stats?.enemyLowestElementalResist){
    const lowest=Math.min(resistance.fire,resistance.cold,resistance.lightning);
    for(const k of elements)resistance[k]=lowest;
  }
  // Monster resistance cap is 75% for every channel; mitigation caps
  // before penetration. Monster physical reduction caps at 75% total.
  return {resistance,physicalReduction,overwhelm,resistCap:.75,physicalReductionCap:.75,
    monsterArmour:Math.max(0,e?.armour||0)*(1+(monsterModEffects(e).armourPct||0))};
}
export const dummyMeter=Symbol('dummyMeter');
export function strike(s,e,amount,parts,kind,stats,breakdown,ignoreArmour=false,ailmentOffset=0,dotDamageType,attackDamage=false,crit=false){
  let dealt=outgoing(s,e,amount,parts,kind,stats,breakdown,ignoreArmour,ailmentOffset,dotDamageType,attackDamage);
  if(dealt>0&&!kind){
    noteMonsterHit(e,s.elapsed);
    const fx=monsterModEffects(e);
    // Block Chance Reduction support: reduced enemy block chance
    // (multiplicative), plus the Overpowered debuff it applies on hit.
    const blockReduction=Math.min(1,(stats?.enemyBlockSwordReductionPct||0)
      +(stats?.enemyBlockReductionPct||0)
      +(e.overpoweredUntil>s.elapsed?stats?.enemyBlockOverpoweredReductionPct||0:0));
    const blockChance=fx.block*(1-blockReduction);
    if(stats?.overpoweredDurationMs)
      e.overpoweredUntil=s.elapsed+stats.overpoweredDurationMs/1000;
    if(blockChance){let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;
      if((s.seed>>>0)/4294967296<blockChance)dealt=0;}
    // Monster spell suppression (map mod): suppressed spell hits
    // deal 50% less damage (3.19 suppression prevents 50%).
    if(dealt>0&&!attackDamage&&stats?.mapSpellSuppression){
      let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;
      if((s.seed>>>0)/4294967296<stats.mapSpellSuppression)dealt*=.5;
    }
    const mapReflectPhysical=stats?.mapReflectPhysical||0;
    const mapReflectElemental=stats?.mapReflectElemental||0;
    if(dealt>0&&(fx.reflect||mapReflectPhysical||mapReflectElemental)
        &&!stats?.reflectImmune&&!(crit&&stats?.critReflectImmune)){
      const total=Object.values(parts||{}).reduce((a,v)=>a+Math.max(0,v||0),0)||1;
      const physicalShare=Math.max(0,parts?.physical||0)/total;
      const elementalShare=['fire','cold','lightning']
        .reduce((a,type)=>a+Math.max(0,parts?.[type]||0),0)/total;
      const reflectFactor=1-physicalShare*Math.min(1,stats?.reducedReflectedPhysicalDamageTakenPct||0)
        -elementalShare*Math.min(1,stats?.reducedReflectedElementalDamageTakenPct||0);
      // Monster-mod reflect applies to the whole hit; map reflect
      // applies per damage share (physical / elemental lines).
      const reflected=fx.reflect+physicalShare*mapReflectPhysical
        +elementalShare*mapReflectElemental;
      s.pendingThorns=(s.pendingThorns||0)+dealt*reflected*Math.max(0,reflectFactor);
    }
  }
  if(dealt>0&&!kind&&stats?.elementalEquilibrium){
    // Only a hit dealing elemental damage triggers Equilibrium; the
    // mask records which elements the hit dealt (the others take -25%
    // exposure for 4 seconds, 3.19 rules).
    const mask=elements.reduce((bits,type,index)=>parts?.[type]>0?bits|(1<<index):bits,0);
    if(mask)e.equilibrium={mask,until:s.elapsed+4};
  }
  return dealt;
}
export function outgoing(s,e,amount,parts,kind,stats,breakdown,ignoreArmour=false,ailmentOffset=0,dotDamageType,attackDamage=false){
  if(!amount)return 0;
  if(attackDamage&&e?.intimidateUntil>s.elapsed)amount*=1.1;
  if(stats&&enemyMarked(s,e)){
    const hitOrAilment=!kind||kind==='ignite'||kind==='bleed'||kind==='poison';
    amount*=(1+(hitOrAilment?stats.markedHitAilmentDamagePct||0:0))*(1+(stats.markedDamageTakenPct||0));
  }
  const defenses=enemyDefense(s,e,stats,ailmentOffset,!kind);
  const shock=e.shockTime>0?e.shock||0:0;
  const deployedTotems=s.allies?.units?.filter(unit=>unit.kind==='totem'&&unit.hp>0).length||0;
  const totemDamageTaken=deployedTotems*(stats?.enemyDamageTakenPctPerTotem||0);
  const prideStart=stats?.enemyPhysicalDamageTakenPct||0;
  const prideMaximum=stats?.enemyPhysicalDamageTakenMaxPct||prideStart;
  const now = Number.isFinite(s.elapsed) ? s.elapsed : 0;
  const auraTime = Math.max(0, now - (e?.startedAt ?? now));
  const prideRamp = prideStart + (prideMaximum - prideStart) * Math.min(1, auraTime / 4);
  // Maim support: maimed enemies take increased physical damage.
  const maimTaken = e?.maimUntil > now ? stats?.maimPhysicalTakenPct || 0 : 0;
  // Cursed-enemy passives: Evil Eye (increased damage taken), Malediction
  // (+10% taken once enough curse duration expired), Unnerve (+10% spell
  // damage taken; spell source is read from the acting skill's tags).
  const cursed = (stats?.cursedEnemyDamageTakenPct || stats?.maledictionCurseExpiredFraction
    || stats?.unnervedOnCurse) && enemyCursed(s, e);
  const malediction = cursed && stats.maledictionCurseExpiredFraction
    && curseExpiredFraction(s, e) >= stats.maledictionCurseExpiredFraction ? .1 : 0;
  const unnerve = ((cursed && stats.unnervedOnCurse) || e.unnerveUntil > s.elapsed)
    && stats.skillTags?.includes('法术') ? .1 : 0;
  const generalDamageTaken=shock+totemDamageTaken+(stats?.mineDamageTakenPct||0)+(stats?.enemyDamageTakenPct||0)
    +(!kind&&parts?(stats?.enemyElementalHitDamageTakenPct||0)
      *((parts.fire||0)+(parts.cold||0)+(parts.lightning||0))
      /Math.max(1e-9,Object.values(parts).reduce((a,v)=>a+v,0)):0)
    +(e.hp<=e.maxHp*.5?(stats?.enemyLowLifeDamageTakenPct||0):0)
    +(cursed ? stats.cursedEnemyDamageTakenPct || 0 : 0)+malediction+unnerve;
  // Bitter Frost: chilled enemies take increased cold damage equal to the
  // chill effect on them.
  const bitterFrostTaken=stats?.bitterFrost&&e.chillTime>0?(e.chill||0):0;
  const elementalTaken=stats?.enemyElementalDamageTakenPct||0;
  if(kind){
    const type=dotDamageType??(kind==='bleed'||kind==='puncture'?'physical':kind==='ignite'||kind==='burn'?(stats?.igniteChaos?'chaos':'fire'):'chaos');
    const hinderedChaos=type==='chaos'&&e.hinderedUntil>s.elapsed?(stats?.hinderedChaosDamageTakenPct||0):0;
    const ashFire=type==='fire'&&(e.ashUntil>s.elapsed||stats?.ashAura)?(e.ashFireTakenPct??.2):0;
    const taken=Math.max(0,1+generalDamageTaken+monsterDynamicDamageTakenPct(e,s.elapsed,type)+curseDamageTakenIncreased(s,e,{type,kind})+(elements.includes(type)?elementalTaken:0)+(type==='cold'?bitterFrostTaken:0)+hinderedChaos+ashFire)*(type==='physical'?1+prideRamp+(stats?.bannerPhysicalTakenPct||0):1);
    const dealt=mitigateDamage({damageParts:{[type]:amount},defenses,mode:'dot'}).total*taken*(type==='chaos'?1+witherPower(e,stats?.witherEffectPct||0):1);
    if(e[dummyMeter])e[dummyMeter].parts[type]+=dealt;
    return dealt;
  }
  if(ignoreArmour){defenses.physicalReduction=0;defenses.monsterArmour=0;defenses.overwhelm=0;}
  // parts carry the pre-multiplier typed composition (or a {type:1}
  // placeholder); amount is the actual hit after skill multiplier,
  // crit and rolls. Scale the parts to the actual hit so armour
  // reduction uses the real physical hit size, not the base amount.
  const partsTotal=Object.values(parts||{}).reduce((sum,value)=>sum+Math.max(0,value||0),0);
  const scaledParts=partsTotal>0
    ?Object.fromEntries(Object.entries(parts).map(([type,value])=>[type,amount*Math.max(0,value||0)/partsTotal]))
    :parts;
  const element=stats?.elementalPenetration||0;
  // Penetration does not apply against a resistance the hit ignores.
  const result=mitigateDamage({damageParts:scaledParts,defenses,penetration:{
    fire:stats?.ignoreFireResistance?0:element+(stats?.firePenetration||0),
    cold:stats?.ignoreColdResistance?0:element+(stats?.coldPenetration||0),
    lightning:stats?.ignoreLightningResistance?0:element+(stats?.lightningPenetration||0),
    chaos:stats?.ignoreChaosResistance?0:stats?.chaosPenetration||0
  }});
  // Increased damage taken scales every channel, while elemental taken stays
  // limited to its matching types. The scaled parts feed leech and meter shares.
  const isProjectile=stats?.skillTags?.includes('投射物');
  for(const type of Object.keys(result.parts)){
    result.parts[type]*=Math.max(0,1+generalDamageTaken+monsterDynamicDamageTakenPct(e,s.elapsed,type)+curseDamageTakenIncreased(s,e,{type,isProjectile})+(elements.includes(type)?elementalTaken:0)+(type==='cold'?bitterFrostTaken:0));
    if (type === 'chaos' && e.hinderedUntil > s.elapsed)
      result.parts[type] *= 1 + (stats?.hinderedChaosDamageTakenPct || 0);
    if (type === 'fire' && (e.ashUntil > s.elapsed || stats?.ashAura)) result.parts[type] *= 1 + (e.ashFireTakenPct ?? .2);
    if (type === 'physical') {
      result.parts[type] *= 1 + prideRamp + maimTaken + (stats?.bannerPhysicalTakenPct || 0);
      if (stats?.stance === 'blood') result.parts[type] *= 1 + (stats.bloodPhysicalHitTaken || 0);
    }
  }
  const extra=result.parts.chaos*witherPower(e,stats?.witherEffectPct||0);
  const sum=Object.values(result.parts).reduce((total,value)=>total+value,0)+extra;
  const flatTaken=curseFlatPhysicalTaken(s,e)*(1-result.reductions.physical)
    *Math.max(0,1+generalDamageTaken+monsterDynamicDamageTakenPct(e,s.elapsed,'physical')+curseDamageTakenIncreased(s,e,{type:'physical',isProjectile}))
    +curseFlatChaosTaken(s,e)*(1-(result.reductions.chaos||0))
    *Math.max(0,1+generalDamageTaken+monsterDynamicDamageTakenPct(e,s.elapsed,'chaos')+curseDamageTakenIncreased(s,e,{type:'chaos',isProjectile}))
    // Pyroclast Mine aura: added fire damage taken per armed mine
    // (capped in applyAuras), per hit, through fire resistance and
    // increased-taken like other flat taken channels.
    +(stats?.mineAddedFireTaken||0)*(1-(result.reductions.fire||0))
    *Math.max(0,1+generalDamageTaken+elementalTaken+monsterDynamicDamageTakenPct(e,s.elapsed,'fire')
      +curseDamageTakenIncreased(s,e,{type:'fire',isProjectile}));
  const dealt=result.rawTotal?amount*(sum/result.rawTotal)+flatTaken:0;
  if(breakdown&&sum){
    for(const [type,value] of Object.entries(result.parts)){
      const portion=value+(type==='chaos'?extra:0);
      breakdown[type+'Share']=portion/sum;
    }
  }
  if(e[dummyMeter]&&sum)for(const [type,value] of Object.entries(result.parts))e[dummyMeter].parts[type]+=dealt*(value+(type==='chaos'?extra:0))/sum;
  return dealt;
}
// "% of X Damage taken as Y Damage" for every channel pair. Fractions for
// one source channel are scaled down together when they exceed 100%.
export function shiftDamageTaken(parts,r){
  const shifted=Object.fromEntries(damageTypes.map(type=>[type,parts[type]||0]));
  for(const from of damageTypes){
    const amount=parts[from]||0;
    if(amount<=0)continue;
    const fractions=damageTypes.filter(to=>to!==from)
      .map(to=>[to,Math.max(0,r[from+'TakenAs'+capType(to)]||0)])
      .filter(([,fraction])=>fraction>0);
    const total=fractions.reduce((sum,[,fraction])=>sum+fraction,0);
    if(!total)continue;
    const unit=amount/Math.max(1,total);
    shifted[from]-=unit*Math.min(1,total);
    for(const [to,fraction] of fractions)shifted[to]+=unit*fraction;
  }
  return shifted;
}
export function shiftPhysicalDamage(parts,r){
  return shiftDamageTaken(parts,r);
}
// Which channels the current enemy hit carries, for gating block /
// suppression / dodge rolls: spell block only rolls when a spell
// portion exists, attack block only when an attack portion exists.
export function enemyHitChannels(s,r){
  const fx=monsterModEffects(s?.enemy);
  const converted=Object.values(fx.convert).reduce((a,v)=>a+Math.max(0,v||0),0);
  const affinity=monsterAffinityEffects(s?.enemy,s?.elapsed).type;
  const spell=converted>0||(affinity!==null&&affinity!=='physical')
    ||fx.nonChaosAsChaos>0||Object.values(fx.extraAs).some(v=>v>0)
    ||Object.values(r?.enemyExtraAs||{}).some(v=>v>0)
    ||(r?.enemyPhysicalConvertedToFire||0)>0
    ||(r?.enemyPhysicalConvertedToCold||0)>0
    ||(r?.enemyPhysicalConvertedToLightning||0)>0
    ||(r?.enemyPhysicalConvertedToChaos||0)>0;
  return {attack:converted<1,spell};
}
// Typed composition of one enemy hit before defender mitigation:
// base hit physical, elemental/chaos only from monster-modifier
// conversion / gain-as-extra and map-modifier extra damage, plus
// enemy-side physical conversion lines. Shared by the player
// incoming path and woundAlly (minion suppression settles against
// the same spell portion, original rules).
export function enemyHitTypedParts(s,r,raw){
  // Original composition: the base hit is physical. Elemental/chaos
  // portions come only from monster-modifier conversion / gain-as-extra
  // and map-modifier extra damage. Converted elemental damage carries
  // the monster conversion multiplier (up to x4 at level 80+).
  const fx=monsterModEffects(s.enemy);
  // Generic increased damage was applied once when the monster spawned.
  // Physical and elemental increases share the same increased pool;
  // converted physical damage retains its physical source modifier.
  const generic=fx.damagePct;
  const leeching=monsterIsLeeching(s.enemy,s.elapsed)?fx.damageWhileLeeching:0;
  const affinity=monsterAffinityEffects(s.enemy,s.elapsed),berserker=monsterBerserkerEffects(s.enemy);
  const increase=type=>(1+generic+leeching+fx.physicalDamagePct+affinity.physicalDamagePct+berserker.damagePct+(fx.elementDamagePct[type]||0))/(1+generic);
  const level=s.enemy?.level||1;
  const enemyPhysical={physical:raw};
  {
    let remaining=1;
    for(const type of ['fire','cold','lightning','chaos']){
      const share=Math.min(remaining,Math.max(0,fx.convert[type]||0));
      if(share>0){
        const more=type==='chaos'?0:monsterConversionMore(level);
        enemyPhysical[type]=(enemyPhysical[type]||0)+raw*share*(1+more)*increase(type);
        remaining-=share;
      }
    }
    for(const type of ['fire','cold','lightning','chaos']){
      const extra=(fx.extraAs[type]||0)+(r.enemyExtraAs?.[type]||0)
        +(affinity.extraAs[type]||0);
      if(extra>0)enemyPhysical[type]=(enemyPhysical[type]||0)+raw*extra*increase(type);
    }
    enemyPhysical.physical=raw*remaining*increase('physical');
    // Gain non-chaos as chaos retains every eligible conversion stage,
    // not merely the final physical remainder (PoB conversion table).
    if(fx.nonChaosAsChaos){
      const addedElements=['fire','cold','lightning'].reduce((total,type)=>total+(enemyPhysical[type]||0),0);
      enemyPhysical.chaos=(enemyPhysical.chaos||0)
        +fx.nonChaosAsChaos*(raw*increase('physical')+addedElements);
    }
  }
  // Enemy-side physical conversion (Kaom's Binding nearby, Pyroshock
  // Clasp ignited/shocked): part of the enemy's physical hit arrives as
  // elemental damage, before the player's own taken-as shifts.
  {
    const e=s.enemy;
    const ignited=e?.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0&&a.rate>0);
    const shocked=e?.shockTime>0;
    let remaining=1;
    const physicalBase=enemyPhysical.physical;
    for(const [type,fraction] of [
      ['fire',(r.enemyPhysicalConvertedToFire||0)
        +(ignited?r.enemyPhysicalConvertedToFireIfIgnited||0:0)],
      ['cold',r.enemyPhysicalConvertedToCold||0],
      ['lightning',(r.enemyPhysicalConvertedToLightning||0)
        +(shocked?r.enemyPhysicalConvertedToLightningIfShocked||0:0)],
      ['chaos',r.enemyPhysicalConvertedToChaos||0],
    ]){
      const share=Math.min(remaining,Math.max(0,fraction||0));
      if(share>0){enemyPhysical[type]=(enemyPhysical[type]||0)+physicalBase*share;remaining-=share;}
    }
    enemyPhysical.physical=physicalBase*remaining;
  }
  return enemyPhysical;
}
function incomingDamageBySource(s,r,raw,suppressed=false){
  const zone=s.zoneId||0,element=regionElement(s);
  const enemyPhysical=enemyHitTypedParts(s,r,raw);
  const fx=monsterModEffects(s.enemy);
  // Attack/spell split (pack abstraction): the physical portion is an
  // attack hit; elemental/chaos portions (monster-mod conversion and
  // extra damage, map-mod extra) are spell hits, so spell block,
  // suppression and spell dodge settle against them. Taken-as shifts
  // preserve the channel: physical taken as fire stays attack damage.
  const attackParts=shiftDamageTaken({physical:enemyPhysical.physical||0},r);
  const spellParts=shiftDamageTaken(Object.fromEntries(
    ['fire','cold','lightning','chaos'].map(type=>[type,enemyPhysical[type]||0])),r);
  // B13b: typed avoid-from-hits rolls (Glitterdisc). One roll per typed
  // portion present; avoided type is removed before mitigation.
  const rollSeed=()=>{let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;return (s.seed>>>0)/4294967296;};
  for(const type of damageTypes){
    const chance=r['avoid'+capType(type)+'HitChance']||0;
    if(chance>0&&((attackParts[type]||0)+(spellParts[type]||0))>0&&rollSeed()<Math.min(1,chance)){
      attackParts[type]=0;spellParts[type]=0;
    }
  }
  const damageParts=Object.fromEntries(damageTypes.map(type=>[type,(attackParts[type]||0)+(spellParts[type]||0)]));
  const resistance={fire:r.fireResistance,cold:r.coldResistance,lightning:r.lightningResistanceTaken!==undefined?r.lightningResistanceTaken:r.lightningResistance,chaos:r.chaosImmune?1:r.chaosResistance};
  // Kiloava's Bluster: chance for elemental resistances to count as 90%.
  if(r.kiloavaResist90Chance){
    let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;
    if((s.seed>>>0)/4294967296<r.kiloavaResist90Chance)
      for(const k of elements)resistance[k]=Math.max(resistance[k],.9);
  }
  const penetration=0;
  // Steel-infused overwhelm subtracts from the player's total physical
  // damage reduction (armour + additional, after the 90% cap).
  const mitigated=mitigateDamage({damageParts,defenses:{physicalReduction:r.additionalPhysicalReduction??r.physicalReduction??((r.armourForReduction??r.armor)?0:r.reduction),armor:r.armourForReduction??r.armor,physicalReductionCap:r.imbalancedGuard?.5:.9,overwhelm:fx.overwhelm||0,resistance},penetration});
  // Movement gems are discarded, so the player is always stationary.
  // Flesh and Stone sand stance: nearby pack members are blinded
  // (sandBlind accuracy/evasion) and distant members' attacks deal
  // less damage (sandAttackHitTaken, attack portion only); the pack
  // abstraction settles both halves at once. Fungal ground enemies
  // deal 10% less damage with everything.
  const sandAttack = Math.max(0, 1 + (r.sandAttackHitTaken || 0));
  const fungalLess = Math.max(0, 1 - (r.enemyDamageDealtLessPct || 0));
  // Call of the Void: chilled enemy's hit lessens by half the chill effect.
  const chillLess=r.callOfVoidChillLess&&s.enemy?.chillTime>0
    ?Math.max(0,1-(s.enemy.chill||0)/2):1;
  const byType=(parts,isAttack)=>Object.fromEntries(damageTypes.map(type=>{
    const modifier = type === 'physical' ? r.arcticPhysicalHitTaken : type === 'fire' ? r.arcticFireHitTaken : 0;
    const arctic = 1 + (modifier || 0);
    let amount=(parts[type] || 0) * (1 - mitigated.reductions[type]) * arctic
      * (isAttack ? sandAttack : 1) * fungalLess * chillLess;
    // Reduced <type> Damage taken (corruption implicits): less taken of
    // that type after resistance, both attack and spell portions.
    amount *= Math.max(0, 1 - (r[type + 'DamageTakenLessPct'] || 0));
    // Pantheon reduced elemental/chaos damage taken (Lunaris/Solaris/
    // Shakari upgrades), settled per typed portion after resistance.
    if(elements.includes(type))amount*=Math.max(0,1-(r.elementalDamageTakenLessPct||0));
    if(type==='chaos')amount*=Math.max(0,1-(r.chaosDamageTakenLessPct||0));
    // B13b: Armour also applies to the named type (Doryani's Prototype /
    // The Fourth Vow): the armour fraction of the physical reduction is
    // applied after resistance, like armour applying to that hit portion.
    if(type!=='physical'&&r['armorApplies'+capType(type)]){
      const armourFraction=(r.armourForReduction??r.armor)>0&&parts[type]>0?Math.min(.9,(r.armourForReduction??r.armor)/((r.armourForReduction??r.armor)+5*parts[type])):0;
      amount*=1-armourFraction;
    }
    return [type,amount];
  }));
  const attackByType=byType(attackParts,true),spellByType=byType(spellParts,false);
  // Suppression prevents a fraction of the spell portion (50% base).
  if(suppressed)for(const type of damageTypes)
    spellByType[type]*=1-suppressionFraction(r);
  // Flat typed reduction / extra (Formless Flame, Solaris Lorica, Crown
  // of Thorns): settled on the mitigated typed portion, attack first.
  for(const type of damageTypes){
    let flat=Math.max(0,r['flat'+capType(type)+'Reduction']||0);
    if(flat>0){
      const fromAttack=Math.min(flat,attackByType[type]);
      attackByType[type]-=fromAttack;flat-=fromAttack;
      spellByType[type]=Math.max(0,spellByType[type]-flat);
    }
  }
  if(r.flatPhysicalTakenExtra>0)attackByType.physical+=r.flatPhysicalTakenExtra;
  // Enemy damage-source subdivision (2026-12-27): the attack portion
  // is tagged projectile by share, creature kind by name. Flat
  // physical taken reductions settle on the mitigated physical attack
  // portion scaled by the matching share; armour against projectiles
  // recomputes the armour reduction at the increased armour value and
  // blends it over the projectile share; ghost hits deal increased
  // damage; phasing projectile avoidance removes the projectile share.
  {
    const source = enemySource(s.enemy);
    const share = source.projectileShare;
    if (share > 0 && ((r.avoidProjectilesWhilePhasingChance || 0)
        + (r.avoidProjectilesChance || 0)) > 0 &&
        rollSeed() < Math.min(1, (r.avoidProjectilesWhilePhasingChance || 0)
          + (r.avoidProjectilesChance || 0))) {
      for (const type of damageTypes)
        attackByType[type] *= 1 - share;
    } else {
      if (share > 0 && r.armourVsProjectilesPct > 0 && attackByType.physical > 0) {
        const armour = Math.max(0, r.armourForReduction ?? r.armor ?? 0);
        const rawHit = attackByType.physical / Math.max(.01, 1 - mitigated.reductions.physical);
        const addRed = r.additionalPhysicalReduction ?? r.physicalReduction ?? 0;
        const baseRed = Math.min(.9, armour / (armour + 5 * rawHit) + addRed);
        const projArmour = armour * (1 + r.armourVsProjectilesPct);
        const projRed = Math.min(.9, projArmour / (projArmour + 5 * rawHit) + addRed);
        if (baseRed < 1)
          attackByType.physical *= 1 - share +
            share * (1 - projRed) / (1 - baseRed);
      }
      if (share > 0 && r.flatPhysicalTakenFromProjectiles > 0)
        attackByType.physical = Math.max(0, attackByType.physical -
          r.flatPhysicalTakenFromProjectiles * share);
    }
    if (source.kind === 'animal' && r.flatPhysicalTakenFromAnimals > 0)
      attackByType.physical = Math.max(0, attackByType.physical -
        r.flatPhysicalTakenFromAnimals);
    if (source.kind === 'ghost' && r.ghostDamageTakenPct > 0) {
      for (const type of damageTypes) {
        attackByType[type] *= 1 + r.ghostDamageTakenPct;
        spellByType[type] *= 1 + r.ghostDamageTakenPct;
      }
    }
  }
  const attack=damageTypes.reduce((sum,type)=>sum+attackByType[type],0);
  const spell=damageTypes.reduce((sum,type)=>sum+spellByType[type],0);
  const totalTaken=attack+spell;
  // Shares for survival: ES-bypass portion and lightning-from-mana portion
  // of this hit, plus melee physical reflect accumulation.
  if(totalTaken>0){
    const nonChaos=totalTaken-(attackByType.chaos+spellByType.chaos);
    // Original: chaos damage bypasses Energy Shield (Shavronne's Wrappings
    // / Solaris Lorica / Esh's Visage prevent it; The Burden of Truth
    // prevents 33%). Chaos-immune portions are already mitigated to 0.
    const chaosBypass=(attackByType.chaos+spellByType.chaos)
      *(1-Math.min(1,(r.chaosEsProtect?1:0)+(r.chaosNoBypassPct||0)));
    const bypass=(attackByType.physical+spellByType.physical)*(r.physicalBypassEsPct||0)
      +nonChaos*(r.nonChaosBypassEsPct||0)+chaosBypass;
    s.pendingEsBypassShare=Math.min(1,bypass/totalTaken);
    s.pendingLightningManaShare=r.lightningFromManaPct
      ?Math.min(1,(attackByType.lightning+spellByType.lightning)*r.lightningFromManaPct/totalTaken):0;
    if(r.meleePhysicalReflectPct>0&&attackByType.physical>0)
      s.pendingMeleeReflect=(s.pendingMeleeReflect||0)+attackByType.physical*r.meleePhysicalReflectPct;
  }else{s.pendingEsBypassShare=0;s.pendingLightningManaShare=0;}
  return {attack:Math.max(0,attack),spell,attackByType,spellByType};
}
function blockedHitFraction(r){return Math.max(0,Math.min(1,r.blockEffect||0));}
// Aegis pools absorb mitigated hit damage of their type before life
// and energy shield: physical/elemental/single-element pools from
// unique granted skills (state in uniqueSkillState.aegis, caps in
// stats.aegisPools) and Primal Aegis (Elementalist; elemental only,
// cap in stats.primalAegisCap, state in ascSys.primalAegis). A pool
// that is depleted recharges to full after 10 seconds; partial
// damage does not recharge. Only real hits settle here —
// expectedIncoming estimates never drain a pool.
function absorbAegis(s,r,attackByType,spellByType){
  const pools=[];
  const us=s.uniqueSkillState?.aegis;
  if(us&&r.aegisPools)for(const [type,cap] of Object.entries(r.aegisPools)){
    if(!(cap>0))continue;
    us[type]??={value:cap,rechargeAt:0};
    pools.push({pool:us[type],types:type==='elemental'?elements:[type]});
  }
  if(r.primalAegisCap>0&&s.ascSys){
    s.ascSys.primalAegis??={value:r.primalAegisCap,rechargeAt:0};
    pools.push({pool:s.ascSys.primalAegis,types:elements});
  }
  for(const {pool,types} of pools){
    if(!(pool.value>0))continue;
    for(const parts of [attackByType,spellByType]){
      for(const type of types){
        if(!(pool.value>0))break;
        const absorbed=Math.min(pool.value,parts[type]||0);
        if(absorbed>0){parts[type]-=absorbed;pool.value-=absorbed;}
      }
      if(!(pool.value>0))break;
    }
    if(pool.value<=0){pool.value=0;pool.rechargeAt=s.elapsed+10;}
  }
}
export function incomingParts(s,r,raw,blockedAttack,blockedSpell,suppressed=false,blockedProjectile=false){
  const {attackByType,spellByType}=incomingDamageBySource(s,r,raw,suppressed);
  const blockEffect=blockedHitFraction(r);
  if(blockedAttack)for(const type of damageTypes)attackByType[type]*=blockEffect;
  else if(blockedProjectile){
    // Only the projectile share of the attack portion is blocked.
    const share=enemySource(s.enemy).projectileShare;
    for(const type of damageTypes)
      attackByType[type]*=1-share*(1-blockEffect);
  }
  if(blockedSpell)for(const type of damageTypes)spellByType[type]*=blockEffect;
  absorbAegis(s,r,attackByType,spellByType);
  const sum=parts=>damageTypes.reduce((total,type)=>total+(parts[type]||0),0);
  return {attack:Math.max(0,sum(attackByType)),spell:sum(spellByType)};
}
export function incoming(s,r,raw,blockedAttack,blockedSpell,suppressed=false){
  const {attack,spell}=incomingParts(s,r,raw,blockedAttack,blockedSpell,suppressed);
  return attack+spell;
}
export function expectedIncoming(s,r,raw){
  const {attack,spell}=incomingDamageBySource(s,r,raw);
  const blockEffect=blockedHitFraction(r);
  const projShare=enemySource(s.enemy).projectileShare;
  const projBlock=r.projectileBlockChance ?? r.block ?? 0;
  const attackBlockFactor=(1-projShare)*(1-(r.block||0)*(1-blockEffect))
    +projShare*(1-projBlock*(1-blockEffect));
  const attackTaken=attack*attackBlockFactor
    *(1-Math.min(.75,r.attackDodgeChance||0));
  const spellTaken=spell*(1-(r.spellBlock||0)*(1-blockEffect))*(1-(r.spellDodge||0));
  return attackTaken+spellTaken*(1-(r.suppression||0)*suppressionFraction(r));
}
