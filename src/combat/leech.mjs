const VERSION=1;
const EPSILON=1e-9;
const MAX_DURATION=10;
const MAX_ENERGY_SHIELD_DURATION=5;
const MAX_INSTANCES=256;
const MAX_VALUE=1e12;
const resources=['life','mana','energyShield'];

const finiteNonNegative=(value,name)=>{
  if(!Number.isFinite(value)||value<0)throw new RangeError(`${name} must be a finite non-negative number`);
  if(value>MAX_VALUE)throw new RangeError(`${name} is too large`);
  return value;
};

/** Create serializable, independent resource leech instance lists. */
export function createLeechState(){return {version:VERSION,life:[],mana:[],energyShield:[]};}

/** Validate persisted leech data; returns a normalized copy or throws. */
export function validateLeechState(value){
  if(!value||typeof value!=='object'||value.version!==VERSION||resources.some(resource=>!Array.isArray(value[resource])))throw new TypeError('Invalid leech state');
  const copy=createLeechState();
  for(const resource of resources){
    if(value[resource].length>MAX_INSTANCES)throw new RangeError(`${resource} leech instance limit exceeded`);
    for(const instance of value[resource]){
      if(!instance||typeof instance!=='object')throw new TypeError(`Invalid ${resource} leech instance`);
      const amount=finiteNonNegative(instance.remaining,`${resource}.remaining`);
      const rate=finiteNonNegative(instance.rate,`${resource}.rate`);
      const remaining=finiteNonNegative(instance.time,`${resource}.time`);
      const maxDuration=resource==='energyShield'?MAX_ENERGY_SHIELD_DURATION:MAX_DURATION;
      if(remaining>maxDuration)throw new RangeError(`${resource}.time exceeds maximum duration`);
      if(amount<=EPSILON||rate<=EPSILON||remaining<=EPSILON)continue;
      const expected=rate*remaining;
      const tolerance=1e-7*Math.max(1,amount,expected);
      if(!Number.isFinite(expected)||Math.abs(amount-expected)>tolerance)throw new RangeError(`${resource}.remaining does not match rate*time`);
      copy[resource].push({remaining:amount,rate,time:remaining});
    }
  }
  return copy;
}

/**
 * Register one successful hit's leech. damage must be post-mitigation damage
 * actually dealt. Rates are fractions (0.1 = 10%); caps are resource/second.
 * Instant fractions heal immediately and do not create capped instances.
 */
export function leechOnHit(state,{
  damage,lifeRate=0,manaRate=0,energyShieldRate=0,energyShieldSpeedMod=1,
  lifeInstant=0,manaInstant=0,lifeCap=Infinity,manaCap=Infinity,
  duration=5,lifeDuration=duration,manaDuration=duration,
  hp=0,maxHp=0,mana=0,maxMana=0,maxEnergyShield=0,
}={}){
  const next=validateLeechState(state);
  finiteNonNegative(damage,'damage');
  for(const time of [lifeDuration,manaDuration]){
    finiteNonNegative(time,'duration');
    if(time>MAX_DURATION)throw new RangeError('duration exceeds maximum duration');
  }
  for(const [n,v] of Object.entries({lifeRate,manaRate,energyShieldRate,energyShieldSpeedMod,lifeInstant,manaInstant,hp,maxHp,mana,maxMana,maxEnergyShield}))finiteNonNegative(v,n);
  for(const [n,v] of Object.entries({lifeCap,manaCap}))if(v!==Infinity)finiteNonNegative(v,n);
  const out={state:next,hp:Math.min(maxHp,hp+damage*lifeInstant),mana:Math.min(maxMana,mana+damage*manaInstant)};
  const add=(resource,rate,cap,duration)=>{
    if(!rate||!damage||!duration||cap===0)return;
    const list=next[resource],activeRate=list.reduce((sum,x)=>sum+x.rate,0);
    const accepted=Math.min(damage*rate/duration,Math.max(0,cap-activeRate));
    if(accepted>EPSILON)list.push({remaining:accepted*duration,rate:accepted,time:duration});
  };
  add('life',lifeRate,lifeCap,lifeDuration);add('mana',manaRate,manaCap,manaDuration);
  if(damage&&energyShieldRate&&energyShieldSpeedMod&&maxEnergyShield){
    // CalcOffence.lua:3755,4134. Speed scales recovery while the base
    // amount sets duration. Each hit keeps its effective rate snapshot.
    const baseRate=maxEnergyShield*.02;
    const amount=Math.min(damage*energyShieldRate,maxEnergyShield*.1);
    const time=Math.min(MAX_ENERGY_SHIELD_DURATION,amount/baseRate);
    const rate=baseRate*energyShieldSpeedMod;
    const remaining=rate*time;
    finiteNonNegative(rate,'energyShield.rate');
    finiteNonNegative(remaining,'energyShield.remaining');
    if(remaining>EPSILON&&time>EPSILON&&rate>EPSILON){
      if(next.energyShield.length>=MAX_INSTANCES)throw new RangeError('energyShield leech instance limit exceeded');
      next.energyShield.push({remaining,rate,time});
    }
  }
  return out;
}

