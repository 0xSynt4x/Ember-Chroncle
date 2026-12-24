import {strike as outgoing} from '../combat/defense.mjs';
import {paymentPool,paySkillCost} from '../combat/survival.mjs';
import {lifeRecoveryLimit} from '../combat/recoup.mjs';
import {random} from '../core/systems.mjs';
import {rollBleedingHitCharge} from '../combat/charges.mjs';
export const TRIGGERS=[
 ['attack','追刃','攻击技能结算后',3,1.5,.35],['crit','星裂','主技能暴击',5,2,.8],
 ['block','回击','格挡',2,1,.55],['dodge','掠影','闪避',2,1,.5],
 ['hurt','缝伤','受伤损失生命',4,4,0,.08],['kill','余温','非触发技击杀',2,2,0,.06],
 ['low','绝境回春','生命不高于 35%',6,8,0,.2],['spent','回流','主技能支付资源后',2,2,0,.04],
 ['period','钟鸣','战斗时钟每 3 秒',4,3,.65]
].map(([id,name,event,cost,cooldown,scale,heal])=>({id,name,event,cost,cooldown,scale,heal,desc:scale?`追加主技能基础直击的 ${Math.round(scale*100)}%，沿用伤害类型，不暴击。`:`回复 ${Math.round(heal*100)}% 可用生命上限。`}));
const byId=new Map(TRIGGERS.map(t=>[t.id,t]));
export const newTriggers=()=>({active:[],ready:{},counts:{},failure:null,last:null});
const bondRestriction='先祖魂约禁止亲自造成技能伤害';
const reasons=['冷却中','资源不足','生命已满','目标已倒下','无有效伤害',bondRestriction];
export function validateTriggers(t,now){
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const validLog=x=>x===null||record(x)&&byId.has(x.id)&&Number.isFinite(x.at)&&x.at>=0&&x.at<=now;
  if(!record(t)||!Array.isArray(t.active)||t.active.length>2||new Set(t.active).size!==t.active.length||!t.active.every(k=>byId.has(k))||
    !record(t.ready)||!Object.entries(t.ready).every(([k,v])=>byId.has(k)&&Number.isFinite(v)&&v>=0&&v<=now+byId.get(k).cooldown)||
    !record(t.counts)||!Object.entries(t.counts).every(([k,v])=>byId.has(k)&&Number.isSafeInteger(v)&&v>=0)||
    !validLog(t.last)||!validLog(t.failure)||t.failure&&!reasons.includes(t.failure.reason))throw Error('触发技能记录无效。');
}
// Only primary combat actions emit events. Secondary damage never enters the attack loop.
export function trigger(s,r,events,recordDamage,ailmentAge=0){
  const t=s.triggers,e=s.enemy,at=s.elapsed;
  if(!t.active.length||s.playerHp<=0)return;
  for(const id of t.active){
    if(!events.includes(id))continue;
    const a=byId.get(id),raw=a.scale*r.triggerBase;
    if(a.scale&&r.ancestralBond){
      t.failure={id,at,reason:bondRestriction};
      continue;
    }
    const pool=paymentPool(s,{...r,manaCost:a.cost},false);
    const reason=t.ready[id]>at?0:a.scale&&!(e?.hp>0)?3:a.scale&&!raw?4:a.heal&&s.playerHp>=lifeRecoveryLimit(s,r)?2:!pool?1:-1;
    if(reason>=0){t.failure={id,at,reason:reasons[reason]};continue;}
    const cooldown=a.cooldown/(1+(r.globalCooldownRecovery??0));
    if(!paySkillCost(s,{...r,manaCost:a.cost},pool)){t.failure={id,at,reason:reasons[1]};continue;}
    t.ready[id]=at+cooldown;t.counts[id]=(t.counts[id]||0)+1;t.last={id,at};
    if(a.heal)s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+r.maxHp*a.heal);
    else{
      const mitigated=outgoing(s,e,raw,r.damageParts,undefined,r),lost=Math.min(e.hp,mitigated);
      if(lost>0)rollBleedingHitCharge(s.charges,e,r,()=>random(s),ailmentAge);
      e.hp-=lost;recordDamage(e,'direct',lost);
      if(!e.hp)e.triggerKill=true;
    }
  }
}
