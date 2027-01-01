import {monsterModEffects} from './monster-mods.mjs';

// PoB v2.21.1 CalcOffence.lua getLeechInstances/LifeLeechInstanceRate:
// one instance lasts min(leeched amount, 10% life) / (2% life/sec).
// Increased total recovery/sec scales its rate, not its base duration;
// all instances together remain capped at 20% maximum life/sec.
export function monsterLeechOnHit(enemy,damage,now){
  const fx=monsterModEffects(enemy);
  if(!(damage>0&&enemy?.hp>0&&enemy.maxHp>0&&fx.leech>0))return;
  const baseRate=enemy.maxHp*.02;
  const duration=Math.min(damage*fx.leech,enemy.maxHp*.1)/baseRate;
  const instances=(enemy.modLeech||[]).filter(instance=>instance.until>now);
  instances.push({until:now+duration,rate:baseRate*(1+fx.leechRecoveryPct)});
  enemy.modLeech=instances;
}
export const monsterIsLeeching=(enemy,now)=>(enemy?.modLeech||[]).some(instance=>instance.until>now);

export function tickMonsterModifierState(enemy,now,dt){
  if(!enemy||!(dt>0))return;
  const fx=monsterModEffects(enemy),from=now-dt;
  if(enemy.modLeech?.length){
    const ends=[from,now,...enemy.modLeech.filter(instance=>instance.until>from&&instance.until<now).map(instance=>instance.until)].sort((a,b)=>a-b);
    let recovery=0;
    for(let index=1;index<ends.length;index++){
      const rate=enemy.modLeech.reduce((total,instance)=>total+(instance.until>ends[index-1]?instance.rate:0),0);
      recovery+=Math.min(enemy.maxHp*.2,rate)*(ends[index]-ends[index-1]);
    }
    if(enemy.hp>0)enemy.hp=Math.min(enemy.maxHp,enemy.hp+recovery);
    enemy.modLeech=enemy.modLeech.filter(instance=>instance.until>now);
  }
  if(fx.endurancePerSecond&&Number.isFinite(enemy.lastModHitAt)){
    const last=enemy.lastModHitAt;
    const record=enemy.modEndurance??={count:0,until:0,nextAt:last+1/fx.endurancePerSecond};
    if(record.until<=now)record.count=0;
    // Recently = four seconds. Each gain refreshes the shared 10s
    // charge duration; the maximum is shared with other charge sources.
    while(record.nextAt<=now&&record.nextAt<=last+4){
      record.count=Math.min(3,record.count+1);
      record.until=record.nextAt+10;
      record.nextAt+=1/fx.endurancePerSecond;
    }
    if(record.nextAt<now&&last+4<now)record.nextAt=now+1/fx.endurancePerSecond;
  }
}

export function noteMonsterHit(enemy,now){
  if(!monsterModEffects(enemy).endurancePerSecond)return;
  if(!(enemy.lastModHitAt>=now-4)&&enemy.modEndurance)
    enemy.modEndurance.nextAt=now+.5;
  enemy.lastModHitAt=now;
}
export function monsterEnduranceCharges(enemy,now){
  const mod=enemy?.modEndurance;
  return Math.min(3,(enemy?.mapCharges?.endurance||0)+(mod?.until>now?mod.count:0));
}

export function validateMonsterModifierState(enemy,now){
  const finite=(value,lo,hi)=>Number.isFinite(value)&&value>=lo&&value<=hi;
  if(enemy.modLeech!==undefined){
    if(!Array.isArray(enemy.modLeech)||enemy.modLeech.length>1000
      ||enemy.modLeech.some(instance=>!instance||!finite(instance.until,0,now+5)
        ||!finite(instance.rate,0,enemy.maxHp)))throw Error('怪物偷取状态无效。');
  }
  if(enemy.lastModHitAt!==undefined&&!finite(enemy.lastModHitAt,0,now))throw Error('怪物近期受击时间无效。');
  if(enemy.modEndurance!==undefined){
    const charge=enemy.modEndurance;
    if(!charge||!Number.isInteger(charge.count)||!finite(charge.count,0,3)
      ||!finite(charge.until,0,now+10)||!finite(charge.nextAt,0,now+.5))throw Error('怪物耐力球状态无效。');
  }
}
