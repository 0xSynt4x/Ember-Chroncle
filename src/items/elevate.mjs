import {makePobMod,pobElevationFor,pobMod,validatePobMod} from './pob-mods.mjs';
import {random} from '../core/systems.mjs';

export const elevateFee = item => (item?.level || 0) * 50;

export function elevateOffer(s, item) {
  const fee = elevateFee(item);
  const reject = reason => ({reason,fee,choices:[]});
  if (item?.rarity !== 'rare' || item.insured || item.corrupted || item.mirrored) {
    return reject('请选择未腐化、无保险的非镜像稀有装备。');
  }
  const mods = [...item.prefixes,...item.suffixes];
  if (mods.some(a => a.elevated)) return reject('已有升华词缀，无法再次使用支配之玉。');
  const choices = mods.filter(a => {
    if (a.fractured || !a.influence || a.tier !== 1) return false;
    const upgrade = pobElevationFor(item,a.id);
    if (!upgrade || upgrade.stat === 'pobText' || pobMod(a.id).stat === 'pobText') return false;
    try { return validatePobMod(item,item.prefixes.includes(a) ? 'prefixes' : 'suffixes',a); }
    catch { return false; }
  });
  if (!choices.length) return reject('需要未分裂的 T1 势力词缀及物品等级足够、可结算的对应升华阶级。');
  const reason = s.currency.dominance < 1 ? '支配之玉不足。' : s.gold < fee ? '金币不足。' : '';
  return {reason,fee,choices};
}

// Both routes preflight with elevateOffer. The generic crafting route has
// already paid when it calls this function, so only replace the chosen roll.
export function applyElevation(s, item, choice) {
  const target = pobElevationFor(item,choice.id);
  const affixes = item[target.side];
  affixes[affixes.indexOf(choice)] = makePobMod(item,target.id,() => random(s));
  return `「${choice.name}」已升华为「${target.name}」。`;
}

export function elevate(s, item, mod) {
  const {reason,fee,choices} = elevateOffer(s,item);
  const choice = choices.find(a => a.id === mod);
  if (reason || !choice) return {ok:false,message:reason || '请选择可升华的势力词缀。'};
  const message = applyElevation(s,item,choice);
  item.drop = false;
  s.currency.dominance--;
  s.gold -= fee;
  return {ok:true,message};
}
