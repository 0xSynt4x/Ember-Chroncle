const rules=[
  ['strength','铸骨','每点力量增加 2 护甲','护甲'],
  ['dexterity','疾行','每 10 敏捷增加 1% 行动速度，最多 30%','速度'],
  ['intelligence','静思','每 10 智慧每秒回复 0.5 魔力','魔力秒回'],
  ['life','血潮','每 100 可用生命上限增加 1% 技能伤害，最多 30%','技能伤害'],
  ['mana','澄壁','最大魔力的 25% 额外转为护盾，向下取整','护盾'],
  ['armor','铁鸣','每 100 护甲增加 2% 技能伤害，最多 30%','技能伤害'],
  ['shield','镜光','每 100 护盾上限增加 3% 技能伤害，最多 30%','技能伤害'],
  ['resist','折霜','三系平均溢出抗性的 50% 转为混沌抗性，最多 25%','混沌抗性'],
  ['accuracy','洞察','超过当前区域 95% 命中所需值后，每 10 多余命中增加 1% 暴击倍率，最多 50%','暴击倍率'],
  ['minion','共魂','召唤伤害加成的 50% 额外用于技能伤害，最多 30%','技能伤害']
];
export function toggleStack(s,id){
  const rule=rules.find(x=>x[0]===id);
  if(!rule)return {ok:false,message:'未知属性换算。'};
  const on=s.stacking.includes(id);
  if(on)s.stacking=s.stacking.filter(x=>x!==id);
  else if(s.stacking.length>=2)return {ok:false,message:'请先取消一种属性换算。'};
  else s.stacking.push(id);
  return {ok:true,message:`${rule[1]}已${on?'取消':'开启'}。`};
}
export function restoreStacks(s){
  if(s.stacking===undefined)s.stacking=[];
  const ids=s.stacking;
  if(!Array.isArray(ids)||ids.length>2||new Set(ids).size!==ids.length||ids.some(id=>!rules.some(x=>x[0]===id)))throw Error('属性换算配置无效。');
}
const fmt=x=>Number(x.toFixed(2));
export function applyStacks(s,r,evasion){
  const overflow=x=>Math.max(0,x-r.resistCap);
  const source=[r.strength,r.dexterity,r.intelligence,r.maxHp,r.maxMana,r.armor,r.barrierMax,
    (overflow(r.resistance)+2*overflow(r.resistance+r.fireLightningRes))/3,
    Math.max(0,r.accuracy-19*Math.pow(evasion/4,.8)),r.minionPct].map(v=>Math.max(0,v));
  const [str,dex,int,hp,mp,armor,shield,res,acc,minion]=source;
  const gains=[r.ghostDance?0:str*2,Math.min(.3,dex*.001,1.5-r.attackSpeed),int*.05,Math.min(.3,hp*.0001),Math.floor(mp/4),
    Math.min(.3,armor*.0002),Math.min(.3,shield*.0003),Math.min(.25,res/2,Math.max(0,.75-r.chaosResistance)),
    r.noCrit?0:Math.min(.5,acc*.001,4-r.critMulti),Math.min(.3,minion/2)];
  const gain=i=>s.stacking?.includes(rules[i][0])?gains[i]:0;
  r.armor+=gain(0);r.attackSpeed+=gain(1);r.manaRegen+=gain(2);
  r.skillMultiplier*=1+(gain(3)+gain(5)+gain(6)+gain(9));
  r.barrierMax+=gain(4);
  r.chaosResistance+=gain(7);r.critMulti+=gain(8);
  // Keep formatting out of the repeated combat calculations.
  Object.defineProperty(r,'stackRows',{enumerable:true,get:()=>rules.map(([id,name,desc,label],i)=>({id,name,desc,
    source:i===7||i===9?`${fmt(source[i]*100)}%`:String(fmt(source[i])),
    gain:`${label} +${[0,2,4].includes(i)?fmt(gains[i]):fmt(gains[i]*100)+'%'}`}))});
}
