import {strike as outgoing} from '../combat/defense.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {linkedGemLevel} from '../core/systems.mjs';

const modes=['off','trap','mine'];
const pulse=[.4,.65,.9];
export const newRunes=()=>({mode:'off',stock:3,regen:0,hits:0,chains:0,damage:0});
export function runeCapacity(mode,r={}){
  if(mode==='off')return 3;
  return 3+(mode==='mine'?r.mineLimit||0:r.trapLimit||0);
}

export function runeGemInfo(s,mode,r){
  const id=`mechanic-rune-${mode}`;
  if(!GEM_LEVEL_DATA[id])return null;
  const info=linkedGemLevel(s,id,r);
  if(!info)return null;
  const [damage,speed]=GEM_LEVEL_DATA[id].values;
  // The existing pulse strengths include the level-one support penalty.
  const multiplier=(100+damage[info.level-1])/(100+damage[0]);
  return {...info,multiplier,throwSpeed:(speed?.[info.level-1]??0)/100};
}

export function runeClock(mode,r={},s){
  const gem=s?runeGemInfo(s,mode,r):null;
  const throwSpeedModifier=mode==='mine'
    ?r.mineThrowSpeed||0
    :(r.trapThrowSpeed||0)+(r.castSpeedAppliesToTrapThrowingSpeed?r.castSpeed||0:0);
  return {
    gem,
    throwSpeed:1+throwSpeedModifier+(gem?.throwSpeed??0),
    regenSpeed:1+(mode==='trap'?r.trapCooldownRecovery||0:0),
    detonationSpeed:1+(r.mineDetonationSpeed||0),
  };
}

export function syncRunes(s,r){
  const a=s.runes,capacity=runeCapacity(a.mode,r);
  a.stock=Math.min(a.stock,capacity);
  if(a.stock===capacity)a.regen=0;
  // Removing the last cooldown node leaves only whole simulation ticks.
  else if(!r.trapCooldownRecovery)a.regen=Math.floor(a.regen*4+1e-9)/4;
}

export function validateRuneLimits(s,r){
  const a=s.runes,capacity=runeCapacity(a.mode,r);
  if(a.stock>capacity||a.stock===capacity&&a.regen!==0||!r.trapCooldownRecovery&&!Number.isInteger(a.regen*4)){
    throw Error('符阵储量或回复进度与当前天赋不符。');
  }
}

export function chooseRune(s,id,r={}){
  if(!modes.includes(id))return {ok:false,message:'未知符阵。'};
  const a=s.runes;
  if(a.mode!==id){
    const pending=s.enemy?.rune?.remaining>0&&s.enemy.rune.mode==='mine';
    if(s.enemy&&!pending)delete s.enemy.rune;
    // Empty pools must recharge. Otherwise keep spent charges across capacity changes.
    const spent=runeCapacity(a.mode,r)-a.stock;
    if(a.stock>0)a.stock=Math.max(0,runeCapacity(id,r)-spent);
    a.mode=id;
    syncRunes(s,r);
  }
  return {ok:true,message:['符阵已关闭。','流光陷阱已开启。','星核地雷已开启。'][modes.indexOf(id)]};
}
// Stock belongs to the player; every pending pulse belongs to this encounter only.
export function tickRunes(s,r,record){
  const a=s.runes,e=s.enemy;
  if(a.mode==='off'&&!(e.rune?.remaining>0))return;
  const field=e.rune??={timer:0,placed:0,remaining:0,detonation:0};
  const capacity=runeCapacity(a.mode,r);
  const {regenSpeed}=runeClock(a.mode,r,s);
  if(a.stock<capacity){
    a.regen+=.25*regenSpeed;
    if(a.regen+1e-9>=1.5){
      a.stock++;
      a.regen=a.stock===capacity?0:Math.max(0,a.regen-1.5);
    }
  }
  if(field.remaining){
    const detonationSpeed=runeClock(field.mode,r,s).detonationSpeed;
    // Keep fractional progress between chains, even for boosts smaller than one tick.
    field.detonation+=.25*detonationSpeed;
    const releases=Math.floor((field.detonation+1e-9)/.25);
    field.detonation=Math.max(0,field.detonation-releases*.25);
    for(let i=0;i<releases&&field.remaining&&e.hp>0;i++){
      const scale=pulse[3-field.remaining];
      field.remaining--;
      release(s,r,record,scale*(field.multiplier??1),field.mode);
    }
    if(!field.remaining){
      field.timer=field.paused;delete field.paused;delete field.mode;delete field.multiplier;
      if(a.mode==='off')delete e.rune;
    }
    return;
  }
  if(a.mode==='off')return;
  const {gem,throwSpeed}=runeClock(a.mode,r,s),multiplier=gem?.multiplier??1;
  if(!a.stock)return;
  field.timer+=.25*throwSpeed;
  if(field.timer+1e-9<.5)return;
  field.timer=Math.max(0,field.timer-.5);
  a.stock--;
  if(a.mode==='trap')release(s,r,record,.45*multiplier,'trap');
  else {
    field.mode='mine';field.multiplier=multiplier;
    if(++field.placed!==3)return;
    field.paused=field.timer;
    field.timer=0;
    field.placed=0;
    field.remaining=3;
    a.chains++;
  }
}

function release(s,r,record,scale,mode){
  const a=s.runes,e=s.enemy;
  if(r.novaFinale)scale*=mode==='mine'&&!e.rune.remaining?3:.5;
  const damageBonus=mode==='mine' ? r.minePct : r.trapPct;
  const amount=Math.min(e.hp,outgoing(s,e,r.triggerBase*scale*(1+(damageBonus??0)),r.damageParts,undefined,r));
  if(!(amount>0))return;
  e.hp-=amount;record(e,'direct',amount);a.damage+=amount;a.hits++;
  if(!e.hp)e.runeKill=true;
}
const count=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const progress=(value,interval)=>Number.isFinite(value)&&value>=0&&value<interval;
export function restoreRunes(s){
  if(s.runes===undefined)s.runes=newRunes();
  const a=s.runes,f=s.enemy?.rune;
  if(!a||!count(a.stock)||!progress(a.regen,1.5)||!count(a.hits)||!count(a.chains)||!Number.isFinite(a.damage)||a.damage<0)throw Error('符阵储量或统计无效。');
  if(f===undefined)return;
  if(!f||!progress(f.timer,.5)||!progress(f.detonation,.25)||!count(f.placed,2)||!count(f.remaining,3)||
    f.mode!==undefined&&f.mode!=='mine'||f.multiplier!==undefined&&(!Number.isFinite(f.multiplier)||f.multiplier<=0||f.multiplier>10)||
    f.remaining&&(f.mode!=='mine'||!Number.isFinite(f.multiplier)||f.timer||f.placed||!progress(f.paused,.5))||
    !f.remaining&&f.paused!==undefined||
    f.placed>0&&f.mode!=='mine')throw Error('符阵状态无效。');
}
