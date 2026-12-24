import {canUseWeapon} from '../core/class-rules.mjs';
import {bountyOptions, ensureBounties} from '../game/bounty.mjs';
import {pobUniqueDefinition, pobUniquesForSlot, validatePobUnique} from './pob-uniques.mjs';

export const legendChoices = (slot, level = 100, weaponType) => pobUniquesForSlot(slot, level, weaponType);
export const legendFor = item => item?.rarity === 'unique' ? pobUniqueDefinition(item) ?? null : null;

const throne = 11, redemptions = 4;
export function legendOffer(s) {
  const {marks, markCost:unit, full, itemLevel} = bountyOptions(s)[throne];
  const markCost = unit * redemptions, ancientCost = 1, ancient = s.currency.ancient || 0;
  const reason = marks < markCost ? `还差 ${markCost - marks} 枚永夜王座印记。` :
    ancient < ancientCost ? '还需 1 颗远古石。' : full ? '行囊已满，请先腾出一个位置。' : '';
  return {marks, markCost, ancientCost, ancient, itemLevel, canClaim:!reason, reason};
}

const reject = message => ({ok:false, message});
export function claimLegend(s, p, generateItem) {
  const {slot, uniqueId, weaponType} = p ?? {};
  const def = typeof uniqueId === 'string' && pobUniqueDefinition(uniqueId);
  if (!def || slot === 'ring' || !legendChoices(slot).includes(def)) return reject('请选择该部位可用王座印记兑换的传奇。');
  if (weaponType !== undefined && weaponType !== def.weaponType) return reject('传奇与指定的武器类型不匹配。');
  if (slot === 'weapon' && !canUseWeapon(s.classId, def.weaponType)) return reject('当前职业不能使用这类武器。');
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
  ensureBounties(s)[throne].redeemed += redemptions;
  s.currency.ancient -= offer.ancientCost;
  s.seed = roll.seed;
  s.sequence = roll.sequence;
  s.inventory.push(item);
  return {ok:true, item, message:`消耗 ${offer.markCost} 枚永夜王座印记、${offer.ancientCost} 颗远古石，获得 ${item.name}（物等 ${item.level}）。`};
}
