import {FINAL_ZONE} from '../core/data.mjs';
import {effectiveBagLimit} from './grid-layout.mjs';
import {pobUniqueDefinition, pobUniquesForSlot, validatePobUnique} from './pob-uniques.mjs';
import {failResult as reject} from '../core/util.mjs';
import {currencyBalance,spendCurrency} from './currency-wallet.mjs';

export const legendChoices = (slot, level = 100, weaponType) => pobUniquesForSlot(slot, level, weaponType);
export const legendFor = item => item?.rarity === 'unique' ? pobUniqueDefinition(item) ?? null : null;

const markCost = 48;
export function legendOffer(s) {
  const marks = Math.max(0,(s.bosses?.[FINAL_ZONE]||0) - (s.throneRedeemed||0)*markCost);
  const full = s.inventory.length >= effectiveBagLimit(s), itemLevel = Math.min(83, s.level + 8);
  const ancientCost = 1, ancient = currencyBalance(s,'ancient');
  const reason = marks < markCost ? `还差 ${markCost - marks} 枚饲槽印记。` :
    ancient < ancientCost ? '还需 1 颗远古石。' : full ? '行囊已满，请先腾出一个位置。' : '';
  return {marks, markCost, ancientCost, ancient, itemLevel, canClaim:!reason, reason};
}

export function claimLegend(s, p, generateItem) {
  const {slot, uniqueId, weaponType} = p ?? {};
  const def = typeof uniqueId === 'string' && pobUniqueDefinition(uniqueId);
  if (!def || slot === 'ring' || !legendChoices(slot).includes(def)) return reject('请选择该部位可用王座印记兑换的传奇。');
  if (weaponType !== undefined && weaponType !== def.weaponType) return reject('传奇与指定的武器类型不匹配。');
  const offer = legendOffer(s);
  if (def.dropLevel > offer.itemLevel) return reject(`该传奇需要物等 ${def.dropLevel}。`);
  if (!offer.canClaim) return reject(offer.reason);

  // Roll against a temporary cursor so a rejected result cannot spend marks or advance the save.
  const roll = {seed:s.seed, sequence:s.sequence};
  const item = generateItem(roll, offer.itemLevel, 'unique', slot, def.weaponType, def.id);
  if (legendFor(item) !== def || item.slot !== slot || item.level !== offer.itemLevel) {
    return reject('未能生成指定传奇，未消耗印记或远古石。');
  }
  validatePobUnique(item);
  item.drop = false;
  s.throneRedeemed = (s.throneRedeemed||0) + 1;
  spendCurrency(s,'ancient',offer.ancientCost);
  s.seed = roll.seed;
  s.sequence = roll.sequence;
  s.inventory.push(item);
  return {ok:true, item, message:`消耗 ${offer.markCost} 枚饲槽印记、${offer.ancientCost} 颗远古石，获得 ${item.name}（物等 ${item.level}）。`};
}
