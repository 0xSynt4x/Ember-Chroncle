import {advanceLeech,leechOnHit} from './leech.mjs';
import {addRecoup,lifeRecoveryLimit} from './recoup.mjs';
import {random} from '../core/systems.mjs';
import {chargeForManaSpent} from './charges.mjs';
import {chargeManaFlask} from './mana-flask.mjs';
import {noteManaSpent} from './elder-shaper.mjs';
import {flaskBase,flaskChargesMax} from '../items/flasks.mjs';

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
  // Mask of the Spirit Drinker / Stitched Demon: cannot gain energy
  // shield (and it starts at zero), so the current pool stays zero.
  // Maximum energy shield still exists: the masks' life-regen tiers and
  // Ephemeral Edge scale from it, so keep r.energyShield and only zero
  // the gainable pool (barrier clamps to barrierMax everywhere).
  if(r.cannotGainEnergyShield){
    void r.energyShieldStartsAtZero;
    r.barrierMax=0;
  }
  r.chargeDelay=2/Math.max(.01,1+(r.fasterESRecharge||0));
  r.manaBeforeLife=r.mindOverMatter ? .4 : 0;
  // Eternal Youth halves the life leech recovery cap; Ghost Reaver doubles
  // the energy shield leech recovery cap. Vaal Pact (3.19) doubles the
  // maximum total Life Recovery per second from Leech.
  r.lifeLeechCap=r.maxHp*.15*(1+r.lifeLeechCapPct)*(r.eternalYouth?.5:1)*(r.vaalPact?2:1);
  r.manaLeechCap=r.manaCap*.1*(1+r.manaLeechCapPct);
  r.energyShieldLeechCap=r.energyShield*.1*Math.max(0,1+(r.energyShieldLeechCapPct||0))*(r.ghostReaver?2:1);
}
function extraLifeCost(s, r) {
  if (!r.manaCostAsLifeCost || r.chaosImmune || s.playerHp <= r.fullLife / 2) return 0;
  const base = r.manaCost === r.gemManaCost ? r.linkedBaseManaCost : r.manaCost;
  return Math.round(base * r.manaCostAsLifeCost);
}

