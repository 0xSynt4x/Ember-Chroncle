import {advanceLeech,leechOnHit} from './leech.mjs';
import {addRecoup,lifeRecoveryLimit} from './recoup.mjs';
import {random} from '../core/systems.mjs';
import {chargeForManaSpent} from './charges.mjs';

// PoB 3.29, Modules/Data.lua: WardRechargeDelay. Independent of the guard tactic.
export const WARD_DELAY = 2;
function manaMaximum(r){
  return Number.isFinite(r.manaCap)?Math.max(0,r.manaCap):Infinity;
}
function availableMana(s,r){
  if(!Number.isFinite(s.mana)||s.mana<0)return 0;
  return Math.min(s.mana,manaMaximum(r));
}
export function survivalStats(r){
  const fullLife=r.lifeBeforeChaosInoculation||r.fullLife;
  r.chaosImmune=!!r.chaosInoculation;
  if(r.chaosInoculation){r.fullLife=r.maxHp=1;r.barrierMax+=Math.ceil(fullLife*.8);}
  r.chargeDelay=2/Math.max(.01,1+(r.fasterESRecharge||0));
  r.manaBeforeLife=r.mindOverMatter ? .4 : 0;
  // Eternal Youth halves the life leech recovery cap; Ghost Reaver doubles
  // the energy shield leech recovery cap.
  r.lifeLeechCap=r.maxHp*.15*(1+r.lifeLeechCapPct)*(r.eternalYouth?.5:1);
  r.manaLeechCap=r.manaCap*.1*(1+r.manaLeechCapPct);
  r.energyShieldLeechCap=r.energyShield*.1*Math.max(0,1+(r.energyShieldLeechCapPct||0))*(r.ghostReaver?2:1);
}
function extraLifeCost(s, r) {
  if (!r.manaCostAsLifeCost || r.chaosImmune || s.playerHp <= r.fullLife / 2) return 0;
  const base = r.manaCost === r.gemManaCost ? r.linkedBaseManaCost : r.manaCost;
  return Math.round(base * r.manaCostAsLifeCost);
}