function recoverEnergyShield(state,dt,cap){
  const instances=state.energyShield;
  let activeRate=instances.reduce((sum,instance)=>sum+instance.rate,0);
  let elapsed=0,recovered=0;
  // The capped rate changes whenever an instance expires within this step.
  for(const instance of [...instances].sort((a,b)=>a.time-b.time)){
    const end=Math.min(dt,instance.time);
    recovered+=Math.min(Math.max(0,activeRate),cap)*(end-elapsed);
    elapsed=end;
    activeRate-=instance.rate;
    if(end>=dt)break;
  }
  state.energyShield=instances.filter(instance=>{
    instance.time=Math.max(0,instance.time-dt);
    instance.remaining=instance.rate*instance.time;
    return instance.remaining>EPSILON&&instance.time>EPSILON;
  });
  return recovered;
}

/** Advance leech by a simulation step (commonly 0.25s), expire instances, and clamp resources. */
export function advanceLeech(state,{
  dt=.25,hp=0,maxHp=0,mana=0,maxMana=0,energyShield=0,maxEnergyShield=0,
  lifeCap=Infinity,manaCap=Infinity,energyShieldCap=Infinity,
  lifeRecoveryMod=1,manaRecoveryMod=1,energyShieldRecoveryMod=1,
  overleechLife=false,overleechEnergyShield=false,
}={}){
  const next=validateLeechState(state);
  finiteNonNegative(dt,'dt');
  finiteNonNegative(lifeRecoveryMod,'lifeRecoveryMod');
  finiteNonNegative(manaRecoveryMod,'manaRecoveryMod');
  finiteNonNegative(energyShieldRecoveryMod,'energyShieldRecoveryMod');
  for(const [n,v] of Object.entries({hp,maxHp,mana,maxMana,energyShield,maxEnergyShield}))finiteNonNegative(v,n);
  for(const [n,v] of Object.entries({lifeCap,manaCap,energyShieldCap}))if(v!==Infinity)finiteNonNegative(v,n);
  const heal=(resource,current,max,cap,overleech=false)=>{
    if(current>=max&&!overleech){next[resource]=[];return 0;}
    let potential=0;const active=[];
    for(const instance of next[resource]){
      const elapsed=Math.min(dt,instance.time),recovered=Math.min(instance.remaining,instance.rate*elapsed);
      potential+=recovered;instance.remaining-=recovered;instance.time-=elapsed;
      if(instance.remaining>EPSILON&&instance.time>EPSILON)active.push(instance);
    }
    next[resource]=active;
    return Math.min(potential,cap===Infinity?potential:cap*dt);
  };
  const hpGain=heal('life',hp,maxHp,lifeCap,overleechLife)*lifeRecoveryMod,manaGain=heal('mana',mana,maxMana,manaCap)*manaRecoveryMod;
  const energyShieldGain=(energyShield<maxEnergyShield||overleechEnergyShield)?recoverEnergyShield(next,dt,energyShieldCap)*energyShieldRecoveryMod:0;
  if(hp+hpGain>=maxHp&&!overleechLife)next.life=[];
  if(mana+manaGain>=maxMana)next.mana=[];
  if(energyShield+energyShieldGain>=maxEnergyShield&&!overleechEnergyShield)next.energyShield=[];
  return {
    state:next,
    hp:Math.min(maxHp,hp+hpGain),
    mana:Math.min(maxMana,mana+manaGain),
    energyShield:Math.min(maxEnergyShield,energyShield+energyShieldGain),
    hpRecovered:Math.min(hpGain,Math.max(0,maxHp-hp)),
    manaRecovered:Math.min(manaGain,Math.max(0,maxMana-mana)),
    energyShieldRecovered:Math.min(energyShieldGain,Math.max(0,maxEnergyShield-energyShield)),
  };
}