// B13b cost channels: Covenant base costs are a share of the base mana
// cost (linkedBaseManaCost, before efficiency), paid in life / ES on top
// of the mana cost. Attack/curse life cost and ES cost replace the pool.
function covenantCosts(r){
  const base=r.linkedBaseManaCost ?? r.manaCost ?? 0;
  return {life:Math.round(base*(r.covenantLifeCostPct||0)),
    shield:Math.round(base*(r.covenantEsCostPct||0))};
}
function totalLifeCost(s,r){
  const total=extraLifeCost(s,r)+(r.skillLifeCost||0)+covenantCosts(r).life;
  return Math.round(total*(1-Math.min(.9,r.lifeCostReductionPct||0)));
}
function lifePoolCost(r,cost){
  return Math.round(cost*(1-Math.min(.9,r.lifeCostReductionPct||0)));
}
function onSkillPaid(s,r,cost){
  if(r.chaosSkillUseLoseLifeEsPct&&r.skillTags?.includes('混沌')){
    s.playerHp=Math.max(0,s.playerHp-(r.fullLife||0)*r.chaosSkillUseLoseLifeEsPct);
    s.barrier=Math.max(0,(s.barrier||0)-(r.barrierMax||0)*r.chaosSkillUseLoseLifeEsPct);
  }
  if(r.spellPayManaRefundEvery5&&r.skillTags?.includes('法术')&&cost>0){
    s.spellPayCount=(s.spellPayCount||0)+1;
    if(s.spellPayCount%5===0)
      s.mana=Math.min(manaMaximum(r),(s.mana||0)+cost);
  }
  if(r.skillUseManaRecoverChance&&random(s)<r.skillUseManaRecoverChance)
    s.mana=Math.min(manaMaximum(r),(s.mana||0)+(r.maxMana||0)*.1);
}
function totalShieldCost(r){return (r.skillShieldCost||0)+covenantCosts(r).shield;}
function noteManaPaid(s,r,paid){
  if(!(paid>0))return;
  chargeForManaSpent(s.charges,paid);noteManaSpent(s,paid);
  // Scold's Bridle: physical self-damage from upfront mana spent,
  // mitigated by physical reduction, settled immediately.
  if(r.scoldManaDamagePct>0){
    const amount=paid*r.scoldManaDamagePct*(1-Math.min(.9,r.reduction||0));
    s.playerHp=Math.max(0,s.playerHp-amount);
    s.lastWound={amount,warded:0,absorbed:0,diverted:0,at:s.elapsed,kind:'scold'};
  }
  // Ravenous Passion: rage per total 200 mana spent.
  if(r.ragePer200Mana>0&&s.rage){
    s.rageManaSpent=(s.rageManaSpent||0)+paid;
    while(s.rageManaSpent>=200){
      s.rageManaSpent-=200;
      const cap=r.rageCap||50;
      s.rage.value=Math.min(cap,(s.rage.value||0)+r.ragePer200Mana);
      s.rage.lastGain=s.elapsed;s.rage.lossProgress=0;
    }
  }
  // Tawhanuku's Timing: every third spell cost paid grants that much ES.
  if(r.esGainEveryThirdCost&&r.skillTags?.includes('法术')){
    s.costPaymentCount=(s.costPaymentCount||0)+1;
    if(s.costPaymentCount%3===0)
      s.barrier=Math.min(r.barrierMax||0,(s.barrier||0)+paid);
  }
}
export function paymentPool(s,r,isAttack){
  const hp=s.playerHp;
  const lifeCost = totalLifeCost(s, r);
  if (hp <= lifeCost || s.barrier < totalShieldCost(r)) return null;
  const shield = s.barrier - totalShieldCost(r);
  const mana=availableMana(s,r);
  // Soul Taker / Kingmaker: insufficient mana does not prevent melee
  // attacks; whatever mana is available is still spent.
  if(r.meleeAttacksIgnoreMana&&isAttack&&r.skillTags?.includes('近战'))
    return 'meleeManaBypass';
  // Blood Magic / Hezmana's Bloodlust / Waxen Soul: life instead of mana.
  // Slavedriver's Hand: trap-throwing skills cost life instead of mana.
  if(r.bloodMagic||r.lifetapCost||(r.attackLifeCost&&isAttack)||
    (r.trapSkillsCostLife&&r.trapMode)||
    (r.curseLifeCost&&r.skillTags?.includes('诅咒')))
    return hp>lifePoolCost(r,r.manaCost)+lifeCost?'playerHp':null;
  // Whispers of Infinity: ES instead of mana or life.
  if(r.esCost)return shield>=r.manaCost?'barrier':null;
  if(r.eldritchBattery&&shield+mana>=r.manaCost)return 'eldritchBattery';
  return mana>=r.manaCost?'mana':null;
}
// opts.mainSkill: only the main skill's own payment triggers the
// on-use mastery hooks (chaos lose life/ES, spell-pay refund, skill-use
// mana recovery); secondary payments (curses, warcries, blessings,
// triggers, equipment convocation) share the main skill's tags in r and
// must not fire them.
export function paySkillCost(s,r,pool,opts={}){
  const cost=r.manaCost;
  const lifeCost = totalLifeCost(s, r);
  const shieldCost = totalShieldCost(r);
  if(pool==='meleeManaBypass'){
    if(!r.meleeAttacksIgnoreMana||!Number.isFinite(cost)||cost<0||
      s.playerHp<=lifeCost||shieldCost>s.barrier)return false;
    if(shieldCost)s.barrier-=shieldCost;
    if(lifeCost)s.playerHp-=lifeCost;
    const paid=Math.min(availableMana(s,r),cost);
    s.mana=availableMana(s,r)-paid;
    noteManaPaid(s,r,paid);
    if(opts.mainSkill)onSkillPaid(s,r,cost);
    return true;
  }
  if (s.playerHp <= lifeCost + (pool === 'playerHp' ? lifePoolCost(r,cost) : 0) || shieldCost > s.barrier) return false;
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
      noteManaPaid(s,r,manaPaid);
      if(r.manaCostRefundChance>0&&random(s)<r.manaCostRefundChance)s.mana=Math.min(manaMaximum(r),s.mana+manaPaid);
    }
    if(opts.mainSkill)onSkillPaid(s,r,cost);
    return true;
  }
  if(!['mana','playerHp','barrier'].includes(pool)||!Number.isFinite(cost)||cost<0)return false;
  const poolCost=pool==='playerHp'?lifePoolCost(r,cost):cost;
  const current=pool==='mana'?availableMana(s,r):pool==='barrier'?s.barrier-shieldCost:s[pool];
  if(!Number.isFinite(current)||current<poolCost)return false;
  if (pool !== 'barrier' && shieldCost) s.barrier -= shieldCost;
  s[pool]=current-poolCost;
  if (lifeCost) s.playerHp -= lifeCost;
  if(pool==='mana')noteManaPaid(s,r,cost);
  if(pool==='mana'&&cost>0&&r.manaCostRefundChance>0&&random(s)<r.manaCostRefundChance)s.mana=Math.min(manaMaximum(r),s.mana+cost);
  if(opts.mainSkill)onSkillPaid(s,r,cost);
  return true;
}
export function takeHit(s,r,amount,chaos=0){
  // The Ivory Tower: chaos damage is taken from mana before life.
  // Mana pays the chaos portion first; any remainder flows on as chaos.
  if(r.chaosDamageFromMana&&chaos>0&&!r.chaosImmune){
    const paid=Math.min(availableMana(s,r),chaos);
    s.mana=availableMana(s,r)-paid;
    chaos-=paid;
  }
  const incoming=Math.max(0,amount+(r.chaosImmune?0:chaos));
  // Nightgrip: part of damage taken bypasses Ward.
  const wardable=incoming*(1-Math.min(1,r.wardBypassPct||0));
  const warded=s.elapsed>=s.wardBrokenUntil?Math.min(r.ward||0,wardable):0;
  if(warded>0){
    s.wardBrokenUntil=s.elapsed+WARD_DELAY/Math.max(.1,1+(r.wardRestorationPct||0));
    if(r.adrenalineOnWardBreak)
      s.adrenalineUntil=Math.max(s.adrenalineUntil||0,s.elapsed+3);
  }
  const lost=loseResources(s,r,incoming,warded,true);
  addRecoup(s,r,incoming-warded);
  return lost;
}
export function loseResources(s,r,incoming,warded=0,hit=false){
  const rest=incoming-warded;
  // B13b: lightning portion taken from mana before life (Mind of the
  // Council), share stashed by defense for this hit.
  let lightningMana=0;
  if(hit&&s.pendingLightningManaShare>0){
    lightningMana=Math.min(availableMana(s,r),rest*s.pendingLightningManaShare);
    s.mana=availableMana(s,r)-lightningMana;
    s.pendingLightningManaShare=0;
  }
  const restAfterLightning=rest-lightningMana;
  const manaDamage=restAfterLightning*r.manaBeforeLife;
  let shieldTarget=r.eldritchBattery?manaDamage:restAfterLightning;
  // B13b: physical / non-chaos bypass share reduces ES absorption.
  if(hit&&s.pendingEsBypassShare>0){
    shieldTarget*=1-Math.min(1,s.pendingEsBypassShare);
    s.pendingEsBypassShare=0;
  }
  // Emperor's Vigilance: unblocked hits always bypass energy shield;
  // Haunting Memories: part of suppressed spell damage bypasses it.
  if(hit&&r.unblockedBypassEs&&!s.lastHitBlocked)shieldTarget=0;
  if(hit&&r.suppressBypassEsPct&&s.lastHitSuppressed)
    shieldTarget*=1-Math.min(1,r.suppressBypassEsPct);
  const absorbed=Math.min(s.barrier,shieldTarget);
  const manaAfterShield=r.eldritchBattery?Math.max(0,manaDamage-absorbed):(restAfterLightning-absorbed)*r.manaBeforeLife;
  const mana=availableMana(s,r);
  const diverted=Math.min(mana,manaAfterShield);
  if(incoming>0&&(!r.wickedWard||s.barrier>=r.barrierMax||s.elapsed-s.rechargeStartedAt>=4))delete s.rechargeStartedAt;
  s.barrier-=absorbed;s.mana=mana-diverted;
  let lost=restAfterLightning-absorbed-diverted;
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
  if(hit&&r.suppressRecoupEsPct&&s.lastHitSuppressed)
    s.barrier=Math.min(r.barrierMax,s.barrier+incoming*r.suppressRecoupEsPct);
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
  // Clear every expired portion (see tickRecoup): a leftover at
  // ticks<=0 would drain life forever.
  while (s.delayedLifeLoss.length && s.delayedLifeLoss[0].ticks <= 0)
    s.delayedLifeLoss.shift();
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
  if(r.mapCannotLeech)return; // map mod: players cannot leech
  // Infractem / Replica Infractem / Mindspiral / Deidbell restrictions.
  const leechBlocked=r.cannotLeechOnLowLife&&!r.chaosImmune&&
    s.playerHp<=(r.fullLife||0)/2;
  const lifeBlocked=r.cannotLeechLife||leechBlocked;
  let lifeRate=lifeBlocked?0:
    criticalHit&&r.cannotLeechFromCrits?0:r.lifeLeech+r.physicalLifeLeech*physicalShare;
  if(criticalHit&&!r.cannotLeechFromCrits&&!lifeBlocked)lifeRate+=r.lifeLeechOnCrit||0;
  if(breakdown&&!lifeBlocked)for(const type of ['fire','cold','lightning','chaos'])lifeRate+=(r[type+'LifeLeech']||0)*(breakdown[type+'Share']||0);
  const manaRate=r.cannotLeechMana||leechBlocked?0:
    r.manaLeech+r.physicalManaLeech*physicalShare;
  const esOverleech=r.leechOverleech||r.immortalAmbition;
  if(s.barrier>=r.barrierMax&&!esOverleech)s.leech.energyShield=[];
  let energyShieldRate=(s.barrier<r.barrierMax||esOverleech)?(r.energyShieldLeech||0)+(r.spellEnergyShieldLeech||0):0;
  if((s.barrier<r.barrierMax||esOverleech)&&breakdown)for(const type of ['fire','cold','lightning','chaos'])energyShieldRate+=(r[type+'EnergyShieldLeech']||0)*(breakdown[type+'Share']||0);
  if(!damage||(!lifeRate&&!manaRate&&!energyShieldRate))return;
  // Instant leech share (Bloodseeker leechInstantPct / Nametaker
  // instantLeechPct): that share of the life rate heals immediately.
  const instantShare=Math.min(1,(r.leechInstantPct||0)+(r.instantLeechPct||0));
  if(instantShare>0&&lifeRate>0&&s.playerHp<r.maxHp){
    const before=s.playerHp;
    s.playerHp=Math.min(lifeRecoveryLimit(s,r),
      s.playerHp+damage*lifeRate*instantShare*(r.lifeRecoveryMod??1));
    if(s.lifeLog)s.lifeLog.lifeLeech+=Math.max(0,s.playerHp-before);
    if(r.retchPct>0)s.pendingRetchChaos=(s.pendingRetchChaos||0)+
      Math.max(0,s.playerHp-before)*r.retchPct;
    lifeRate*=1-instantShare;
    if(!lifeRate&&!manaRate&&!energyShieldRate)return;
  }
  // Exerted instant leech only; Vaal Pact (3.19) is not instant leech.
  if(r.exertedHit&&r.exertedInstantLeech&&lifeRate>0&&s.playerHp<r.maxHp){
    const before=s.playerHp;
    s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+damage*lifeRate*(r.lifeRecoveryMod??1));
    if(s.lifeLog)s.lifeLog.lifeLeech+=Math.max(0,s.playerHp-before);
    if(r.retchPct>0)s.pendingRetchChaos=(s.pendingRetchChaos||0)+
      Math.max(0,s.playerHp-before)*r.retchPct;
    lifeRate=0;
    if(!manaRate&&!energyShieldRate)return;
  }
  // Ghost Reaver: leech energy shield instead of life.
  if(r.ghostReaver&&lifeRate>0){energyShieldRate+=lifeRate;lifeRate=0;}
  const lifeOverleech=r.leechOverleech||r.immortalAmbition;
  s.leech=leechOnHit(s.leech,{...limits(s,r),maxEnergyShield:r.energyShield,damage,lifeDuration:3/((1+r.lifeLeechSpeedPct)*(r.vaalPact?2:1)),manaDuration:3/(1+r.manaLeechSpeedPct),lifeRate:(s.playerHp<r.maxHp||lifeOverleech)?lifeRate:0,manaRate:s.mana<r.manaCap?manaRate:0,energyShieldRate,energyShieldSpeedMod:Math.max(0,1+(r.energyShieldLeechSpeedPct||0))}).state;
}
export function canRecharge(s,r){return s.elapsed-s.lastDamageAt>=r.chargeDelay||Boolean(r.vaalEsRechargeNotDelayed)||Boolean(r.wickedWard&&s.rechargeStartedAt!==undefined);}
export function recoverLifeOnIgnite(s,r,alreadyIgnited){
  if(alreadyIgnited)return 0;
  const amount=r.fullLife*(r.lifeOnIgnitePct||0)+(r.lifeOnIgnite||0);
  if(!(amount>0))return 0;
  const before=s.playerHp;s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+amount);
  const recovered=Math.max(0,s.playerHp-before);s.lifeLog.igniteRecovery+=recovered;return recovered;
}
export function tickRecovery(s,r,dt){
  const recharge=canRecharge(s,r)?r.chargeRate:0;
  if(r.wickedWard&&recharge>0&&s.barrier<r.barrierMax)s.rechargeStartedAt??=s.elapsed;
  if(recharge>0&&s.barrier<r.barrierMax)s.esRechargeStartedAt??=s.elapsed;
  if(s.barrier>=r.barrierMax)delete s.esRechargeStartedAt;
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
  if(r.eternalYouth&&recharge>0)
    s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+recharge*dt*(r.lifeRecoveryMod??1));
  // Untiring: 1.5% of physical damage prevented from hits in the
  // past 10 seconds is regenerated as life per second. It is life
  // regeneration, so Vaal Pact cancels it and Zealot's Oath
  // converts it to energy shield, like r.regen.
  let untiringRegen=0;
  if(r.untiringRegenPct&&s.untiringPrevented?.length){
    s.untiringPrevented=s.untiringPrevented.filter(entry=>s.elapsed-entry.at<10);
    untiringRegen=r.untiringRegenPct*
      s.untiringPrevented.reduce((sum,entry)=>sum+entry.amount,0);
  }
  if(untiringRegen>0&&r.zealotsOath)
    s.barrier=Math.min(r.barrierMax,s.barrier+untiringRegen*dt);
  // Vaal Pact (3.19): Life Regeneration has no effect (other recovery does).
  if(!r.zealotsOath&&!r.vaalPact)s.playerHp=Math.min(lifeRecoveryLimit(s,r),s.playerHp+(r.regen+untiringRegen)*dt);
  // Cannot-leech restrictions also cancel instances already running.
  if(r.cannotLeechLife)s.leech.life=[];
  if(r.cannotLeechMana)s.leech.mana=[];
  if(r.cannotLeechOnLowLife&&!r.chaosImmune&&s.playerHp<=(r.fullLife||0)/2){
    s.leech.life=[];s.leech.mana=[];
  }
  if(s.leech.life.length||s.leech.mana.length||s.leech.energyShield.length){
    const overleech=Boolean(r.leechOverleech||r.immortalAmbition);
    const next=advanceLeech(s.leech,{...limits(s,r),dt,lifeRecoveryMod:r.lifeRecoveryMod,manaRecoveryMod:r.manaRecoveryMod,energyShieldRecoveryMod:r.esRecoveryMod,
      overleechLife:overleech,overleechEnergyShield:overleech});
    next.hp = Math.min(lifeRecoveryLimit(s,r), next.hp);
    if(r.retchPct>0&&next.hp>s.playerHp)
      s.pendingRetchChaos=(s.pendingRetchChaos||0)+(next.hp-s.playerHp)*r.retchPct;
    if(s.lifeLog){s.lifeLog.lifeLeech+=Math.max(0,next.hp-s.playerHp);s.lifeLog.manaLeech+=Math.max(0,next.mana-s.mana);}
    s.playerHp=next.hp;s.mana=next.mana;s.barrier=next.energyShield;s.leech=next.state;
  }
}