export function paymentPool(s,r,isAttack){
  const hp=s.playerHp;
  const lifeCost = extraLifeCost(s, r) + (r.skillLifeCost || 0);
  if (hp <= lifeCost || s.barrier < (r.skillShieldCost || 0)) return null;
  const shield = s.barrier - (r.skillShieldCost || 0);
  const mana=availableMana(s,r);
  // Blood Magic: skills cost life instead of mana.
  if(r.bloodMagic)return hp>r.manaCost+lifeCost?'playerHp':null;
  if(r.eldritchBattery&&shield+mana>=r.manaCost)return 'eldritchBattery';
  return mana>=r.manaCost?'mana':null;
}
export function paySkillCost(s,r,pool){
  const cost=r.manaCost;
  const lifeCost = extraLifeCost(s, r) + (r.skillLifeCost || 0);
  const shieldCost = r.skillShieldCost || 0;
  if (s.playerHp <= lifeCost + (pool === 'playerHp' ? cost : 0) || shieldCost > s.barrier) return false;
  if(pool==='eldritchBattery'){
    const barrier=Number(s.barrier)-shieldCost,mana=availableMana(s,r);
    if(!r.eldritchBattery||!Number.isFinite(cost)||cost<0||!Number.isFinite(barrier)||barrier<0||
      barrier+mana<cost)return false;
    const manaPaid=Math.max(0,cost-barrier);
    s.mana=mana;
    s.barrier-=cost-manaPaid+shieldCost;
    if (lifeCost) s.playerHp -= lifeCost;
    s.mana-=manaPaid;
    if(manaPaid>0){
      chargeForManaSpent(s.charges,manaPaid);
      if(r.manaCostRefundChance>0&&random(s)<r.manaCostRefundChance)s.mana=Math.min(manaMaximum(r),s.mana+manaPaid);
    }
    return true;
  }
  if(!['mana','playerHp','barrier'].includes(pool)||!Number.isFinite(cost)||cost<0)return false;
  const current=pool==='mana'?availableMana(s,r):pool==='barrier'?s.barrier-shieldCost:s[pool];
  if(!Number.isFinite(current)||current<cost)return false;
  if (pool !== 'barrier' && shieldCost) s.barrier -= shieldCost;
  s[pool]=current-cost;
  if (lifeCost) s.playerHp -= lifeCost;
  if(pool==='mana')chargeForManaSpent(s.charges,cost);
  if(pool==='mana'&&cost>0&&r.manaCostRefundChance>0&&random(s)<r.manaCostRefundChance)s.mana=Math.min(manaMaximum(r),s.mana+cost);
  return true;
}
export function takeHit(s,r,amount,chaos=0){
  const incoming=Math.max(0,amount+(r.chaosImmune?0:chaos));
  const warded=s.elapsed>=s.wardBrokenUntil?Math.min(r.ward||0,incoming):0;
  if(warded>0)s.wardBrokenUntil=s.elapsed+WARD_DELAY;
  const lost=loseResources(s,r,incoming,warded,true);
  addRecoup(s,r,incoming-warded);
  return lost;
}
export function loseResources(s,r,incoming,warded=0,hit=false){
  const rest=incoming-warded;
  const manaDamage=rest*r.manaBeforeLife;
  const shieldTarget=r.eldritchBattery?manaDamage:rest;
  const absorbed=Math.min(s.barrier,shieldTarget);
  const manaAfterShield=r.eldritchBattery?Math.max(0,manaDamage-absorbed):(rest-absorbed)*r.manaBeforeLife;
  const mana=availableMana(s,r);
  const diverted=Math.min(mana,manaAfterShield);
  if(incoming>0&&(!r.wickedWard||s.barrier>=r.barrierMax||s.elapsed-s.rechargeStartedAt>=4))delete s.rechargeStartedAt;
  s.barrier-=absorbed;s.mana=mana-diverted;
  let lost=rest-absorbed-diverted;
  let prevented = 0;
  if (hit && r.preventedBelowHalf > 0 && !r.chaosImmune) {
    const aboveHalf = Math.max(0, s.playerHp - r.fullLife / 2);
    prevented = Math.max(0, lost - aboveHalf) * r.preventedBelowHalf;
    lost -= prevented;
    if (prevented > 0 && s.playerHp > lost) {
      const perTick = prevented * r.delayedLifeLossPct / 16;
      const last = s.delayedLifeLoss.at(-1);
      if (last?.ticks === 16) last.perTick += perTick;
      else s.delayedLifeLoss.push({ticks:16, perTick});
    }
  }
  s.playerHp=Math.max(0,s.playerHp-lost);
  if(incoming>0)s.lastDamageAt=s.elapsed;
  s.lastWound={amount:lost,warded,absorbed,diverted,at:s.elapsed};
  if (prevented) s.lastWound.prevented = prevented;
  return lost;
}
// Deferred life loss bypasses mitigation, ward, recoup and on-hit effects.
export function tickDelayedLifeLoss(s) {
  if (!s.delayedLifeLoss.length) return;
  let loss = 0;
  for (const portion of s.delayedLifeLoss) {
    loss += portion.perTick;
    portion.ticks--;
  }
  if (!s.delayedLifeLoss[0].ticks) s.delayedLifeLoss.shift();
  s.playerHp = Math.max(0, s.playerHp - loss);
  if (!s.playerHp) s.lastWound = {raw:loss, mitigated:loss, amount:loss, absorbed:0, diverted:0, delayed:true, at:s.elapsed};
}

export function validateDelayedLifeLoss(s) {
  if (!Array.isArray(s.delayedLifeLoss) || s.delayedLifeLoss.length > 16 ||
      (s.delayedLifeLoss.length && (s.recovery > 0 || s.playerHp <= 0))) throw Error('石化之血延后生命损失无效。');
  let previous = 0;
  for (const entry of s.delayedLifeLoss) {
    if (!Number.isInteger(entry?.ticks) || entry.ticks <= previous || entry.ticks > 16 || Object.keys(entry).length !== 2 ||
        !Number.isFinite(entry.perTick) || entry.perTick <= 0 || entry.perTick > 1e9) throw Error('石化之血分摊时间或数值无效。');
    previous = entry.ticks;
  }
}

