// PoB 3.29 ModMap.lua: the two Deadliness stats share one roll percentile.
const bands = [
  {critMin:160, critMax:200, multiMin:30, multiMax:35, ailment:0},
  {critMin:260, critMax:300, multiMin:36, multiMax:40, ailment:.15},
  {critMin:360, critMax:400, multiMin:41, multiMax:45, ailment:.20},
];
const band = tier => bands[tier <= 5 ? 0 : tier <= 10 ? 1 : 2];
const conditions = ['点燃','冰冻和冰缓','感电'];

export function mapModAllowed(def, tier) {
  return def.id !== 'empowered' || band(tier).ailment > 0;
}

export function mapModValue(def, tier, roll) {
  const range = band(tier);
  if (def.id === 'empowered') return range.ailment;
  if (def.id === 'deadliness') {
    return (range.critMin + Math.floor(roll * (range.critMax - range.critMin + 1))) / 100;
  }
  const [min,max]=def.bands?def.bands[tier<=5?0:tier<=10?1:2]:[def.min,def.max];
  return +(min + (max - min) * roll).toFixed(3);
}

export function validMapMod(def, tier, value) {
  if (!Number.isFinite(value) || !mapModAllowed(def,tier)) return false;
  const range = band(tier);
  if (def.id === 'empowered') return value === range.ailment;
  if (def.id === 'deadliness') {
    const percent = Math.round(value * 100);
    return value === percent / 100 && percent >= range.critMin && percent <= range.critMax;
  }
  const [min,max]=def.bands?def.bands[tier<=5?0:tier<=10?1:2]:[def.min,def.max];
  return value >= min && value <= max;
}

export function critBonus(tier, value) {
  const {critMin,critMax,multiMin,multiMax} = band(tier);
  const percentile = (value * 100 - critMin) / (critMax - critMin);
  return Math.round(multiMin + (multiMax - multiMin) * percentile) / 100;
}

export function mapRiskText(map, def, value) {
  const percent = `${+(value*100).toFixed(1)}%`;
  if (def.id === 'empowered') return `区域元素命中有 ${percent} 几率造成${conditions[map.layout % 3]}`;
  if (def.id === 'deadliness') {
    return `怪物暴击几率提高 ${percent}，暴击倍率 +${Math.round(critBonus(map.tier,value)*100)}%`;
  }
  return def.description.replace(/\d+–\d+%/,percent);
}
