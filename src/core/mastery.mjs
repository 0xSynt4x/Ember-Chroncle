import {TREE_NODES} from './talent-tree.mjs';

// One choice per region, not per notable. A second notable keeps the choice
// alive when the original anchor is refunded. Sockets share the frame only.
export const schools={
  warrior:['熔炉',['淬体','生命 +6%',{hpPct:.06}],['重铸','护甲 +110',{armor:110}],['余温','每秒回复 5 生命',{regen:5}]],
  ranger:['逐风',['疾弦','攻击速度 +5%',{attackSpeed:.05}],['游身','闪避值 +150',{evasionRating:150}],['穿云','命中值 +20%',{accuracyPct:.2}]],
  witch:['星火',['咏唱','施法速度 +6%',{castSpeed:.06}],['聚能','法术伤害 +14%',{spellDamagePct:.14}],['镜面','能量护盾 +40',{energyShield:40}]],
  duelist:['锋刃',['饮血','每次攻击命中回复 4 生命',{lifeOnHit:4}],['架势','攻击格挡 +4 个百分点',{block:.04}],['破阵','攻击附加 4–8 物理伤害',{attackMin:4,attackMax:8}]],
  templar:['圣印',['庇护','元素抗性 +5 个百分点',{resistance:.05}],['裁决','元素伤害 +14%',{elementalDamagePct:.14}],['戒律','法术格挡 +5 个百分点',{spellBlock:.05}]],
  shadow:['暗幕',['寻隙','暴击率 +1.5 个百分点',{critChance:.015}],['绝杀','暴击倍率 +18 个百分点',{critMulti:.18}],['匿踪','闪避率 +3 个百分点',{evasion:.03}]],
  scion:['命线',['交汇','所有属性 +12',{allAttributes:12}],['星芒','伤害 +9%',{damagePct:.09}],['长生','最大生命 +48',{maxHp:48}]]
};
const anchors=new Map(TREE_NODES.filter(n=>n.kind==='notable'&&!n.isJewelSocket).map(n=>[n.id,n.branch]));
export const unlocked=(s,branch)=>s.allocated.some(id=>anchors.get(id)===branch);
export const choice=(s,branch)=>Object.hasOwn(schools,branch)&&unlocked(s,branch)?schools[branch].slice(1).find(([name])=>name===s.masteries?.[branch]):undefined;
export function validateMasteries(s){
  const m=s.masteries;
  if(m!==undefined&&(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!choice(s,k))))throw Error('天赋专精无效或尚未解锁。');
}
export function specialize(s,branch,name){
  const next=Object.hasOwn(schools,branch)&&schools[branch].slice(1).find(row=>row[0]===name);
  if(!next||!unlocked(s,branch))return {ok:false,message:'请先点亮该区域的大天赋。'};
  const old=choice(s,branch);
  if(old===next)return {ok:false,message:'已选择这项专精。'};
  if(old&&s.currency.regret<1)return {ok:false,message:'更换专精需要 1 颗后悔石。'};
  if(old)s.currency.regret--;
  s.masteries={...s.masteries,[branch]:name};
  return {ok:true,message:`${schools[branch][0]}专精 · ${name}：${next[1]}`};
}
