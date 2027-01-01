import {MONSTER_MOD_319_DATA} from '../data/monster-mods-319.mjs';

const selfEffectStats={
  scorch:'scorch_ailment_effect_on_self_+%',
  chill:'cold_ailment_effect_on_self_+%',
  freeze:'cold_ailment_effect_on_self_+%',
  brittle:'cold_ailment_effect_on_self_+%',
  shock:'lightning_ailment_effect_on_self_+%',
  sap:'lightning_ailment_effect_on_self_+%',
};
const adjustments=Object.fromEntries(Object.entries(MONSTER_MOD_319_DATA).map(([id,variants])=>[
  id,Object.fromEntries(Object.entries(selfEffectStats).map(([kind,stat])=>[
    kind,(variants[0].stats.find(line=>line.id===stat)?.min||0)/100,
  ])),
]));

// PoE 3.19 reduced effect on the target joins the inflictor's increased
// effect before the cap; reducing an already capped magnitude is wrong.
export function monsterAilmentEffectAdjustment(enemy,kind){
  let adjustment=0;
  for(const id of enemy?.monsterMods||[])adjustment+=adjustments[id]?.[kind]||0;
  return adjustment;
}
export function monsterAilmentMagnitude(enemy,kind,base,increased=0,cap=Infinity,more=1){
  return Math.min(cap,Math.max(0,base*(1+increased+monsterAilmentEffectAdjustment(enemy,kind))*more));
}
// Retain the inflictor's uncapped input when Shock can proliferate to a
// second target. The second target applies its own effect reduction;
// copying the first target's final magnitude would double-reduce it.
export function monsterShockMagnitude(enemy,base,increased=0,cap=.5,more=1){
  const magnitude=monsterAilmentMagnitude(enemy,'shock',base,increased,cap,more);
  const previous=enemy.shockTime>0?enemy.shock||0:0;
  if(magnitude>=previous)enemy.shockOrigin={base,increased,cap,more};
  return Math.max(previous,magnitude);
}

// Freeze duration and its action-speed reduction are separate. Reduced
// freeze effect can leave a target frozen while allowing it to act.
export function applyMonsterFreeze(enemy,duration,increased=0){
  if(!enemy||!(duration>0))return;
  const effect=monsterAilmentMagnitude(enemy,'freeze',1,increased,1);
  const current=enemy.frozen>0?(enemy.freezeActionLess??1):0;
  enemy.freezeActionLess=Math.max(current,effect);
  enemy.frozen=Math.max(enemy.frozen||0,duration);
}
export function monsterFreezeActionFactor(enemy){
  return enemy?.frozen>0?Math.max(0,1-(enemy.freezeActionLess??1)):1;
}

export function validateMonsterAilmentState(state){
  const finite=(value,lo,hi)=>Number.isFinite(value)&&value>=lo&&value<=hi;
  const origin=value=>value&&typeof value==='object'&&!Array.isArray(value)
    &&Object.keys(value).length===4&&finite(value.base,0,1e6)
    &&finite(value.increased,-1e6,1e6)&&finite(value.cap,0,100)
    &&finite(value.more,0,1e6);
  const enemy=state.enemy;
  if(enemy?.freezeActionLess!==undefined&&!finite(enemy.freezeActionLess,0,1))throw Error('敌人冰冻效果无效。');
  if(enemy?.shockOrigin!==undefined&&!origin(enemy.shockOrigin))throw Error('敌人感电来源无效。');
  const spread=state.flaskShockSpread;
  if(spread!=null&&(!spread||typeof spread!=='object'||Array.isArray(spread)
      ||Object.keys(spread).some(key=>!['origin','shockTime'].includes(key))
      ||!origin(spread.origin)||!finite(spread.shockTime,0,1e7)))throw Error('感电扩散状态无效。');
}
