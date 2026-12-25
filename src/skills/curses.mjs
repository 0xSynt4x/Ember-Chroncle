import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {gemEquipmentStats, linkedGemLevel} from '../core/systems.mjs';
import {resolveGemLevel} from './gem-levels.mjs';
import {monsterModEffects} from '../combat/monster-mods.mjs';

// Legacy mechanic curse id -> curse gem id, for hexproof-pierce passives.
const LEGACY_CURSE_GEM = {frailty:'mechanic-curse-frailty', chains:'mechanic-curse-chains',
  abyss:'mechanic-curse-abyss'};

export const CURSES=[
  {id:'frailty',name:'剥色',desc:'火焰、冰霜、闪电抗性各降低 12 个百分点。',mark:false,power:.12},
  {id:'chains',name:'迟暮',desc:'敌人行动速度降低 20%，与冰缓相乘。',mark:false,power:.2},
  {id:'rot',name:'蚀骨',desc:'敌人受到的持续伤害提高 25%。',mark:false,power:.25},
  {id:'hunt',name:'猎痕',desc:'敌人受到的直击伤害提高 12%。',mark:true,power:.12},
  {id:'abyss',name:'深渊',desc:'混沌抗性降低 15 个百分点。',mark:true,power:.15}
];
const rules=new Map(CURSES.map(x=>[x.id,x]));
export function curseGemInfo(s,id,stats){
  const gemId=`mechanic-curse-${id}`;
  const source=GEM_LEVEL_DATA[gemId];
  if(!source)return null;
  const linked=linkedGemLevel(s,`curse-support-${id}`,stats);
  if(!linked)return null;
  const info=resolveGemLevel(gemId,linked.base,stats??gemEquipmentStats(s),true);
  if(gemId.startsWith('mechanic-curse-')){
    const sourcePower=source.values?.[0]?.[info.level-1];
    const power=id==='frailty'&&info.level>=3&&Number.isFinite(sourcePower)
      ?-sourcePower/100
      :rules.get(id).power;
    return {...info,power};
  }
  // The linked variants keep their level-one strength and use the source's
  // resistance or action speed reduction in percentage points thereafter.
  const [reduction]=source.values;
  const power=rules.get(id).power+(reduction[0]-reduction[info.level-1])/100;
  return {...info,power};
}
export function curseGemText(s,id,stats){
  const {desc}=rules.get(id);
  const info=curseGemInfo(s,id,stats);
  if(info)return `宝石 ${info.level} 级 · ${desc.replace(/\d+/,Math.round(info.power*100))}`;
  return GEM_LEVEL_DATA[`mechanic-curse-${id}`]?desc:`${desc}本作专属效果，宝石等级未结算。`;
}
export function clearCurses(enemy){
  if(!enemy)return;
  delete enemy.curseUntil;
  delete enemy.curseDuration;
  delete enemy.lastingHex;
}
export function curseDuration(stats){
  return 6*(1+(stats?.curseDurationPct||0));
}
export function hasActiveMark(s,e=s.enemy){
  return e?.curseUntil>s.elapsed && s.curses?.some(id=>rules.get(id)?.mark)===true;
}
export function markedDamageMultiplier(s,e,stats,kind){
  if(!stats||!hasActiveMark(s,e))return 1;
  const hitOrAilment=!kind||kind==='ignite'||kind==='bleed'||kind==='poison';
  const bonus=hitOrAilment ? stats.markedHitAilmentDamagePct||0 : 0;
  return (1+bonus)*(1+(stats.markedDamageTakenPct||0));
}
export function selectCurseSources(ids){
  const selected=[];
  for(const id of ids||[]){
    if(!rules.has(id)||selected.includes(id))continue;
    const rule=rules.get(id);
    if(rule.mark&&selected.some(key=>rules.get(key).mark))continue;
    if(selected.length>=2)break;
    selected.push(id);
  }
  return selected;
}
export function applyCurses(s,stats,sourceIds=[]){
  let sources=selectCurseSources(sourceIds);
  if(s.enemy&&monsterModEffects(s.enemy).hexproof)
    sources=sources.filter(id=>rules.get(id).mark||stats?.[`hexproofPierce:${LEGACY_CURSE_GEM[id]}`]);
  if(!sources.length)return;
  // Only a fresh application counts as "cursed an Enemy Recently";
  // per-hit duration refreshes of an already-active curse do not.
  if(!(s.enemy?.curseUntil>s.elapsed))s.recent.curseEnemy=s.elapsed;
  for(const id of sources){
    if(s.curses.includes(id))continue;
    const rule=rules.get(id),marked=s.curses.findIndex(key=>rules.get(key).mark);
    if(rule.mark&&marked>=0)s.curses.splice(marked,1);
    else if(s.curses.length>=2)s.curses.shift();
    s.curses.push(id);
  }
  const duration=curseDuration(stats);
  s.enemy.curseUntil=s.elapsed+duration;
  if(duration>6)s.enemy.curseDuration=duration;
  else delete s.enemy.curseDuration;
  if(sources.some(id=>rules.get(id).mark))s.recent.markCast=s.elapsed;
  if(stats.hexMaster&&sources.some(id=>!rules.get(id).mark))s.enemy.lastingHex=true;
}
export function cursePower(s,e,id,stats){
  if(!e||!s.curses?.includes(id))return 0;
  const rule=rules.get(id);
  const permanent=stats?.hexMaster&&e.lastingHex&&!rule.mark;
  if(!permanent&&!(e.curseUntil>s.elapsed))return 0;
  const specific=stats?.[`${id}CurseEffectPct`]||0;
  const markBonus=rule.mark ? stats?.markEffectPct||0 : 0;
  const effectiveness=(1+(stats?.curseEffectPct||0)+specific+markBonus)*(stats?.hexMaster ? .8 : 1);
  const power=curseGemInfo(s,id,stats)?.power??rule.power;
  return power*(e.isBoss&&!rule.mark ? .5 : 1)*effectiveness;
}
export function restoreCurses(s){
  if(s.curses===undefined)s.curses=[];
  const list=s.curses,end=s.enemy?.curseUntil;
  if(!Array.isArray(list)||list.length>2||new Set(list).size!==list.length||list.some(k=>!rules.has(k))||list.filter(k=>rules.get(k).mark).length>1)throw Error('诅咒与印记配置无效。');
  // Snapshot the duration at application. The four passive sources each add 15%.
  const duration=s.enemy?.curseDuration;
  if(duration!==undefined){
    const points=(duration-6)/.9;
    if(end===undefined||!Number.isFinite(duration)||Math.round(points)<1||Math.round(points)>4||
        Math.abs(points-Math.round(points))>1e-7)throw Error('诅咒持续时间无效。');
  }
  if(end!==undefined&&(!list.length||!Number.isFinite(end)||end<0||end>s.elapsed+(duration??6)))throw Error('诅咒时间无效。');
  const lasting=s.enemy?.lastingHex;
  if(lasting!==undefined&&(lasting!==true||end===undefined||!list.some(id=>!rules.get(id).mark)))throw Error('持续咒术记录无效。');
}