// Flask recovery settles through this one path. Equipped slot flasks use
// the flat base recovery model (flaskRecovery in items/flasks.mjs): the
// strongest active slot rate wins, matching the original where recovery
// effects queue rather than stack (queueing itself is not modelled).
// The legacy global life/mana flasks (flaskHealing / manaFlask, used when
// no recovery flask is equipped or drunk manually) only settle while no
// slot recovery of that resource is active, so one drink is never paid
// twice. flaskHealing/flaskHealingRate mirror the slot recovery for
// anyFlaskEffectActive / UI consumers; the mirror itself never heals.
export function tickFlaskCharges(s, r) {
  if (s.recovery > 0 || s.playerHp <= 0 || s.elapsed % 3 !== 0) return;
  const round = value => Math.round(value * 1000) / 1000;
  if (r.lifeFlaskChargesPer3s) {
    const gain = r.lifeFlaskChargesPer3s * (1 + (r.flaskChargeGainPct || 0));
    s.flaskCharges = Math.min(30, round(s.flaskCharges + gain));
    for (const slot of s.flasks || []) {
      if (!slot.flask || slot.flask.kind === 'tincture') continue;
      if (!['life', 'hybrid'].includes(flaskBase(slot.flask.baseId)?.kind)) continue;
      slot.charges = Math.min(flaskChargesMax(slot.flask),
        round((slot.charges || 0) + gain));
    }
  }
  if (r.manaFlaskChargesPer3s) chargeManaFlask(s, r, r.manaFlaskChargesPer3s);
  // Greatwolf enchant: utility flasks gain charges per second.
  if (r.utilityFlaskChargesPerSecond) {
    for (const slot of s.flasks || []) {
      if (!slot.flask || slot.flask.kind === 'tincture') continue;
      if (flaskBase(slot.flask.baseId)?.kind !== 'utility') continue;
      slot.charges = Math.min(flaskChargesMax(slot.flask),
        round((slot.charges || 0) + r.utilityFlaskChargesPerSecond * 3
          * (1 + (r.flaskChargeGainPct || 0))));
    }
  }
}

