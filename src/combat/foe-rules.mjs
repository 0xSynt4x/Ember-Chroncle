const kinds=['armor','resist','shield','regen','block','crit','drain'];
const types=['physical','fire','cold','lightning','chaos'];
const enabled=s=>s.riftTier>=10||s.activeMap?.item?.tier>=8;
function enter(e,phase){
  const f=e.foe;f.phase=phase;f.hits=0;
  f.kind=kinds[(f.index+Math.max(0,phase-1))%7];
  f.shield=f.kind==='shield'?e.maxHp*.12:0;
  f.heal=f.kind==='regen'?e.maxHp*.1:0;
}
export function awaken(s){
  if(!enabled(s))return;
  const e=s.enemy,index=(s.kills+(s.activeMap?.item.tier||s.riftTier))%35;
  e.foe={index,ticks:0};enter(e,e.isBoss?1:0);
}
export function foeProfile(e){
  const f=e?.foe;
  return f?{...f,weak:types[(f.index+Math.floor(f.ticks/16))%5]}:null;
}
export function phaseCheck(e){
  if(!e.foe||!e.isBoss||e.hp<=0)return;
  const phase=e.hp*3<=e.maxHp?3:e.hp*3<=2*e.maxHp?2:1;
  if(phase>e.foe.phase)enter(e,phase);
}
export function tickFoe(e){
  const f=e.foe;if(!f)return;
  phaseCheck(e);f.ticks++;
  if(f.heal>0){const gain=Math.min(e.maxHp-e.hp,e.maxHp*.0025,f.heal);e.hp+=gain;f.heal-=gain;}
}
export function guardFoe(e,amount,dot){
  const f=e.foe;if(!f||!amount)return amount;
  if(!dot&&f.kind==='block'&&++f.hits%3===0)amount*=.5;
  const shield=Math.min(amount,f.shield);f.shield-=shield;return amount-shield;
}
export function validateFoe(s){
  const e=s.enemy,f=e?.foe;if(f===undefined)return;
  const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const valid=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
  if(!enabled(s)||!f||!integer(f.index,34)||!integer(f.ticks,4e12)||!integer(f.hits,1e13)||
    !(e.isBoss?[1,2,3].includes(f.phase):f.phase===0)||f.kind!==kinds[(f.index+Math.max(0,f.phase-1))%7]||
    !valid(f.shield,f.kind==='shield'?e.maxHp*.12:0)||!valid(f.heal,f.kind==='regen'?e.maxHp*.1:0))throw Error('终局敌人状态无效。');
}
