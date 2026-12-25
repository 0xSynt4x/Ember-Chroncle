import {mitigateDamage} from './mitigation.mjs';
import {foeProfile,guardFoe} from './foe-rules.mjs';
import {markPower} from '../skills/marks.mjs';
import {cursePower,markedDamageMultiplier} from '../skills/curses.mjs';
import {curseResistReduction,curseDamageTakenMultiplier,curseFlatPhysicalTaken,cursePhysicalReductionLess,enemyCursed,curseExpiredFraction} from '../skills/curse-gems.mjs';
import {monsterModEffects} from './monster-mods.mjs';

export const TACTICS=[
  {id:'normal',name:'均势',desc:'不改变敌方防御。可作为比较实际伤害的基准。'},
  {id:'pierce',name:'透锋',desc:'直击穿透 15% 元素与混沌抗性。持续伤害不享受穿透。'},
  {id:'expose',name:'揭弱',desc:'命中后令目标曝露 4 秒，元素与混沌抗性降低 10%。后续直击及持续伤害均受益，切换时清除。'},
  {id:'crush',name:'碎甲',desc:'无视一半物理减伤，直击与流血都生效。'}
];
const elements=['fire','cold','lightning'];
const damageTypes=['physical','fire','cold','lightning','chaos'];
export const regionElement=s=>elements[(s.activeMap?.item?.layout??s.zoneId??0)%3];
export const suppressionFraction=r=>Math.max(0,Math.min(1,.5+(r.suppressedDamagePrevented||0)));
export function enemyDefense(s,e,stats,ailmentOffset=0){
  const tier=s.activeMap?.item?.tier||0,zone=s.zoneId||0;
  const base=Math.min(.32,zone*.012+(e?.isBoss ? .06 : 0)+(s.riftTier||0)*.002+tier*.004);
  const resistance={fire:base,cold:base,lightning:base,chaos:base*.75};
  if(zone>0)resistance[regionElement(s)]+=.06;
  if(e?.foe?.kind==='resist')for(const type in resistance)resistance[type]+=.2;
  {const fx=monsterModEffects(e);for(const type in resistance)resistance[type]+=fx.resist[type]||0;}
  for(const type of elements)resistance[type]+=stats?.enemyElementalResistance||0;
  if(stats?.enemyResistDown)for(const type of elements)resistance[type]-=stats.enemyResistDown;
  // Cluster exposure / ash / scorch / cooked-alive channels. Exposure is
  // -10% to the affected resistance for 4 seconds (PoB default).
  const clusterExposure=e?.clusterExposure||{};
  for(const type of elements)if(clusterExposure[type]>s.elapsed)resistance[type]-=.1;
  if(stats?.nearbyFireExposure)resistance.fire-=.1;
  if(e?.scorchUntil>s.elapsed)for(const type of elements)resistance[type]-=(e.scorchValue||0);
  if(stats?.enemyFireResistanceIfIgnited&&e?.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0&&a.rate>0))
    resistance.fire+=stats.enemyFireResistanceIfIgnited;
  resistance.fire+=stats?.enemyFireResistance||0;
  resistance.cold+=stats?.enemyColdResistance||0;
  resistance.lightning+=stats?.enemyLightningResistance||0;
  if(stats?.ignoreFireResistance)resistance.fire=Math.min(resistance.fire,0);
  if(stats?.ignoreColdResistance)resistance.cold=Math.min(resistance.cold,0);
  if(stats?.ignoreLightningResistance)resistance.lightning=Math.min(resistance.lightning,0);
  resistance.chaos+=stats?.enemyChaosResistance||0;
  const minionExposureActive=e?.minionExposedUntil>s.elapsed;
  const minionExposureType=e?.minionExposureType;
  let combustion=0;
  let fireExposure=stats?.mineFireExposure || 0;
  for(const ailment of e?.ailments||[]){
    if(ailment.remaining<=ailmentOffset)continue;
    if(ailment.kind==='ignite')combustion=Math.min(combustion,ailment.combustionFireResist||0);
    fireExposure=Math.max(fireExposure,ailment.fireExposure||0);
  }
  resistance.fire+=combustion;
  const physicalReduction=Math.max(0,(base*.7+(e?.foe?.kind==='armor'?.25:0)+monsterModEffects(e).physicalReduction)*(s.counter==='crush'?.5:1)*(1-markPower(e,'armorBreak'))-cursePhysicalReductionLess(s,e));
  const general=s.counter==='expose'&&e?.resistUntil>s.elapsed;
  const equilibrium=e?.equilibrium;
  const equilibriumActive=equilibrium?.until>s.elapsed;
  const minionApplies=minionExposureActive&&!general;
  if(general)resistance.chaos-=.1;
  for(const [index,type] of elements.entries()){
    const baseExposure=equilibriumActive?((equilibrium.mask&(1<<index))?.25:0):general?.1:0;
    const minionExposure=minionApplies&&minionExposureType===type?.1:0;
    const exposure = e?.activeExposure;
    const skillExposure = exposure?.until > s.elapsed && exposure.types.includes(type) ? -exposure.resistancePct / 100 : 0;
    // Heraldry: nearby enemies have exposure of the active herald's element.
    const heraldExposure = stats?.[`heraldExposure${type[0].toUpperCase()}${type.slice(1)}`]
      && stats.activeHeralds?.includes({fire:'pob-herald-of-ash',cold:'pob-herald-of-ice',
        lightning:'pob-herald-of-thunder'}[type]) ? .1 : 0;
    resistance[type]-=Math.max(baseExposure,minionExposure,skillExposure,heraldExposure,type==='fire'?fireExposure:0);
  }
  if(e?.lastingHex||e?.curseUntil>s.elapsed){
    const loss=cursePower(s,e,'frailty',stats);
    for(const k of elements)resistance[k]-=loss;
    resistance.chaos-=cursePower(s,e,'abyss',stats);
  }
  if(e?.curseGems){
    for(const k of [...elements,'chaos'])resistance[k]-=curseResistReduction(s,e,k);
  }
  return {resistance,physicalReduction};
}
export const dummyMeter=Symbol('dummyMeter');
export function strike(s,e,amount,parts,kind,stats,breakdown,ignoreArmour=false,ailmentOffset=0,dotDamageType,attackDamage=false){
  let dealt=guardFoe(e,outgoing(s,e,amount,parts,kind,stats,breakdown,ignoreArmour,ailmentOffset,dotDamageType,attackDamage),kind);
  if(dealt>0&&!kind){
    const fx=monsterModEffects(e);
    if(fx.block){let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;
      if((s.seed>>>0)/4294967296<fx.block)dealt=0;}
    if(dealt>0&&fx.reflect)s.pendingThorns=(s.pendingThorns||0)+dealt*fx.reflect;
  }
  if(dealt>0&&!kind&&stats?.elementalEquilibrium){
    const mask=elements.reduce((bits,type,index)=>parts?.[type]>0?bits:bits|(1<<index),0);
    if(mask!==7)e.equilibrium={mask,until:s.elapsed+4};
  }
  return dealt;
}
export function outgoing(s,e,amount,parts,kind,stats,breakdown,ignoreArmour=false,ailmentOffset=0,dotDamageType,attackDamage=false){
  if(!amount)return 0;
  if(attackDamage&&e?.intimidateUntil>s.elapsed)amount*=1.1;
  amount*=markedDamageMultiplier(s,e,stats,kind);
  const defenses=enemyDefense(s,e,stats,ailmentOffset);
  const shock=e.shockTime>0?e.shock||0:0;
  const deployedTotems=s.allies?.units?.filter(unit=>unit.kind==='totem'&&unit.hp>0).length||0;
  const totemDamageTaken=deployedTotems*(stats?.enemyDamageTakenPctPerTotem||0);
  const prideStart=stats?.enemyPhysicalDamageTakenPct||0;
  const prideMaximum=stats?.enemyPhysicalDamageTakenMaxPct||prideStart;
  const now = Number.isFinite(s.elapsed) ? s.elapsed : 0;
  const auraTime = Math.max(0, now - (e?.startedAt ?? now));
  const prideRamp = prideStart + (prideMaximum - prideStart) * Math.min(1, auraTime / 4);
  const glacialCageTaken=stats?.glacialCage?Math.min(.1,Math.floor(e.chillSeconds||0)*.01):0;
  // Cursed-enemy passives: Evil Eye (increased damage taken), Malediction
  // (+10% taken once enough curse duration expired), Unnerve (+10% spell
  // damage taken; spell source is read from the acting skill's tags).
  const cursed = (stats?.cursedEnemyDamageTakenPct || stats?.maledictionCurseExpiredFraction
    || stats?.unnervedOnCurse) && enemyCursed(s, e);
  const malediction = cursed && stats.maledictionCurseExpiredFraction
    && curseExpiredFraction(s, e) >= stats.maledictionCurseExpiredFraction ? .1 : 0;
  const unnerve = cursed && stats.unnervedOnCurse
    && stats.skillTags?.includes('法术') ? .1 : 0;
  const generalDamageTaken=shock+totemDamageTaken+(stats?.mineDamageTakenPct||0)+(stats?.enemyDamageTakenPct||0)
    +(e.hp<=e.maxHp*.5?(stats?.enemyLowLifeDamageTakenPct||0):0)+glacialCageTaken
    +(cursed ? stats.cursedEnemyDamageTakenPct || 0 : 0)+malediction+unnerve;
  // Bitter Frost: chilled enemies take increased cold damage equal to the
  // chill effect on them.
  const bitterFrostTaken=stats?.bitterFrost&&e.chillTime>0?(e.chill||0):0;
  const elementalTaken=stats?.enemyElementalDamageTakenPct||0;
  if(kind){
    const type=dotDamageType??(kind==='bleed'||kind==='puncture'?'physical':kind==='ignite'||kind==='burn'?'fire':'chaos');
    const hinderedChaos=type==='chaos'&&e.hinderedUntil>s.elapsed?(stats?.hinderedChaosDamageTakenPct||0):0;
    const ashFire=type==='fire'&&e.ashUntil>s.elapsed?.2:0;
    const taken=(1+generalDamageTaken+(elements.includes(type)?elementalTaken:0)+(type==='cold'?bitterFrostTaken:0)+hinderedChaos+ashFire)*(type==='physical'?1+prideRamp:1);
    const dealt=mitigateDamage({damageParts:{[type]:amount},defenses,mode:'dot'}).total*taken*(type==='chaos'?1+markPower(e,'wither'):1)*(1+cursePower(s,e,'rot',stats))*curseDamageTakenMultiplier(s,e,{kind,dotType:type});
    if(e[dummyMeter])e[dummyMeter].parts[type]+=dealt;
    return e.foe&&foeProfile(e).weak===type?dealt*1.35:dealt;
  }
  if(ignoreArmour)defenses.physicalReduction=0;
  const pierce=s.counter==='pierce'?.15:0;
  const element=pierce+(stats?.elementalPenetration||0);
  const result=mitigateDamage({damageParts:parts,defenses,penetration:{
    fire:element+(stats?.firePenetration||0),cold:element+(stats?.coldPenetration||0),
    lightning:element+(stats?.lightningPenetration||0),chaos:pierce+(stats?.chaosPenetration||0)
  }});
  // Increased damage taken scales every channel, while elemental taken stays
  // limited to its matching types. The scaled parts feed leech and meter shares.
  for(const type of Object.keys(result.parts)){
    result.parts[type]*=1+generalDamageTaken+(elements.includes(type)?elementalTaken:0)+(type==='cold'?bitterFrostTaken:0);
    if (type === 'chaos' && e.hinderedUntil > s.elapsed)
      result.parts[type] *= 1 + (stats?.hinderedChaosDamageTakenPct || 0);
    if (type === 'fire' && e.ashUntil > s.elapsed) result.parts[type] *= 1.2;
    if (type === 'physical') {
      result.parts[type] *= 1 + prideRamp;
      if (stats?.stance === 'blood') result.parts[type] *= 1 + (stats.bloodPhysicalHitTaken || 0);
    }
  }
  const extra=result.parts.chaos*markPower(e,'wither');
  const sum=Object.values(result.parts).reduce((total,value)=>total+value,0)+extra;
  const dealt=result.rawTotal?(amount*(sum/result.rawTotal)+curseFlatPhysicalTaken(s,e)*(1-defenses.physicalReduction))*(1+markPower(e,'brittle'))*(1+cursePower(s,e,'hunt',stats))*curseDamageTakenMultiplier(s,e,{parts,isProjectile:stats?.skillTags?.includes('投射物')}):0;
  if(breakdown&&sum){
    const weak=e.foe&&foeProfile(e).weak;
    const total=sum+.35*((result.parts[weak]||0)+(weak==='chaos'?extra:0));
    for(const [type,value] of Object.entries(result.parts)){
      const portion=value+(type==='chaos'?extra:0);
      breakdown[type+'Share']=portion*(weak===type?1.35:1)/total;
    }
  }
  if(e[dummyMeter]&&sum)for(const [type,value] of Object.entries(result.parts))e[dummyMeter].parts[type]+=dealt*(value+(type==='chaos'?extra:0))/sum;
  if(e.foe&&sum){const weak=foeProfile(e).weak;return dealt*(1+.35*(result.parts[weak]+(weak==='chaos'?extra:0))/sum);}
  return dealt;
}
export function shiftPhysicalDamage(parts,r){
  const physical=parts.physical||0;
  const fire=r.physicalTakenAsFire||0,cold=r.physicalTakenAsCold||0;
  const lightning=r.physicalTakenAsLightning||0,chaos=r.physicalTakenAsChaos||0;
  const total=fire+cold+lightning+chaos;
  if(physical<=0||total<=0)return parts;
  const unit=physical/Math.max(1,total);
  return {physical:physical*Math.max(0,1-total),fire:(parts.fire||0)+unit*fire,
    cold:(parts.cold||0)+unit*cold,lightning:(parts.lightning||0)+unit*lightning,chaos:(parts.chaos||0)+unit*chaos};
}
function incomingDamageBySource(s,r,raw,suppressed=false){
  const zone=s.zoneId||0,element=regionElement(s);
  // Late areas mix chaos into the spell portion; the first areas remain elemental.
  const chaos=zone>=6?.10:0;
  const attackParts=shiftPhysicalDamage({physical:raw*.65},r);
  const spellAmount=raw*(suppressed?1-suppressionFraction(r):1);
  const spellParts={[element]:spellAmount*(.35-chaos),chaos:spellAmount*chaos};
  const damageParts=Object.fromEntries(damageTypes.map(type=>[type,(attackParts[type]||0)+(spellParts[type]||0)]));
  const resistance={fire:r.fireResistance,cold:r.coldResistance,lightning:r.lightningResistance,chaos:r.chaosImmune?1:r.chaosResistance};
  const penetration=s.enemy?.isBoss&&zone>=8?{[element]:.05}:0;
  const mitigated=mitigateDamage({damageParts,defenses:{physicalReduction:r.reduction,resistance},penetration});
  const weaken=1-markPower(s.enemy,'weaken');
  // Movement gems are discarded, so the player is always stationary.
  const sand = r.stance === 'sand' ? 1 + (r.sandHitTaken || 0) : 1;
  const total = parts => damageTypes.reduce((sum, type) => {
    const modifier = type === 'physical' ? r.arcticPhysicalHitTaken : type === 'fire' ? r.arcticFireHitTaken : 0;
    const arctic = 1 + (modifier || 0);
    return sum + (parts[type] || 0) * (1 - mitigated.reductions[type]) * weaken * arctic * sand;
  }, 0);
  return {attack:total(attackParts),spell:total(spellParts)};
}
function blockedHitFraction(r){return Math.max(0,Math.min(1,r.blockEffect||0));}
export function incomingParts(s,r,raw,blockedAttack,blockedSpell,suppressed=false){
  const {attack,spell}=incomingDamageBySource(s,r,raw,suppressed);
  const blockEffect=blockedHitFraction(r);
  return {attack:attack*(blockedAttack?blockEffect:1),spell:spell*(blockedSpell?blockEffect:1)};
}
export function incoming(s,r,raw,blockedAttack,blockedSpell,suppressed=false){
  const {attack,spell}=incomingParts(s,r,raw,blockedAttack,blockedSpell,suppressed);
  return attack+spell;
}
export function expectedIncoming(s,r,raw){
  const {attack,spell}=incomingDamageBySource(s,r,raw);
  const blockEffect=blockedHitFraction(r);
  const attackTaken=attack*(1-(r.block||0)*(1-blockEffect));
  const spellTaken=spell*(1-(r.spellBlock||0)*(1-blockEffect))*(1-(r.spellDodge||0));
  return attackTaken+spellTaken*(1-(r.suppression||0)*suppressionFraction(r));
}