export function tickFlaskRecovery(s, r, dt, meter) {
  if (dt <= 0 || s.recovery > 0 || s.playerHp <= 0) return;
  let lifeRate = 0, lifeRemaining = 0, manaRate = 0, manaRemaining = 0, manaSlot = null;
  for (const slot of s.flasks || []) {
    if (!slot.flask || slot.flask.kind === 'tincture') continue;
    if (slot.lifeRateUntil > s.elapsed && (slot.lifeRate || 0) > lifeRate) {
      lifeRate = slot.lifeRate;
      lifeRemaining = slot.lifeRateUntil - s.elapsed;
    }
    if (slot.manaRateUntil > s.elapsed && (slot.manaRate || 0) > manaRate) {
      manaRate = slot.manaRate;
      manaRemaining = slot.manaRateUntil - s.elapsed;
      manaSlot = slot;
    }
  }
  // Life: slot recovery first, legacy global flask only without it.
  if (lifeRate > 0) {
    const heal = lifeRate * r.lifeRecoveryMod * dt;
    if (r.flaskLifeRecoveryToAllies) {
      for (const unit of s.allies.units) if (unit.hp > 0)
        unit.hp = Math.min(unit.maxHp, unit.hp + heal);
    } else s.playerHp = Math.min(r.maxHp, s.playerHp + heal);
    if (r.lifeRecoveryFlaskToEs || r.supremeDecadence)
      s.barrier = Math.min(r.barrierMax, (s.barrier || 0) + heal);
    if (meter) meter.active += dt;
    // Mirror the time left after this tick, so the legacy branch below
    // cannot pay the slot recovery a second time once the slot expires.
    s.flaskHealing = Math.max(0, lifeRemaining - dt);
    s.flaskHealingRate = lifeRate;
  } else if (s.flaskHealing > 0) {
    const active = Math.min(dt, s.flaskHealing);
    if (meter) meter.active += active;
    const heal = s.flaskHealingRate * r.lifeRecoveryMod * active;
    s.playerHp = Math.min(r.maxHp, s.playerHp + heal);
    if (r.supremeDecadence)
      s.barrier = Math.min(r.barrierMax, (s.barrier || 0) + heal);
    s.flaskHealing = Math.max(0, s.flaskHealing - dt);
  }
  // Mana: slot recovery first; the legacy mana flask pauses (its
  // remaining time is kept) while a slot mana recovery is active.
  if (manaRate > 0) {
    // Mirror slot mana recovery into the legacy manaFlask state (like
    // flaskHealing for life) so during-mana-flask conditions and UI see
    // the equipped slot drink; the mirror itself never pays mana.
    // A paused legacy drink keeps its own remaining; only mirror when
    // no legacy recovery is already being represented.
    if (s.manaFlask && (manaSlot?.manaMirror || !(s.manaFlask.remaining > 0))) {
      if (manaSlot) manaSlot.manaMirror = true;
      s.manaFlask.remaining = Math.max(0, manaRemaining - dt);
      s.manaFlask.rate = s.manaFlask.remaining > 0 ? manaRate : 0;
    }
    if (!r.cannotGainManaFlask) {
      s.mana = Math.min(r.manaCap, (s.mana || 0) + manaRate * dt);
      if (r.indigonManaRecoveryAsLife || r.manaFlaskRecoveryAsLife)
        s.playerHp = Math.min(lifeRecoveryLimit(s, r),
          s.playerHp + manaRate * dt * r.lifeRecoveryMod);
    }
    if (s.mana >= r.manaCap) {
      // Recovery ends at full mana (original): clear slot and mirror.
      for (const slot of s.flasks || []) {
        slot.manaRate = 0; slot.manaRateUntil = 0;
        if (slot.flask && flaskBase(slot.flask.baseId)?.kind === 'mana')
          slot.activeUntil = 0;
      }
      if (s.manaFlask) s.manaFlask.remaining = s.manaFlask.rate = 0;
    }
  } else if (s.manaFlask?.remaining > 0) {
    // Same settlement as tickManaFlask in mana-flask.mjs, minus the
    // per-3s charges handled by tickFlaskCharges above.
    const flask = s.manaFlask;
    const active = Math.min(dt, flask.remaining);
    const bonus = r.manaRecoveryDuringManaFlaskPct || 0;
    const rate = flask.rate * (1 + bonus) * (r.manaRecoveryMod ?? 1) +
      (r.manaRegen || 0) * bonus;
    s.mana = Math.min(r.manaCap, s.mana + rate * active);
    if (r.indigonManaRecoveryAsLife) {
      const lifeRate = flask.rate * (r.manaRecoveryMod ?? 1);
      s.playerHp = Math.min(lifeRecoveryLimit(s, r),
        s.playerHp + lifeRate * active * (r.lifeRecoveryMod ?? 1));
    }
    flask.remaining -= active;
    if (s.mana >= r.manaCap || flask.remaining < 1e-9)
      flask.remaining = flask.rate = 0;
  }
}
