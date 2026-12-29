import {validStrategy} from '../game/strategy.mjs';
import {FINAL_ZONE} from './data.mjs';

export const forecastMeter=Symbol('forecast');
export function restorePlans(s,modes){
  if(s.idlePlans===undefined)s.idlePlans=[];
  const list=s.idlePlans;
  if(!Array.isArray(list)||list.length>4||list.some(p=>!p||Object.keys(p).length!==8||
    typeof p.name!=='string'||!p.name.trim()||p.name.length>24||p.name!==p.name.trim()||
    !Number.isInteger(p.zoneId)||p.zoneId<0||p.zoneId>s.highestZone||
    !Number.isInteger(p.riftTier)||p.riftTier<0||p.riftTier>30||p.riftTier>0&&(p.zoneId!==FINAL_ZONE||!s.bosses[FINAL_ZONE])||
    !['autoAdvance','autoMaps','autoFlask'].every(k=>typeof p[k]==='boolean')||!modes.some(([id])=>id===p.autoSalvage)||
    !validStrategy(p.strategy)||Object.keys(p.strategy).length!==2)||new Set(list.map(p=>p.name)).size!==list.length)throw Error('挂机方案无效。');
}