const limits=(s,r)=>({hp:s.playerHp,maxHp:r.maxHp,mana:s.mana,maxMana:r.manaCap,energyShield:s.barrier,maxEnergyShield:r.barrierMax,lifeCap:r.lifeLeechCap,manaCap:r.manaLeechCap,energyShieldCap:r.energyShieldLeechCap});
export function drainHit(s,r,damage,physicalShare=0,breakdown,criticalHit=false,melee=false){
  let lifeRate=r.lifeLeech+r.physicalLifeLeech*physicalShare;
  if(criticalHit)lifeRate+=r.lifeLeechOnCrit||0;
  if(breakdown)for(const type of ['fire','cold','lightning','chaos'])lifeRate+=(r[type+'LifeLeech']||0)*(breakdown[type+'Share']||0);
  const manaRate=r.manaLeech+r.physicalManaLeech*physicalShare;
  if(s.barrier>=r.barrierMax)s.leech.energyShield=[];
  let energyShieldRate=s.barrier<r.barrierMax?(r.energyShieldLeech||0)+(r.spellEnergyShieldLeech||0):0;
  if(s.barrier<r.barrierMax&&breakdown)for(const type of ['fire','cold','lightning'])energyShieldRate+=(r[type+'EnergyShieldLeech']||0)*(breakdown[type+'Share']||0);
  if(!damage||(!lifeRate&&!manaRate&&!energyShieldRate))return;
  // Vaal Pact: life leech from melee damage is instant.
  if(r.vaalPact&&melee&&lifeRate>0&&s.playerHp<r.maxHp){
    const before=s.playerHp;
    s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+damage*lifeRate*(r.lifeRecoveryMod??1));
    if(s.lifeLog)s.lifeLog.lifeLeech+=Math.max(0,s.playerHp-before);
    lifeRate=0;
    if(!manaRate&&!energyShieldRate)return;
  }
  // Ghost Reaver: leech energy shield instead of life.
  if(r.ghostReaver&&lifeRate>0){energyShieldRate+=lifeRate;lifeRate=0;}
  s.leech=leechOnHit(s.leech,{...limits(s,r),maxEnergyShield:r.energyShield,damage,lifeDuration:3/(1+r.lifeLeechSpeedPct),manaDuration:3/(1+r.manaLeechSpeedPct),lifeRate:s.playerHp<r.maxHp?lifeRate:0,manaRate:s.mana<r.manaCap?manaRate:0,energyShieldRate,energyShieldSpeedMod:Math.max(0,1+(r.energyShieldLeechSpeedPct||0))}).state;
}
export function canRecharge(s,r){return s.elapsed-s.lastDamageAt>=r.chargeDelay||Boolean(r.vaalEsRechargeNotDelayed)||Boolean(r.wickedWard&&s.rechargeStartedAt!==undefined);}
export function recoverLifeOnIgnite(s,r,alreadyIgnited){
  if(alreadyIgnited||r.vaalPact)return 0;
  const amount=r.fullLife*(r.lifeOnIgnitePct||0)+(r.lifeOnIgnite||0);
  if(!(amount>0))return 0;
  const before=s.playerHp;s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+amount);
  const recovered=Math.max(0,s.playerHp-before);s.lifeLog.igniteRecovery+=recovered;return recovered;
}
export function tickRecovery(s,r,dt){
  const recharge=canRecharge(s,r)?r.chargeRate:0;
  if(r.wickedWard&&recharge>0&&s.barrier<r.barrierMax)s.rechargeStartedAt??=s.elapsed;
  // Divine Shield regenerates energy shield from physical damage prevented
  // from hits in the past 4 seconds.
  let divineShieldRegen=0;
  if(r.divineShield&&s.divineShieldPrevented?.length){
    s.divineShieldPrevented=s.divineShieldPrevented.filter(entry=>s.elapsed-entry.at<4);
    divineShieldRegen=.03*s.divineShieldPrevented.reduce((sum,entry)=>sum+entry.amount,0);
  }
  // Eternal Youth: energy shield recharge applies to life instead.
  const barrierRecharge=r.eternalYouth?0:recharge;
  s.barrier=Math.min(r.barrierMax,s.barrier+(barrierRecharge+divineShieldRegen+(r.energyShieldRegenPerSecond||0)+(r.zealotsOath?r.regen:0))*dt);
  if(s.barrier>=r.barrierMax||!r.wickedWard)delete s.rechargeStartedAt;
  if(r.eternalYouth&&recharge>0&&!r.vaalPact)
    s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+recharge*dt*(r.lifeRecoveryMod??1));
  if(!r.zealotsOath&&!r.vaalPact)s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+r.regen*dt);
  if(s.leech.life.length||s.leech.mana.length||s.leech.energyShield.length){
    const next=advanceLeech(s.leech,{...limits(s,r),dt,lifeRecoveryMod:r.lifeRecoveryMod,manaRecoveryMod:r.manaRecoveryMod,energyShieldRecoveryMod:r.esRecoveryMod});
    next.hp = Math.min(lifeRecoveryLimit(s,r), next.hp);
    if(s.lifeLog){s.lifeLog.lifeLeech+=Math.max(0,next.hp-s.playerHp);s.lifeLog.manaLeech+=Math.max(0,next.mana-s.mana);}
    s.playerHp=next.hp;s.mana=next.mana;s.barrier=next.energyShield;s.leech=next.state;
  }
}
